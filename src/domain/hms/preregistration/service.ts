import { randomBytes } from "node:crypto";
import { db } from "@/server/db";
import { UserError } from "@/server/action";
import { writeAudit } from "@/server/audit";
import { nextSeq, pad } from "@/server/sequence";
import { todayISO } from "@/lib/dates";
import { authorizeHms, authorizeHospitalScope, logPatientAccess, requireOrgForTenant, type HmsCtx } from "../context";
import { enqueueHmsOutboxEvent } from "../outbox";
import { formatUhid } from "../patient/service";
import { issueQueueTokenTx } from "../opd/service";
import { convertPreRegSchema, lookupPreRegSchema, publicPreRegSchema } from "./contracts";

export function buildPreRegQrPayload(preRegNo: string, hospitalCode: string, preferredDate: string) {
  return `MEDORO-PREREG|${preRegNo}|${hospitalCode}|${preferredDate}`;
}

export async function listPublicHospitalsForPreReg() {
  const [hospitals, departments, doctors] = await Promise.all([
    db.hospital.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, city: true, state: true, phone: true },
      take: 100,
    }),
    db.hospitalDepartment.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, hospitalId: true, code: true, name: true, category: true },
      take: 400,
    }),
    db.doctorProfile.findMany({
      where: { status: "active" },
      orderBy: { fullName: "asc" },
      select: { id: true, primaryHospitalId: true, departmentId: true, fullName: true, specialization: true },
      take: 400,
    }),
  ]);
  return { hospitals, departments, doctors };
}

export async function createPublicPreRegistration(raw: unknown) {
  const i = publicPreRegSchema.parse(raw);
  const today = todayISO();
  if (i.preferredDate < today) {
    throw new UserError("Preferred OPD visit date cannot be in the past.");
  }
  const maxDate = new Date();
  maxDate.setUTCDate(maxDate.getUTCDate() + 30);
  if (i.preferredDate > maxDate.toISOString().slice(0, 10)) {
    throw new UserError("Online OPD pre-registration is open up to 30 days ahead.");
  }

  const hospital = await db.hospital.findFirst({
    where: { id: i.hospitalId, active: true },
    select: { id: true, tenantId: true, code: true, name: true },
  });
  if (!hospital) throw new UserError("Selected hospital not found or inactive.");

  const department = await db.hospitalDepartment.findFirst({
    where: { id: i.departmentId, hospitalId: hospital.id, tenantId: hospital.tenantId, active: true },
    select: { id: true, code: true, name: true },
  });
  if (!department) throw new UserError("Selected OPD department not found in this hospital.");

  let doctorName: string | null = null;
  if (i.doctorId) {
    const doctor = await db.doctorProfile.findFirst({
      where: { id: i.doctorId, tenantId: hospital.tenantId, status: "active" },
      select: { id: true, fullName: true },
    });
    if (!doctor) throw new UserError("Selected doctor not available.");
    doctorName = doctor.fullName;
  }

  const prefDateObj = new Date(`${i.preferredDate}T00:00:00.000Z`);

  const created = await db.$transaction(async (tx) => {
    const duplicateSameDay = await tx.opdPreRegistration.findFirst({
      where: {
        hospitalId: hospital.id,
        departmentId: department.id,
        phone: i.phone,
        preferredDate: prefDateObj,
        status: "pending",
      },
      select: { preRegNo: true },
    });
    if (duplicateSameDay) {
      throw new UserError(
        `An active pre-registration (${duplicateSameDay.preRegNo}) already exists for this mobile number and department on ${i.preferredDate}.`,
      );
    }

    const year = i.preferredDate.slice(0, 4);
    const seq = await nextSeq(tx, hospital.tenantId, `PREREG:${hospital.code}:${year}`);
    const preRegNo = `PREREG-${year}-${pad(seq, 6)}`;

    const row = await tx.opdPreRegistration.create({
      data: {
        tenantId: hospital.tenantId,
        hospitalId: hospital.id,
        departmentId: department.id,
        doctorId: i.doctorId || null,
        preRegNo,
        patientName: i.patientName,
        gender: i.gender,
        dob: i.dob ? new Date(`${i.dob}T00:00:00.000Z`) : null,
        phone: i.phone,
        email: i.email || null,
        abhaNumber: i.abhaNumber || null,
        preferredDate: prefDateObj,
        slotStartTime: i.slotStartTime || null,
        chiefComplaint: i.chiefComplaint || null,
        status: "pending",
      },
    });

    await enqueueHmsOutboxEvent(tx, {
      tenantId: hospital.tenantId,
      hospitalId: hospital.id,
      aggregateType: "opd_preregistration",
      aggregateId: row.id,
      eventType: "opd.preregistration.created",
      payload: {
        preRegNo,
        hospitalCode: hospital.code,
        departmentCode: department.code,
        preferredDate: i.preferredDate,
      },
    });

    return row;
  });

  return {
    id: created.id,
    preRegNo: created.preRegNo,
    hospitalCode: hospital.code,
    hospitalName: hospital.name,
    departmentName: department.name,
    doctorName,
    patientName: created.patientName,
    preferredDate: i.preferredDate,
    slotStartTime: created.slotStartTime,
    status: created.status,
    qrPayload: buildPreRegQrPayload(created.preRegNo, hospital.code, i.preferredDate),
  };
}

