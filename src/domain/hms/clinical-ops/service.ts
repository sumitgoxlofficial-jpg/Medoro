import { randomUUID } from "node:crypto";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { nextSeq, pad } from "@/server/sequence";
import { UserError } from "@/server/action";
import { addDays, dateOnly, todayISO } from "@/lib/dates";
import { authorizeHms, authorizeHospitalScope, logPatientAccess, requireOrgForTenant, type HmsCtx } from "../context";
import {
  collectBloodUnitSchema,
  createOtRoomSchema,
  createRadiologyDirectOrderSchema,
  issueBloodUnitSchema,
  recordTransfusionReactionSchema,
  registerDonorSchema,
  reportRadiologyStudySchema,
  scheduleOtSchema,
  screenBloodUnitSchema,
  updateOtProgressSchema,
} from "./contracts";

const RBC_COMPATIBILITY: Record<string, readonly string[]> = {
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
};

/** Evaluates ABO/Rh compatibility for RBC/whole blood vs plasma components. */
export function isBloodCompatible(recipientGroup: string, donorGroup: string, component: string): boolean {
  if (!recipientGroup || recipientGroup === "unknown") return donorGroup === "O-" && component === "prbc";
  if (component === "ffp" || component === "cryo") {
    // Plasma universal donor is AB
    const recBase = recipientGroup.replace(/[+-]$/, "");
    const donBase = donorGroup.replace(/[+-]$/, "");
    if (donBase === "AB") return true;
    if (recBase === "O") return true;
    return recBase === donBase;
  }
  const allowed = RBC_COMPATIBILITY[recipientGroup];
  return allowed ? allowed.includes(donorGroup) : false;
}

// ── Radiology (RIS / PACS) ──

export async function createRadiologyOrderAndStudy(ctx: HmsCtx, raw: unknown) {
  const i = createRadiologyDirectOrderSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.ris.view", hospitalId: i.hospitalId, patientId: i.patientId, write: true });

  return db.$transaction(async (tx) => {
    const org = await requireOrgForTenant(tx, ctx.tenantId);
    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `RAD:${org.code}:${year}`);
    const orderNo = `RAD-${year}-${pad(seq, 6)}`;
    const accessionNo = `ACC-${year}-${pad(seq, 6)}`;
    const studyUid = `1.2.826.0.1.3680043.8.498.${Date.now()}.${seq}`;

    const order = await tx.radiologyOrderRequest.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: org.id,
        hospitalId: i.hospitalId,
        patientId: i.patientId,
        doctorId: i.doctorId ?? null,
        orderNo,
        modality: i.modality,
        studyName: i.studyName,
        bodyPart: i.bodyPart || null,
        priority: i.priority,
        clinicalIndication: i.clinicalIndication || null,
        status: "scheduled",
      },
    });

    const study = await tx.radiologyStudy.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        radiologyOrderId: order.id,
        patientId: i.patientId,
        accessionNo,
        studyUid,
        modality: i.modality,
        scannerRoom: i.scannerRoom || `${i.modality.toUpperCase()}-ROOM-1`,
        scheduledAt: new Date(),
        pacsViewerUrl: `/pacs/viewer?studyUID=${encodeURIComponent(studyUid)}`,
        status: "scheduled",
        technicianName: ctx.userName,
      },
    });

    return { order, study };
  });
}

export async function reportRadiologyStudy(ctx: HmsCtx, raw: unknown) {
  const i = reportRadiologyStudySchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.ris.verify", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const study = await tx.radiologyStudy.findFirst({
      where: { id: i.studyId, tenantId: ctx.tenantId, hospitalId: i.hospitalId },
    });
    if (!study) throw new UserError("Radiology study not found.");

    const status = i.verify ? "verified" : "reported";
    const updated = await tx.radiologyStudy.update({
      where: { id: study.id },
      data: {
        findings: i.findings,
        impression: i.impression,
        dicomSeriesCount: i.dicomSeriesCount,
        pacsViewerUrl: i.pacsViewerUrl || study.pacsViewerUrl,
        radiologistId: i.radiologistId ?? null,
        verifiedAt: i.verify ? new Date() : null,
        acquiredAt: study.acquiredAt ?? new Date(),
        status,
        version: { increment: 1 },
      },
    });

    await tx.radiologyOrderRequest.update({
      where: { id: study.radiologyOrderId },
      data: { status },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: i.verify ? "hms.ris.verify" : "hms.ris.report",
      entity: "RadiologyStudy",
      entityId: study.id,
      ip: ctx.ip,
      after: { accessionNo: study.accessionNo, status },
    });

    return updated;
  });
}

// ── Operation Theatre (OT) ──

