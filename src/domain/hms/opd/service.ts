import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { nextSeq, pad } from "@/server/sequence";
import { UserError } from "@/server/action";
import { todayISO } from "@/lib/dates";
import { dispatchNotificationSafe, queueHmsPatientNotification } from "../notifications";
import {
  authorizeHms,
  authorizeHospitalScope,
  logPatientAccess,
  requireOrgForTenant,
  type HmsCtx,
} from "../context";
import {
  bookAppointmentSchema,
  cancelAppointmentSchema,
  PRIORITY_RANK,
  rescheduleAppointmentSchema,
  updateTokenStatusSchema,
  type OPD_PRIORITIES,
} from "./contracts";

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function fromMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function generateScheduleSlots(
  startTime: string,
  endTime: string,
  slotMinutes: number,
  bookedStarts: ReadonlySet<string>,
) {
  const slots: { startTime: string; endTime: string; available: boolean }[] = [];
  const step = Math.max(5, slotMinutes);
  let cur = toMinutes(startTime);
  const end = toMinutes(endTime);
  while (cur + step <= end) {
    const s = fromMinutes(cur);
    const e = fromMinutes(cur + step);
    slots.push({ startTime: s, endTime: e, available: !bookedStarts.has(s) });
    cur += step;
  }
  return slots;
}

export function estimateWaitMinutes(aheadCount: number, slotMinutes: number): number {
  return Math.max(0, aheadCount) * Math.max(5, slotMinutes);
}

async function queueNotification(
  tx: Parameters<Parameters<typeof db.$transaction>[0]>[0],
  input: {
    tenantId: string;
    hospitalId: string;
    patientId: string;
    email?: string | null;
    phone?: string | null;
    eventType: "appointment_booked" | "token_called" | "appointment_cancelled" | "follow_up_reminder";
    message: string;
  },
) {
  return queueHmsPatientNotification(tx, input);
}

export async function issueQueueTokenTx(
  tx: Parameters<Parameters<typeof db.$transaction>[0]>[0],
  params: {
    tenantId: string;
    hospitalId: string;
    departmentId: string;
    deptCode: string;
    doctorId: string;
    patientId: string;
    appointmentId: string;
    queueDate: Date;
    dateIso: string;
    priority: (typeof OPD_PRIORITIES)[number];
    slotMinutes: number;
  },
) {
  // Numbered per hospital department and day: the label shows only the department, so two doctors in one
  // department must never issue the same number (they did when this was counted per doctor).
  const tokenSeq = await nextSeq(tx, params.tenantId, `OPD_TOK:${params.hospitalId}:${params.departmentId}:${params.dateIso}`);
  const tokenNo = `${params.deptCode}-${pad(tokenSeq, 3)}`;
  const priorityRank = PRIORITY_RANK[params.priority];

  const ahead = await tx.opdQueueToken.count({
    where: {
      tenantId: params.tenantId,
      hospitalId: params.hospitalId,
      doctorId: params.doctorId,
      queueDate: params.queueDate,
      status: { in: ["waiting", "called"] },
      priorityRank: { lte: priorityRank },
    },
  });

  const dow = params.queueDate.getUTCDay();
  const sched = await tx.doctorSchedule.findFirst({
    where: { tenantId: params.tenantId, doctorId: params.doctorId, hospitalId: params.hospitalId, dayOfWeek: dow, active: true },
    select: { roomNo: true, slotMinutes: true },
  });

  return tx.opdQueueToken.create({
    data: {
      tenantId: params.tenantId,
      hospitalId: params.hospitalId,
      departmentId: params.departmentId,
      doctorId: params.doctorId,
      patientId: params.patientId,
      appointmentId: params.appointmentId,
      queueDate: params.queueDate,
      tokenNo,
      tokenSeq,
      priorityRank,
      status: "waiting",
      roomNo: sched?.roomNo ?? null,
      estimatedWaitMinutes: estimateWaitMinutes(ahead, sched?.slotMinutes ?? params.slotMinutes),
    },
  });
}