export async function lookupPublicPreRegistration(raw: unknown) {
  const i = lookupPreRegSchema.parse(raw);
  const found = await db.opdPreRegistration.findFirst({
    where: {
      preRegNo: { equals: i.preRegNo.trim(), mode: "insensitive" },
      phone: i.phone,
    },
    include: {
      hospital: { select: { code: true, name: true } },
      department: { select: { name: true } },
    },
  });
  if (!found) {
    throw new UserError("No matching pre-registration found for that Pre-Registration No and mobile number.");
  }
  const preferredDate = found.preferredDate.toISOString().slice(0, 10);
  return {
    preRegNo: found.preRegNo,
    patientName: found.patientName,
    hospitalCode: found.hospital.code,
    hospitalName: found.hospital.name,
    departmentName: found.department.name,
    preferredDate,
    slotStartTime: found.slotStartTime,
    status: found.status,
    createdAt: found.createdAt.toISOString(),
    qrPayload: buildPreRegQrPayload(found.preRegNo, found.hospital.code, preferredDate),
  };
}

export async function listHospitalPreRegistrations(
  ctx: HmsCtx,
  opts: { hospitalId?: string; status?: string } = {},
) {
  authorizeHms(ctx, "hms.opd.view");
  return db.opdPreRegistration.findMany({
    where: {
      tenantId: ctx.tenantId,
      ...(opts.hospitalId ? { hospitalId: opts.hospitalId } : {}),
      ...(opts.status ? { status: opts.status } : { status: "pending" }),
    },
    orderBy: [{ preferredDate: "asc" }, { createdAt: "desc" }],
    include: {
      hospital: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
    },
    take: 100,
  });
}