export async function createOtRoom(ctx: HmsCtx, raw: unknown) {
  const i = createOtRoomSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.ot.manage", hospitalId: i.hospitalId, write: true });
  return db.otRoom.create({
    data: {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      code: i.code,
      name: i.name,
      specialty: i.specialty || null,
      equipmentSummary: i.equipmentSummary || null,
    },
  });
}

export async function scheduleOtSurgery(ctx: HmsCtx, raw: unknown) {
  const i = scheduleOtSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.ot.manage", hospitalId: i.hospitalId, patientId: i.patientId, write: true });

  const start = new Date(i.scheduledStart);
  const end = new Date(i.scheduledEnd);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw new UserError("Invalid surgery schedule time window.");
  }

  return db.$transaction(async (tx) => {
    const overlap = await tx.otSchedule.findFirst({
      where: {
        otRoomId: i.otRoomId,
        status: { in: ["scheduled", "preop_cleared", "in_ot"] },
        scheduledStart: { lt: end },
        scheduledEnd: { gt: start },
      },
      select: { otNo: true },
    });
    if (overlap) {
      throw new UserError(`OT room is already booked (${overlap.otNo}) during this time slot.`);
    }

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `OT:${i.hospitalId}:${year}`);
    const otNo = `OT-${year}-${pad(seq, 6)}`;

    const sched = await tx.otSchedule.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        otRoomId: i.otRoomId,
        patientId: i.patientId,
        admissionId: i.admissionId ?? null,
        surgeonId: i.surgeonId,
        anaesthesiologistId: i.anaesthesiologistId ?? null,
        otNo,
        procedureName: i.procedureName,
        priority: i.priority,
        scheduledStart: start,
        scheduledEnd: end,
        preOpNotes: i.preOpNotes || null,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.ot.schedule",
      entity: "OtSchedule",
      entityId: sched.id,
      ip: ctx.ip,
      after: { otNo, procedureName: i.procedureName, start: start.toISOString() },
    });

    return sched;
  });
}

export async function updateOtProgress(ctx: HmsCtx, raw: unknown) {
  const i = updateOtProgressSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.ot.manage", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const sched = await tx.otSchedule.findFirst({
      where: { id: i.scheduleId, tenantId: ctx.tenantId, hospitalId: i.hospitalId },
    });
    if (!sched) throw new UserError("OT schedule not found.");

    const checklistDone = i.whoChecklistCompleted ?? sched.whoChecklistCompleted;
    if (i.status === "in_ot" && !checklistDone) {
      throw new UserError("WHO Surgical Safety Checklist must be completed before moving patient into OT.");
    }

    const updated = await tx.otSchedule.update({
      where: { id: sched.id },
      data: {
        status: i.status,
        whoChecklistCompleted: checklistDone,
        anaesthesiaType: i.anaesthesiaType !== undefined ? i.anaesthesiaType : sched.anaesthesiaType,
        anaesthesiaNotes: i.anaesthesiaNotes ?? sched.anaesthesiaNotes,
        operativeNotes: i.operativeNotes ?? sched.operativeNotes,
        postOpNotes: i.postOpNotes ?? sched.postOpNotes,
        implantsUsed: i.implantsUsed ?? sched.implantsUsed,
        recoveryScore: i.recoveryScore !== undefined ? i.recoveryScore : sched.recoveryScore,
      },
    });

    const roomStatus = i.status === "in_ot" ? "in_surgery" : i.status === "recovery" ? "sterilizing" : "available";
    await tx.otRoom.update({ where: { id: sched.otRoomId }, data: { status: roomStatus } });

    return updated;
  });
}

// ── Blood Bank ──

export async function registerBloodDonor(ctx: HmsCtx, raw: unknown) {
  const i = registerDonorSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.bloodbank.manage", hospitalId: i.hospitalId, write: true });

  const year = todayISO().slice(0, 4);
  const seq = await nextSeq(db, ctx.tenantId, `BBD:${i.hospitalId}:${year}`);
  return db.bloodDonor.create({
    data: {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      donorNo: `BBD-${year}-${pad(seq, 5)}`,
      fullName: i.fullName,
      bloodGroup: i.bloodGroup,
      gender: i.gender,
      phone: i.phone,
    },
  });
}