export async function getDoctorAvailableSlots(ctx: HmsCtx, hospitalId: string, doctorId: string, dateIso: string) {
  authorizeHms(ctx, "hms.opd.view");
  const dateObj = new Date(`${dateIso}T00:00:00.000Z`);
  const dow = dateObj.getUTCDay();
  const [schedules, booked] = await Promise.all([
    db.doctorSchedule.findMany({
      where: { tenantId: ctx.tenantId, hospitalId, doctorId, dayOfWeek: dow, active: true },
      orderBy: { startTime: "asc" },
    }),
    db.opdAppointment.findMany({
      where: {
        tenantId: ctx.tenantId,
        hospitalId,
        doctorId,
        appointmentDate: dateObj,
        status: { notIn: ["cancelled", "rescheduled"] },
        slotStartTime: { not: null },
      },
      select: { slotStartTime: true },
    }),
  ]);
  const bookedSet = new Set(booked.map((b) => b.slotStartTime!).filter(Boolean));
  return schedules.flatMap((s) =>
    generateScheduleSlots(s.startTime, s.endTime, s.slotMinutes, bookedSet).map((slot) => ({
      ...slot,
      roomNo: s.roomNo,
      scheduleId: s.id,
    })),
  );
}

export async function bookAppointment(ctx: HmsCtx, raw: unknown) {
  const i = bookAppointmentSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, {
    perm: "hms.opd.manage",
    hospitalId: i.hospitalId,
    departmentId: i.departmentId,
    patientId: i.patientId,
    write: true,
  });

  const dateObj = new Date(`${i.appointmentDate}T00:00:00.000Z`);
  const checkInNow = i.autoCheckIn ?? i.bookingSource === "walk_in";

  let notifId: string | null = null;
  const res = await db.$transaction(async (tx) => {
    const org = await requireOrgForTenant(tx, ctx.tenantId);
    const [dept, doc, pat] = await Promise.all([
      tx.hospitalDepartment.findFirst({ where: { id: i.departmentId, hospitalId: i.hospitalId, tenantId: ctx.tenantId, active: true } }),
      tx.doctorProfile.findFirst({ where: { id: i.doctorId, tenantId: ctx.tenantId, status: { not: "inactive" } } }),
      tx.patient.findFirst({ where: { id: i.patientId, tenantId: ctx.tenantId, status: "active" } }),
    ]);
    if (!dept) throw new UserError("Department not found or inactive.");
    if (!doc) throw new UserError("Doctor profile not found or inactive.");
    if (!pat) throw new UserError("Active patient not found.");

    if (i.slotStartTime) {
      const clash = await tx.opdAppointment.findFirst({
        where: {
          tenantId: ctx.tenantId,
          hospitalId: i.hospitalId,
          doctorId: i.doctorId,
          appointmentDate: dateObj,
          slotStartTime: i.slotStartTime,
          status: { notIn: ["cancelled", "rescheduled"] },
        },
      });
      if (clash) throw new UserError(`Slot ${i.slotStartTime} is already booked for Dr ${doc.fullName}.`);
    }

    const seq = await nextSeq(tx, ctx.tenantId, `APT:${org.code}:${i.appointmentDate.slice(0, 4)}`);
    const appointmentNo = `APT-${i.appointmentDate.slice(0, 4)}-${pad(seq, 6)}`;
    const feePaise = i.visitType === "follow_up" ? doc.followUpFeePaise : doc.consultationFeePaise;

    const appointment = await tx.opdAppointment.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: org.id,
        hospitalId: i.hospitalId,
        departmentId: i.departmentId,
        doctorId: i.doctorId,
        patientId: i.patientId,
        appointmentNo,
        bookingSource: i.bookingSource,
        appointmentDate: dateObj,
        slotStartTime: i.slotStartTime || null,
        slotEndTime: i.slotEndTime || null,
        visitType: i.visitType,
        priority: i.priority,
        status: checkInNow ? "checked_in" : "booked",
        chiefComplaint: i.chiefComplaint || null,
        previousEncounterId: i.previousEncounterId ?? null,
        feePaise,
        createdBy: ctx.userId,
      },
    });

    const token = checkInNow
      ? await issueQueueTokenTx(tx, {
          tenantId: ctx.tenantId,
          hospitalId: i.hospitalId,
          departmentId: i.departmentId,
          deptCode: dept.code,
          doctorId: i.doctorId,
          patientId: i.patientId,
          appointmentId: appointment.id,
          queueDate: dateObj,
          dateIso: i.appointmentDate,
          priority: i.priority,
          slotMinutes: doc.opdSlotMinutes,
        })
      : null;

    const notif = await queueNotification(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: pat.id,
      email: pat.email,
      phone: pat.phone,
      eventType: "appointment_booked",
      message: token
        ? `OPD Token ${token.tokenNo} issued for Dr ${doc.fullName} on ${i.appointmentDate}. Est wait ${token.estimatedWaitMinutes}m.`
        : `Appointment ${appointmentNo} confirmed with Dr ${doc.fullName} on ${i.appointmentDate}${i.slotStartTime ? ` at ${i.slotStartTime}` : ""}.`,
    });
    notifId = notif?.id ?? null;

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: pat.id,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "edit",
      resource: "patient_chart",
      resourceId: appointment.id,
      reason: `OPD ${i.bookingSource} appointment ${appointmentNo}`,
      ip: ctx.ip ?? null,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: checkInNow ? "OPD walk-in checked in" : "OPD appointment booked",
      entity: "opd_appointment",
      entityId: appointment.id,
      detail: `${appointmentNo} · ${pat.uhid} → Dr ${doc.fullName}${token ? ` · Token ${token.tokenNo}` : ""}`,
      ip: ctx.ip ?? null,
    });

    return { appointment, token };
  });
  await dispatchNotificationSafe(notifId);
  return res;
}