export async function convertPreRegistrationToOpd(ctx: HmsCtx, raw: unknown) {
  const i = convertPreRegSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.opd.manage", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const org = await requireOrgForTenant(tx, ctx.tenantId);
    const preReg = await tx.opdPreRegistration.findFirst({
      where: { id: i.preRegId, tenantId: ctx.tenantId, hospitalId: i.hospitalId },
      include: { hospital: true, department: true },
    });
    if (!preReg) throw new UserError("Pre-registration record not found.");
    if (preReg.status !== "pending") throw new UserError(`Pre-registration is already '${preReg.status}'.`);

    const doctor = await tx.doctorProfile.findFirst({
      where: { id: i.doctorId, tenantId: ctx.tenantId, status: { not: "inactive" } },
    });
    if (!doctor) throw new UserError("Assigned doctor not found or inactive.");

    let patient = i.existingPatientId
      ? await tx.patient.findFirst({ where: { id: i.existingPatientId, tenantId: ctx.tenantId, status: "active" } })
      : null;

    if (!patient) {
      const phoneMatch = await tx.patient.findFirst({
        where: {
          tenantId: ctx.tenantId,
          phone: preReg.phone,
          status: "active",
          fullName: { equals: preReg.patientName, mode: "insensitive" },
        },
      });
      patient = phoneMatch;
    }

    if (!patient) {
      const parts = preReg.patientName.trim().split(/\s+/);
      const firstName = parts[0] || preReg.patientName;
      const lastName = parts.length > 1 ? parts.slice(1).join(" ") : null;
      const year = new Date().getUTCFullYear();
      const uhidSeq = await nextSeq(tx, ctx.tenantId, `UHID:${org.code}:${year}`);
      const uhid = formatUhid(org.code, year, uhidSeq);
      const qrToken = `medoro:uhid:${randomBytes(12).toString("base64url")}`;

      patient = await tx.patient.create({
        data: {
          tenantId: ctx.tenantId,
          organizationId: org.id,
          registeredHospitalId: i.hospitalId,
          uhid,
          qrToken,
          firstName,
          lastName,
          fullName: preReg.patientName,
          gender: preReg.gender,
          dob: preReg.dob,
          phone: preReg.phone,
          email: preReg.email,
          abhaNumber: preReg.abhaNumber,
          patientCategory: "general",
          createdBy: ctx.userId,
        },
      });

      await logPatientAccess(tx, {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        patientId: patient.id,
        userId: ctx.userId,
        userName: ctx.userName,
        accessType: "register",
        resource: "patient_chart",
        resourceId: patient.id,
        reason: `Converted OPD pre-registration ${preReg.preRegNo}`,
        ip: ctx.ip ?? null,
      });
    }

    const dateIso = preReg.preferredDate.toISOString().slice(0, 10);
    const aptSeq = await nextSeq(tx, ctx.tenantId, `APT:${org.code}:${dateIso.slice(0, 4)}`);
    const appointmentNo = `APT-${dateIso.slice(0, 4)}-${pad(aptSeq, 6)}`;

    const appointment = await tx.opdAppointment.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: org.id,
        hospitalId: i.hospitalId,
        departmentId: preReg.departmentId,
        doctorId: doctor.id,
        patientId: patient.id,
        appointmentNo,
        bookingSource: "online",
        appointmentDate: preReg.preferredDate,
        slotStartTime: preReg.slotStartTime || null,
        visitType: "new",
        priority: i.priority,
        status: i.autoCheckIn ? "checked_in" : "booked",
        chiefComplaint: preReg.chiefComplaint || null,
        feePaise: doctor.consultationFeePaise,
        createdBy: ctx.userId,
      },
    });

    const token = i.autoCheckIn
      ? await issueQueueTokenTx(tx, {
          tenantId: ctx.tenantId,
          hospitalId: i.hospitalId,
          departmentId: preReg.departmentId,
          deptCode: preReg.department.code,
          doctorId: doctor.id,
          patientId: patient.id,
          appointmentId: appointment.id,
          queueDate: preReg.preferredDate,
          dateIso,
          priority: i.priority,
          slotMinutes: doctor.opdSlotMinutes,
        })
      : null;

    await tx.opdPreRegistration.update({
      where: { id: preReg.id },
      data: {
        status: "converted",
        convertedPatientId: patient.id,
        convertedAppointmentId: appointment.id,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "OPD pre-registration converted",
      entity: "opd_preregistration",
      entityId: preReg.id,
      detail: `${preReg.preRegNo} -> ${patient.uhid} / ${appointmentNo}${token ? ` / Token ${token.tokenNo}` : ""}`,
      ip: ctx.ip ?? null,
    });

    return { patient, appointment, token };
  });
}