export async function collectBloodUnit(ctx: HmsCtx, raw: unknown) {
  const i = collectBloodUnitSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.bloodbank.manage", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    // Tenant/hospital isolation: a donor id from input must belong to this hospital.
    const donor = i.donorId
      ? await tx.bloodDonor.findFirst({ where: { id: i.donorId, tenantId: ctx.tenantId, hospitalId: i.hospitalId }, select: { id: true, fullName: true, bloodGroup: true, eligibleAfter: true, deferralReason: true } })
      : null;
    if (i.donorId && !donor) throw new UserError("Blood donor not found.");
    // Donor safety: a deferred donor, or one inside the minimum interval since the last donation, cannot donate.
    if (donor) {
      if (donor.deferralReason) throw new UserError(`Donor ${donor.fullName} is deferred (${donor.deferralReason}). Collection blocked.`);
      const today = todayISO();
      if (donor.eligibleAfter && donor.eligibleAfter.toISOString().slice(0, 10) > today) {
        throw new UserError(`Donor ${donor.fullName} is not eligible to donate until ${donor.eligibleAfter.toISOString().slice(0, 10)}.`);
      }
      if (donor.bloodGroup !== i.bloodGroup) {
        throw new UserError(`Blood group ${i.bloodGroup} does not match donor record (${donor.bloodGroup}).`);
      }
    }

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `BBU:${i.hospitalId}:${year}`);
    const unitNo = `BBU-${year}-${pad(seq, 6)}`;

    const unit = await tx.bloodUnit.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        donorId: i.donorId ?? null,
        unitNo,
        bloodGroup: i.bloodGroup,
        component: i.component,
        volumeMl: i.volumeMl,
        expiryDate: dateOnly(addDays(todayISO(), i.expiryDays)),
        screeningStatus: "pending",
        status: "quarantine",
      },
    });

    if (i.donorId) {
      await tx.bloodDonor.update({
        where: { id: donor!.id },
        data: {
          lastDonatedAt: new Date(),
          eligibleAfter: dateOnly(addDays(todayISO(), 90)),
          totalDonations: { increment: 1 },
        },
      });
    }

    return unit;
  });
}

export async function screenBloodUnit(ctx: HmsCtx, raw: unknown) {
  const i = screenBloodUnitSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.bloodbank.manage", hospitalId: i.hospitalId, write: true });

  const reactive = [i.hivStatus, i.hbvStatus, i.hcvStatus, i.syphilisStatus, i.malariaStatus].some((s) => s === "reactive");
  const target = await db.bloodUnit.findFirst({
    where: { id: i.unitId, tenantId: ctx.tenantId, hospitalId: i.hospitalId },
    select: { id: true },
  });
  if (!target) throw new UserError("Blood unit not found.");
  return db.bloodUnit.update({
    where: { id: target.id },
    data: {
      hivStatus: i.hivStatus,
      hbvStatus: i.hbvStatus,
      hcvStatus: i.hcvStatus,
      syphilisStatus: i.syphilisStatus,
      malariaStatus: i.malariaStatus,
      screeningStatus: reactive ? "reactive" : "cleared",
      status: reactive ? "discarded" : "available",
      screenedBy: ctx.userName,
    },
  });
}

export async function crossmatchAndIssueBlood(ctx: HmsCtx, raw: unknown) {
  const i = issueBloodUnitSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.bloodbank.manage", hospitalId: i.hospitalId, patientId: i.patientId, write: true });

  return db.$transaction(async (tx) => {
    const unit = await tx.bloodUnit.findFirst({
      where: { id: i.unitId, tenantId: ctx.tenantId, hospitalId: i.hospitalId },
    });
    if (!unit) throw new UserError("Blood unit not found.");
    if (unit.screeningStatus !== "cleared" || unit.status !== "available") {
      throw new UserError(`Blood unit ${unit.unitNo} is ${unit.status} (${unit.screeningStatus}) and cannot be issued.`);
    }

    const patient = await tx.patient.findFirstOrThrow({
      where: { id: i.patientId, tenantId: ctx.tenantId },
      select: { bloodGroup: true, fullName: true },
    });

    const compatible = isBloodCompatible(patient.bloodGroup, unit.bloodGroup, unit.component);
    if (!compatible) {
      throw new UserError(
        `ABO/Rh incompatibility: recipient ${patient.fullName} (${patient.bloodGroup}) cannot receive ${unit.bloodGroup} ${unit.component}.`,
      );
    }

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `BBX:${i.hospitalId}:${year}`);
    const requestNo = `BBX-${year}-${pad(seq, 6)}`;

    await tx.bloodUnit.update({ where: { id: unit.id }, data: { status: "issued" } });
    return tx.bloodCrossmatchIssue.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        requestNo,
        patientId: i.patientId,
        admissionId: i.admissionId ?? null,
        unitId: unit.id,
        compatibility: "compatible",
        crossmatchedBy: ctx.userName,
        issuedBy: ctx.userName,
        issuedAt: new Date(),
        transfusionReaction: i.transfusionReaction || null,
      },
    });
  });
}