export async function checkInAppointment(ctx: HmsCtx, appointmentId: string, hospitalId: string) {
  await authorizeHospitalScope(db, ctx, { perm: "hms.opd.manage", hospitalId, write: true });
  return db.$transaction(async (tx) => {
    const apt = await tx.opdAppointment.findFirst({
      where: { id: appointmentId, hospitalId, tenantId: ctx.tenantId },
      include: { department: true, doctor: true, token: true },
    });
    if (!apt) throw new UserError("Appointment not found.");
    if (apt.token) return apt.token;
    if (apt.status !== "booked") throw new UserError(`Cannot check in appointment in status '${apt.status}'.`);

    await tx.opdAppointment.update({
      where: { id: apt.id },
      data: { status: "checked_in", version: { increment: 1 } },
    });

    const dateIso = apt.appointmentDate.toISOString().slice(0, 10);
    const token = await issueQueueTokenTx(tx, {
      tenantId: ctx.tenantId,
      hospitalId,
      departmentId: apt.departmentId,
      deptCode: apt.department.code,
      doctorId: apt.doctorId,
      patientId: apt.patientId,
      appointmentId: apt.id,
      queueDate: apt.appointmentDate,
      dateIso,
      priority: apt.priority as (typeof OPD_PRIORITIES)[number],
      slotMinutes: apt.doctor.opdSlotMinutes,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "OPD patient checked in",
      entity: "opd_queue_token",
      entityId: token.id,
      detail: `${apt.appointmentNo} → Token ${token.tokenNo}`,
      ip: ctx.ip ?? null,
    });
    return token;
  });
}

export async function rescheduleAppointment(ctx: HmsCtx, raw: unknown) {
  const i = rescheduleAppointmentSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.opd.manage", hospitalId: i.hospitalId, write: true });
  const dateObj = new Date(`${i.appointmentDate}T00:00:00.000Z`);

  const res = await db.$transaction(async (tx) => {
    const existing = await tx.opdAppointment.findFirst({
      where: { id: i.appointmentId, hospitalId: i.hospitalId, tenantId: ctx.tenantId },
      include: { token: true },
    });
    if (!existing) throw new UserError("Appointment not found.");
    if (existing.status !== "booked") throw new UserError("Only booked appointments not yet checked in can be rescheduled.");
    const nextDoctorId = i.doctorId ?? existing.doctorId;

    if (i.slotStartTime) {
      const clash = await tx.opdAppointment.findFirst({
        where: {
          tenantId: ctx.tenantId,
          hospitalId: i.hospitalId,
          doctorId: nextDoctorId,
          appointmentDate: dateObj,
          slotStartTime: i.slotStartTime,
          status: { notIn: ["cancelled", "rescheduled"] },
          NOT: { id: existing.id },
        },
      });
      if (clash) throw new UserError(`Target slot ${i.slotStartTime} is already booked.`);
    }

    const updated = await tx.opdAppointment.updateMany({
      where: { id: existing.id, version: i.version },
      data: {
        doctorId: nextDoctorId,
        appointmentDate: dateObj,
        slotStartTime: i.slotStartTime || null,
        slotEndTime: i.slotEndTime || null,
        rescheduledFromId: existing.id,
        version: { increment: 1 },
      },
    });
    if (!updated.count) throw new UserError("Appointment was updated concurrently. Refresh and retry.");

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "OPD appointment rescheduled",
      entity: "opd_appointment",
      entityId: existing.id,
      detail: `${existing.appointmentNo} → ${i.appointmentDate} ${i.slotStartTime || ""}`,
      ip: ctx.ip ?? null,
    });
    return tx.opdAppointment.findUniqueOrThrow({ where: { id: existing.id } });
  });
  return res;
}

export async function cancelAppointment(ctx: HmsCtx, raw: unknown) {
  const i = cancelAppointmentSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.opd.manage", hospitalId: i.hospitalId, write: true });

  let notifId: string | null = null;
  const res = await db.$transaction(async (tx) => {
    const existing = await tx.opdAppointment.findFirst({
      where: { id: i.appointmentId, hospitalId: i.hospitalId, tenantId: ctx.tenantId },
      include: { patient: true, token: true },
    });
    if (!existing) throw new UserError("Appointment not found.");
    if (["completed", "cancelled"].includes(existing.status)) {
      throw new UserError(`Appointment is already '${existing.status}'.`);
    }

    await tx.opdAppointment.update({
      where: { id: existing.id },
      data: { status: "cancelled", cancelReason: i.reason, version: { increment: 1 } },
    });
    if (existing.token) {
      await tx.opdQueueToken.update({ where: { id: existing.token.id }, data: { status: "cancelled" } });
    }
    const notif = await queueNotification(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: existing.patientId,
      email: existing.patient.email,
      phone: existing.patient.phone,
      eventType: "appointment_cancelled",
      message: `Appointment ${existing.appointmentNo} has been cancelled (${i.reason}).`,
    });
    notifId = notif?.id ?? null;
    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "OPD appointment cancelled",
      entity: "opd_appointment",
      entityId: existing.id,
      detail: `${existing.appointmentNo} · ${i.reason}`,
      ip: ctx.ip ?? null,
    });
    return { cancelled: true };
  });
  await dispatchNotificationSafe(notifId);
  return res;
}