export async function getClinicalOpsOverview(ctx: HmsCtx, hospitalId?: string) {
  authorizeHms(ctx, "hms.patient.view");
  const hospitals = await db.hospital.findMany({
    where: { tenantId: ctx.tenantId, active: true },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true },
  });
  const activeHospitalId = hospitalId ?? hospitals[0]?.id;
  if (!activeHospitalId) {
    return {
      hospitals,
      activeHospitalId: null,
      studies: [],
      otRooms: [],
      otSchedules: [],
      donors: [],
      bloodUnits: [],
      bloodIssues: [],
      doctors: [],
      patients: [],
    };
  }

  const [studies, otRooms, otSchedules, donors, bloodUnits, bloodIssues, doctors, patients] = await Promise.all([
    db.radiologyStudy.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        patient: { select: { uhid: true, fullName: true } },
        radiologyOrder: { select: { orderNo: true, studyName: true, priority: true } },
        radiologist: { select: { fullName: true } },
      },
    }),
    db.otRoom.findMany({ where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId, active: true }, orderBy: { code: "asc" } }),
    db.otSchedule.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { scheduledStart: "desc" },
      take: 40,
      include: {
        patient: { select: { uhid: true, fullName: true } },
        otRoom: { select: { code: true, name: true } },
        surgeon: { select: { fullName: true } },
        anaesthesiologist: { select: { fullName: true } },
      },
    }),
    db.bloodDonor.findMany({ where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId }, orderBy: { createdAt: "desc" }, take: 40 }),
    db.bloodUnit.findMany({ where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId }, orderBy: { expiryDate: "asc" }, take: 60 }),
    db.bloodCrossmatchIssue.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        patient: { select: { uhid: true, fullName: true, bloodGroup: true } },
        unit: { select: { unitNo: true, bloodGroup: true, component: true } },
        reactions: { orderBy: { reportedAt: "desc" }, take: 3 },
      },
    }),
    db.doctorProfile.findMany({
      where: { tenantId: ctx.tenantId, primaryHospitalId: activeHospitalId, status: "active" },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, specialization: true },
    }),
    db.patient.findMany({
      where: { tenantId: ctx.tenantId, status: "active" },
      orderBy: { createdAt: "desc" },
      take: 80,
      select: { id: true, uhid: true, fullName: true, bloodGroup: true },
    }),
  ]);

  return { hospitals, activeHospitalId, studies, otRooms, otSchedules, donors, bloodUnits, bloodIssues, doctors, patients, tokenSample: randomUUID() };
}

export async function getRadiologyStudyDetail(ctx: HmsCtx, studyId: string) {
  const study = await db.radiologyStudy.findFirst({
    where: {
      tenantId: ctx.tenantId,
      OR: [{ id: studyId }, { studyUid: studyId }, { accessionNo: studyId }],
    },
    include: {
      hospital: { select: { id: true, code: true, name: true } },
      patient: { select: { id: true, uhid: true, fullName: true, gender: true } },
      radiologyOrder: { select: { orderNo: true, studyName: true, bodyPart: true, priority: true, clinicalIndication: true } },
      radiologist: { select: { fullName: true, qualification: true } },
    },
  });
  if (!study) throw new UserError("Radiology study not found.");
  await authorizeHospitalScope(db, ctx, { perm: "hms.ris.view", hospitalId: study.hospitalId, patientId: study.patientId });
  await logPatientAccess(db, {
    tenantId: ctx.tenantId,
    hospitalId: study.hospitalId,
    patientId: study.patientId,
    userId: ctx.userId,
    userName: ctx.userName,
    accessType: "view",
    resource: "radiology_study",
    resourceId: study.id,
    reason: `Opened RIS/PACS study ${study.accessionNo}`,
    ip: ctx.ip ?? null,
  });
  return study;
}

export async function recordTransfusionReaction(ctx: HmsCtx, raw: unknown) {
  const i = recordTransfusionReactionSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.bloodbank.manage", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const issue = await tx.bloodCrossmatchIssue.findFirst({
      where: { id: i.issueId, hospitalId: i.hospitalId, tenantId: ctx.tenantId },
    });
    if (!issue) throw new UserError("Crossmatch issue record not found.");

    const reaction = await tx.bloodTransfusionReaction.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        issueId: issue.id,
        patientId: issue.patientId,
        vitalsBefore: i.vitalsBefore || null,
        vitalsAfter: i.vitalsAfter || null,
        reactionSeverity: i.reactionSeverity,
        symptoms: i.symptoms || null,
        actionTaken: i.actionTaken,
        reportedBy: ctx.userName,
      },
    });

    await tx.bloodCrossmatchIssue.update({
      where: { id: issue.id },
      data: { transfusionReaction: `${i.reactionSeverity}: ${i.actionTaken}` },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.bloodbank.reaction",
      entity: "BloodTransfusionReaction",
      entityId: reaction.id,
      ip: ctx.ip,
      after: { requestNo: issue.requestNo, severity: i.reactionSeverity },
    });

    return reaction;
  });
}