export async function updateQueueTokenStatus(ctx: HmsCtx, raw: unknown) {
  const i = updateTokenStatusSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.opd.manage", hospitalId: i.hospitalId, write: true });

  let notifId: string | null = null;
  const res = await db.$transaction(async (tx) => {
    const tok = await tx.opdQueueToken.findFirst({
      where: { id: i.tokenId, hospitalId: i.hospitalId, tenantId: ctx.tenantId },
      include: { patient: true, doctor: true },
    });
    if (!tok) throw new UserError("Queue token not found.");

    const now = new Date();
    const updated = await tx.opdQueueToken.update({
      where: { id: tok.id },
      data: {
        status: i.status,
        ...(i.roomNo ? { roomNo: i.roomNo } : {}),
        ...(i.status === "called" ? { calledAt: now } : {}),
        ...(i.status === "in_consultation" ? { consultStartedAt: now } : {}),
        ...(i.status === "completed" ? { completedAt: now } : {}),
      },
    });

    const aptStatus =
      i.status === "in_consultation"
        ? "in_consultation"
        : i.status === "completed"
          ? "completed"
          : i.status === "cancelled"
            ? "cancelled"
            : undefined;
    if (aptStatus) {
      await tx.opdAppointment.update({
        where: { id: tok.appointmentId },
        data: { status: aptStatus, version: { increment: 1 } },
      });
    }

    if (i.status === "called") {
      const notif = await queueNotification(tx, {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        patientId: tok.patientId,
        email: tok.patient.email,
        phone: tok.patient.phone,
        eventType: "token_called",
        message: `Token ${tok.tokenNo} is now called for Dr ${tok.doctor.fullName}${updated.roomNo ? ` (${updated.roomNo})` : ""}.`,
      });
      notifId = notif?.id ?? null;
    }

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: `OPD token ${i.status}`,
      entity: "opd_queue_token",
      entityId: tok.id,
      detail: `${tok.tokenNo} · ${tok.patient.uhid}`,
      ip: ctx.ip ?? null,
    });
    return updated;
  });
  await dispatchNotificationSafe(notifId);
  return res;
}

export async function listOpdQueue(
  ctx: HmsCtx,
  opts: { hospitalId?: string; departmentId?: string; doctorId?: string; dateIso?: string } = {},
) {
  authorizeHms(ctx, "hms.opd.view");
  const dateIso = opts.dateIso || todayISO();
  const dateObj = new Date(`${dateIso}T00:00:00.000Z`);

  const [appointments, tokens] = await Promise.all([
    db.opdAppointment.findMany({
      where: {
        tenantId: ctx.tenantId,
        ...(opts.hospitalId ? { hospitalId: opts.hospitalId } : {}),
        ...(opts.departmentId ? { departmentId: opts.departmentId } : {}),
        ...(opts.doctorId ? { doctorId: opts.doctorId } : {}),
        appointmentDate: dateObj,
      },
      include: {
        patient: { select: { id: true, uhid: true, fullName: true, phone: true, gender: true, patientCategory: true } },
        doctor: { select: { id: true, fullName: true, specialization: true, opdSlotMinutes: true } },
        department: { select: { id: true, code: true, name: true } },
        hospital: { select: { id: true, code: true, name: true } },
        token: true,
        encounter: { select: { id: true, encounterNo: true, status: true } },
      },
      orderBy: [{ createdAt: "asc" }],
    }),
    db.opdQueueToken.findMany({
      where: {
        tenantId: ctx.tenantId,
        ...(opts.hospitalId ? { hospitalId: opts.hospitalId } : {}),
        ...(opts.departmentId ? { departmentId: opts.departmentId } : {}),
        ...(opts.doctorId ? { doctorId: opts.doctorId } : {}),
        queueDate: dateObj,
        status: { in: ["waiting", "called", "in_consultation"] },
      },
      include: {
        patient: { select: { id: true, uhid: true, fullName: true } },
        doctor: { select: { id: true, fullName: true, opdSlotMinutes: true } },
        department: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ priorityRank: "asc" }, { tokenSeq: "asc" }],
    }),
  ]);

  // Recalculate live estimated wait minutes per doctor based on waiting position
  const posByDoc = new Map<string, number>();
  const liveQueue = tokens.map((t) => {
    const pos = posByDoc.get(t.doctorId) ?? 0;
    const estWait = t.status === "waiting" ? estimateWaitMinutes(pos, t.doctor.opdSlotMinutes) : 0;
    if (t.status === "waiting" || t.status === "called") posByDoc.set(t.doctorId, pos + 1);
    return { ...t, estimatedWaitMinutes: estWait };
  });

  return { dateIso, appointments, liveQueue };
}
