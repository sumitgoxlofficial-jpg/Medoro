import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { nextSeq, pad } from "@/server/sequence";
import { UserError } from "@/server/action";
import { todayISO } from "@/lib/dates";
import { authorizeHms, authorizeHospitalScope, logPatientAccess, requireOrgForTenant, type HmsCtx } from "../context";
import { dispatchNotificationSafe, queueHmsPatientNotification } from "../notifications";
import {
  admitPatientSchema,
  closeEmergencySchema,
  createDietaryOrderSchema,
  createShiftHandoverSchema,
  createWardSchema,
  dischargePatientSchema,
  doctorRoundSchema,
  nursingRecordSchema,
  registerEmergencySchema,
  transferBedSchema,
} from "./contracts";

/** Evaluates critical physiological vitals thresholds (SpO2 < 90, SBP < 90 or > 180, HR < 45 or > 130, Temp >= 39.5). */
export function isCriticalVitals(v: {
  vitalsBpSystolic?: number | null;
  vitalsPulse?: number | null;
  vitalsTempC?: number | null;
  vitalsSpo2?: number | null;
  vitalsRespRate?: number | null;
}): boolean {
  if (v.vitalsSpo2 != null && v.vitalsSpo2 < 90) return true;
  if (v.vitalsBpSystolic != null && (v.vitalsBpSystolic < 90 || v.vitalsBpSystolic > 180)) return true;
  if (v.vitalsPulse != null && (v.vitalsPulse < 45 || v.vitalsPulse > 130)) return true;
  if (v.vitalsTempC != null && v.vitalsTempC >= 39.5) return true;
  if (v.vitalsRespRate != null && (v.vitalsRespRate < 9 || v.vitalsRespRate > 28)) return true;
  return false;
}

/** Computes net 24h fluid balance (mL) across NursingRecord intake_output entries. */
export function computeFluidBalance(records: readonly { intakeMl?: number | null; outputMl?: number | null }[]) {
  let intakeMl = 0;
  let outputMl = 0;
  for (const r of records) {
    intakeMl += r.intakeMl ?? 0;
    outputMl += r.outputMl ?? 0;
  }
  return { intakeMl, outputMl, netBalanceMl: intakeMl - outputMl };
}

export async function createWardWithBeds(ctx: HmsCtx, raw: unknown) {
  const i = createWardSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.hospital.manage", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const ward = await tx.hospitalWard.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        buildingId: i.buildingId ?? null,
        departmentId: i.departmentId ?? null,
        code: i.code,
        name: i.name,
        wardType: i.wardType,
        floor: i.floor || null,
        dailyRatePaise: BigInt(Math.round(i.dailyRateRupees * 100)),
      },
    });

    const count = i.bedCount ?? 0;
    const prefix = i.bedPrefix?.trim().toUpperCase() || i.code;
    for (let idx = 1; idx <= count; idx++) {
      await tx.hospitalBed.create({
        data: {
          tenantId: ctx.tenantId,
          hospitalId: i.hospitalId,
          wardId: ward.id,
          bedCode: `${prefix}-${String(idx).padStart(2, "0")}`,
          bedType: i.bedType,
          status: "available",
        },
      });
    }

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.ward.create",
      entity: "HospitalWard",
      entityId: ward.id,
      ip: ctx.ip,
      after: { code: ward.code, wardType: ward.wardType, bedCount: count },
    });

    return tx.hospitalWard.findUniqueOrThrow({ where: { id: ward.id }, include: { beds: { orderBy: { bedCode: "asc" } } } });
  });
}

const TRIAGE_RANK: Record<string, number> = { red_resuscitation: 0, orange_emergent: 1, yellow_urgent: 2, green_less_urgent: 3, blue_non_urgent: 4 };
const ER_OPEN_STATUSES = ["triaged", "in_resuscitation", "observation"];

/** Live emergency board for one hospital: open cases, most critical triage level first, then longest waiting. */
export async function listEmergencyBoard(ctx: HmsCtx, hospitalId: string, opts: { includeClosed?: boolean } = {}) {
  await authorizeHospitalScope(db, ctx, { perm: "hms.er.triage", hospitalId });
  const rows = await db.emergencyVisit.findMany({
    where: { tenantId: ctx.tenantId, hospitalId, ...(opts.includeClosed ? {} : { status: { in: ER_OPEN_STATUSES } }) },
    orderBy: { triagedAt: "asc" },
    take: 200,
    include: {
      patient: { select: { id: true, uhid: true, fullName: true, gender: true } },
      doctor: { select: { id: true, fullName: true } },
    },
  });
  return rows
    .map((r) => ({ ...r, waitingMinutes: Math.max(0, Math.round((Date.now() - r.triagedAt.getTime()) / 60_000)) }))
    .sort((a, b) => (TRIAGE_RANK[a.triageLevel] ?? 9) - (TRIAGE_RANK[b.triageLevel] ?? 9) || a.triagedAt.getTime() - b.triagedAt.getTime());
}

export async function registerEmergencyVisit(ctx: HmsCtx, raw: unknown) {
  const i = registerEmergencySchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.er.triage", hospitalId: i.hospitalId, patientId: i.patientId, write: true });

  return db.$transaction(async (tx) => {
    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `ER:${i.hospitalId}:${year}`);
    const erNo = `ER-${year}-${pad(seq, 6)}`;

    const er = await tx.emergencyVisit.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        patientId: i.patientId,
        doctorId: i.doctorId ?? null,
        erNo,
        triageLevel: i.triageLevel,
        arrivalMode: i.arrivalMode,
        chiefComplaint: i.chiefComplaint,
        vitalsSummary: i.vitalsSummary || null,
        mlcFlag: i.mlcFlag,
        mlcCaseNo: i.mlcCaseNo || null,
        mlcPoliceStation: i.mlcPoliceStation || null,
        ambulanceReg: i.ambulanceReg || null,
        status: i.triageLevel === "red_resuscitation" ? "in_resuscitation" : "triaged",
        triagedBy: ctx.userName,
      },
    });

    if (i.triageLevel === "red_resuscitation" || i.mlcFlag) {
      await tx.hmsNotification.create({
        data: {
          tenantId: ctx.tenantId,
          hospitalId: i.hospitalId,
          patientId: i.patientId,
          channel: "in_app",
          recipient: i.hospitalId,
          eventType: i.mlcFlag ? "mlc_emergency_arrival" : "code_red_triage",
          message: `${i.mlcFlag ? "MLC" : "Code Red"} ${erNo}: ${i.chiefComplaint}${i.mlcCaseNo ? ` (MLC ${i.mlcCaseNo})` : ""}`,
          status: "queued",
        },
      });
    }

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: i.patientId,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "register",
      resource: "EmergencyVisit",
      resourceId: er.id,
      reason: `ER triage (${i.triageLevel})`,
      ip: ctx.ip,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.er.triage",
      entity: "EmergencyVisit",
      entityId: er.id,
      ip: ctx.ip,
      after: { erNo, triageLevel: i.triageLevel, mlcFlag: i.mlcFlag },
    });

    return er;
  });
}

export async function admitIpdPatient(ctx: HmsCtx, raw: unknown) {
  const i = admitPatientSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, {
    perm: "hms.ipd.admit",
    hospitalId: i.hospitalId,
    departmentId: i.departmentId,
    patientId: i.patientId,
    write: true,
  });

  let admitNotifId: string | null = null;
  const admissionResult = await db.$transaction(async (tx) => {
    const org = await requireOrgForTenant(tx, ctx.tenantId);

    // Atomic bed lock prevents double-booking a bed concurrently
    await tx.$queryRaw`SELECT id FROM "HospitalBed" WHERE id = ${i.bedId} AND "hospitalId" = ${i.hospitalId} FOR UPDATE`;
    const bed = await tx.hospitalBed.findFirst({
      where: { id: i.bedId, tenantId: ctx.tenantId, hospitalId: i.hospitalId, active: true },
      include: { ward: true },
    });
    if (!bed) throw new UserError("Selected bed not found in this hospital.");
    if (bed.status !== "available" && bed.status !== "reserved") {
      throw new UserError(`Bed ${bed.bedCode} is currently ${bed.status} and cannot be assigned.`);
    }

    const activeAdmission = await tx.ipdAdmission.findFirst({
      where: { tenantId: ctx.tenantId, patientId: i.patientId, status: { in: ["admitted", "icu", "discharge_planned"] } },
      select: { ipdNo: true },
    });
    if (activeAdmission) {
      throw new UserError(`Patient already has an active inpatient admission (${activeAdmission.ipdNo}).`);
    }

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `IPD:${org.code}:${year}`);
    const ipdNo = `IPD-${year}-${pad(seq, 6)}`;
    const isIcu = ["icu", "nicu", "picu", "ccu"].includes(bed.ward.wardType);

    const admission = await tx.ipdAdmission.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: org.id,
        hospitalId: i.hospitalId,
        departmentId: i.departmentId,
        patientId: i.patientId,
        attendingDoctorId: i.attendingDoctorId,
        emergencyVisitId: i.emergencyVisitId ?? null,
        currentWardId: bed.wardId,
        currentBedId: bed.id,
        ipdNo,
        admissionType: i.admissionType,
        admissionCategory: i.admissionCategory,
        provisionalDiagnosis: i.provisionalDiagnosis || null,
        status: isIcu ? "icu" : "admitted",
      },
    });

    await tx.hospitalBed.update({
      where: { id: bed.id },
      data: { status: "occupied", version: { increment: 1 } },
    });

    await tx.bedTransfer.create({
      data: {
        tenantId: ctx.tenantId,
        admissionId: admission.id,
        fromBedId: null,
        toBedId: bed.id,
        reason: `Initial admission (${i.admissionType})`,
        transferredBy: ctx.userId,
        transferredByName: ctx.userName,
      },
    });

    if (i.emergencyVisitId) {
      await tx.emergencyVisit.updateMany({
        where: { id: i.emergencyVisitId, tenantId: ctx.tenantId },
        data: { status: "admitted", closedAt: new Date() },
      });
    }

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: i.patientId,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "edit",
      resource: "IpdAdmission",
      resourceId: admission.id,
      reason: `Admitted to ${bed.ward.name} / ${bed.bedCode}`,
      ip: ctx.ip,
    });

    const admitNotif = await queueHmsPatientNotification(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: i.patientId,
      eventType: "ipd_admitted",
      message: `IPD admission ${ipdNo} confirmed in ${bed.ward.name} (${bed.bedCode}).`,
    });
    admitNotifId = admitNotif?.id ?? null;

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.ipd.admit",
      entity: "IpdAdmission",
      entityId: admission.id,
      ip: ctx.ip,
      after: { ipdNo, ward: bed.ward.code, bed: bed.bedCode },
    });

    return admission;
  });
  await dispatchNotificationSafe(admitNotifId);
  return admissionResult;
}

export async function transferIpdBed(ctx: HmsCtx, raw: unknown) {
  const i = transferBedSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.ipd.admit", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const admission = await tx.ipdAdmission.findFirst({
      where: { id: i.admissionId, tenantId: ctx.tenantId, hospitalId: i.hospitalId },
    });
    if (!admission) throw new UserError("Admission not found.");
    if (!["admitted", "icu", "discharge_planned"].includes(admission.status)) {
      throw new UserError("Only active admitted patients can transfer beds.");
    }

    await tx.$queryRaw`SELECT id FROM "HospitalBed" WHERE id IN (${admission.currentBedId}, ${i.toBedId}) FOR UPDATE`;
    const toBed = await tx.hospitalBed.findFirst({
      where: { id: i.toBedId, tenantId: ctx.tenantId, hospitalId: i.hospitalId, active: true },
      include: { ward: true },
    });
    if (!toBed || (toBed.status !== "available" && toBed.status !== "reserved")) {
      throw new UserError("Destination bed is not available.");
    }

    const fromBedId = admission.currentBedId;
    await tx.hospitalBed.update({ where: { id: fromBedId }, data: { status: "cleaning", version: { increment: 1 } } });
    await tx.hospitalBed.update({ where: { id: toBed.id }, data: { status: "occupied", version: { increment: 1 } } });

    const isIcu = ["icu", "nicu", "picu", "ccu"].includes(toBed.ward.wardType);
    const updated = await tx.ipdAdmission.update({
      where: { id: admission.id },
      data: {
        currentWardId: toBed.wardId,
        currentBedId: toBed.id,
        status: admission.status === "discharge_planned" ? "discharge_planned" : isIcu ? "icu" : "admitted",
        version: { increment: 1 },
      },
    });

    await tx.bedTransfer.create({
      data: {
        tenantId: ctx.tenantId,
        admissionId: admission.id,
        fromBedId,
        toBedId: toBed.id,
        reason: i.reason,
        transferredBy: ctx.userId,
        transferredByName: ctx.userName,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.ipd.transfer",
      entity: "IpdAdmission",
      entityId: admission.id,
      ip: ctx.ip,
      after: { fromBedId, toBedId: toBed.id, reason: i.reason },
    });

    return updated;
  });
}

export async function addDoctorRoundNote(ctx: HmsCtx, raw: unknown) {
  const i = doctorRoundSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.encounter.write", hospitalId: i.hospitalId, write: true });

  const admission = await db.ipdAdmission.findFirst({
    where: { id: i.admissionId, tenantId: ctx.tenantId, hospitalId: i.hospitalId },
  });
  if (!admission) throw new UserError("IPD admission not found.");

  return db.doctorRoundNote.create({
    data: {
      tenantId: ctx.tenantId,
      admissionId: admission.id,
      doctorId: i.doctorId,
      clinicalSummary: i.clinicalSummary,
      ordersSummary: i.ordersSummary || null,
      plan: i.plan || null,
      isSigned: true,
    },
  });
}

export async function recordNursingEntry(ctx: HmsCtx, raw: unknown) {
  const i = nursingRecordSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.nursing.write", hospitalId: i.hospitalId, write: true });

  const admission = await db.ipdAdmission.findFirst({
    where: { id: i.admissionId, tenantId: ctx.tenantId, hospitalId: i.hospitalId },
    select: { id: true, patientId: true, hospitalId: true },
  });
  if (!admission) throw new UserError("IPD admission not found.");

  const criticalAlert = isCriticalVitals(i);

  return db.$transaction(async (tx) => {
    const entry = await tx.nursingRecord.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: admission.hospitalId,
        admissionId: admission.id,
        patientId: admission.patientId,
        recordType: i.recordType,
        vitalsBpSystolic: i.vitalsBpSystolic ?? null,
        vitalsBpDiastolic: i.vitalsBpDiastolic ?? null,
        vitalsPulse: i.vitalsPulse ?? null,
        vitalsTempC: i.vitalsTempC ?? null,
        vitalsSpo2: i.vitalsSpo2 ?? null,
        vitalsRespRate: i.vitalsRespRate ?? null,
        intakeMl: i.intakeMl ?? null,
        outputMl: i.outputMl ?? null,
        medicationName: i.medicationName || null,
        doseGiven: i.doseGiven || null,
        shift: i.shift ?? null,
        notes: i.notes || null,
        criticalAlert,
        recordedBy: ctx.userId,
        recordedByName: ctx.userName,
      },
    });

    if (criticalAlert) {
      await tx.hmsNotification.create({
        data: {
          tenantId: ctx.tenantId,
          hospitalId: admission.hospitalId,
          patientId: admission.patientId,
          channel: "in_app",
          recipient: admission.hospitalId,
          eventType: "critical_inpatient_vitals",
          message: `Abnormal vitals recorded for admission (${i.vitalsSpo2 ? `SpO2 ${i.vitalsSpo2}% ` : ""}${i.vitalsBpSystolic ? `SBP ${i.vitalsBpSystolic}` : ""}). Review immediately.`,
          status: "queued",
        },
      });
    }

    return entry;
  });
}

export async function dischargeIpdPatient(ctx: HmsCtx, raw: unknown) {
  const i = dischargePatientSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.ipd.discharge", hospitalId: i.hospitalId, write: true });

  let dischargeNotifId: string | null = null;
  const dischargedResult = await db.$transaction(async (tx) => {
    const admission = await tx.ipdAdmission.findFirst({
      where: { id: i.admissionId, tenantId: ctx.tenantId, hospitalId: i.hospitalId },
    });
    if (!admission) throw new UserError("Admission not found.");
    if (admission.status === "discharged" || admission.status === "expired") {
      throw new UserError("Patient is already discharged.");
    }

    if (i.planDischargeOnly) {
      return tx.ipdAdmission.update({
        where: { id: admission.id },
        data: {
          status: "discharge_planned",
          plannedDischargeAt: new Date(),
          dischargeSummary: i.dischargeSummary,
          version: { increment: 1 },
        },
      });
    }

    await tx.hospitalBed.update({
      where: { id: admission.currentBedId },
      data: { status: "cleaning", version: { increment: 1 } },
    });

    const nextStatus = i.dischargeCondition === "expired" ? "expired" : i.dischargeCondition === "referred" ? "transferred" : "discharged";
    const discharged = await tx.ipdAdmission.update({
      where: { id: admission.id },
      data: {
        status: nextStatus,
        dischargedAt: new Date(),
        dischargeSummary: i.dischargeSummary,
        dischargeCondition: i.dischargeCondition,
        dischargeApprovedBy: ctx.userName,
        version: { increment: 1 },
      },
    });

    const notif = await queueHmsPatientNotification(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: admission.patientId,
      eventType: "ipd_discharged",
      message: `IPD admission ${admission.ipdNo} status updated to ${nextStatus}. Discharge summary is available in your Medoro Patient Portal.`,
    });
    dischargeNotifId = notif?.id ?? null;

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.ipd.discharge",
      entity: "IpdAdmission",
      entityId: admission.id,
      ip: ctx.ip,
      after: { ipdNo: admission.ipdNo, status: nextStatus, condition: i.dischargeCondition },
    });

    return discharged;
  });
  await dispatchNotificationSafe(dischargeNotifId);
  return dischargedResult;
}

export async function updateBedStatus(ctx: HmsCtx, hospitalId: string, bedId: string, status: "available" | "cleaning" | "maintenance" | "reserved" | "isolated") {
  await authorizeHospitalScope(db, ctx, { perm: "hms.ipd.admit", hospitalId, write: true });
  const bed = await db.hospitalBed.findFirst({ where: { id: bedId, hospitalId, tenantId: ctx.tenantId } });
  if (!bed) throw new UserError("Bed not found.");
  if (bed.status === "occupied") throw new UserError("Cannot manually change status of an occupied bed.");
  return db.hospitalBed.update({ where: { id: bed.id }, data: { status, version: { increment: 1 } } });
}

export async function getIpdErOverview(ctx: HmsCtx, hospitalId?: string) {
  authorizeHms(ctx, "hms.ipd.view");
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
      wards: [],
      admissions: [],
      emergencyVisits: [],
      nursingAlerts: [],
      departments: [],
      doctors: [],
      patients: [],
    };
  }

  const [wards, admissions, emergencyVisits, nursingAlerts, departments, doctors, patients] = await Promise.all([
    db.hospitalWard.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId, active: true },
      orderBy: { code: "asc" },
      include: { beds: { orderBy: { bedCode: "asc" } } },
    }),
    db.ipdAdmission.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { admittedAt: "desc" },
      take: 60,
      include: {
        patient: { select: { id: true, uhid: true, fullName: true, gender: true, bloodGroup: true } },
        attendingDoctor: { select: { id: true, fullName: true } },
        department: { select: { id: true, name: true } },
        currentWard: { select: { id: true, name: true, wardType: true } },
        currentBed: { select: { id: true, bedCode: true } },
        rounds: { orderBy: { roundedAt: "desc" }, take: 5, include: { doctor: { select: { fullName: true } } } },
        nursingRecords: { orderBy: { recordedAt: "desc" }, take: 10 },
        dietaryOrders: { orderBy: { createdAt: "desc" }, take: 5 },
        shiftHandovers: { orderBy: { createdAt: "desc" }, take: 5 },
      },
    }),
    db.emergencyVisit.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { triagedAt: "desc" },
      take: 50,
      include: {
        patient: { select: { id: true, uhid: true, fullName: true, gender: true } },
        doctor: { select: { id: true, fullName: true } },
      },
    }),
    db.nursingRecord.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId, criticalAlert: true },
      orderBy: { recordedAt: "desc" },
      take: 25,
      include: { patient: { select: { uhid: true, fullName: true } } },
    }),
    db.hospitalDepartment.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId, active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, category: true },
    }),
    db.doctorProfile.findMany({
      where: { tenantId: ctx.tenantId, primaryHospitalId: activeHospitalId, status: "active" },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, specialization: true },
    }),
    db.patient.findMany({
      where: { tenantId: ctx.tenantId, status: "active" },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, uhid: true, fullName: true },
    }),
  ]);

  return {
    hospitals,
    activeHospitalId,
    wards,
    admissions,
    emergencyVisits,
    nursingAlerts,
    departments,
    doctors,
    patients,
  };
}

export async function createDietaryOrder(ctx: HmsCtx, raw: unknown) {
  const i = createDietaryOrderSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.nursing.write", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const adm = await tx.ipdAdmission.findFirst({
      where: { id: i.admissionId, hospitalId: i.hospitalId, tenantId: ctx.tenantId },
    });
    if (!adm) throw new UserError("IPD admission not found.");

    const order = await tx.ipdDietaryOrder.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        admissionId: adm.id,
        patientId: adm.patientId,
        dietType: i.dietType,
        caloriesKcal: i.caloriesKcal ?? null,
        allergiesNote: i.allergiesNote || null,
        mealSchedule: i.mealSchedule || "morning_noon_evening_night",
        instructions: i.instructions || null,
        prescribedBy: ctx.userName,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.ipd.diet.create",
      entity: "IpdDietaryOrder",
      entityId: order.id,
      ip: ctx.ip,
      after: { ipdNo: adm.ipdNo, dietType: i.dietType, caloriesKcal: i.caloriesKcal },
    });

    return order;
  });
}

export async function createShiftHandover(ctx: HmsCtx, raw: unknown) {
  const i = createShiftHandoverSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.nursing.write", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const adm = await tx.ipdAdmission.findFirst({
      where: { id: i.admissionId, hospitalId: i.hospitalId, tenantId: ctx.tenantId },
    });
    if (!adm) throw new UserError("IPD admission not found.");

    const handover = await tx.clinicalShiftHandover.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        admissionId: adm.id,
        patientId: adm.patientId,
        shiftName: i.shiftName,
        situation: i.situation,
        background: i.background,
        assessment: i.assessment,
        recommendation: i.recommendation,
        handedOverBy: ctx.userName,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.ipd.handover.create",
      entity: "ClinicalShiftHandover",
      entityId: handover.id,
      ip: ctx.ip,
      after: { ipdNo: adm.ipdNo, shiftName: i.shiftName },
    });

    return handover;
  });
}

export async function acceptShiftHandover(ctx: HmsCtx, hospitalId: string, handoverId: string) {
  await authorizeHospitalScope(db, ctx, { perm: "hms.nursing.write", hospitalId, write: true });
  const existing = await db.clinicalShiftHandover.findFirst({
    where: { id: handoverId, hospitalId, tenantId: ctx.tenantId },
  });
  if (!existing) throw new UserError("Shift handover record not found.");
  if (existing.acceptedAt) return existing;

  return db.clinicalShiftHandover.update({
    where: { id: existing.id },
    data: { acceptedBy: ctx.userName, acceptedAt: new Date() },
  });
}

export async function closeEmergencyVisit(ctx: HmsCtx, raw: unknown) {
  const i = closeEmergencySchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.er.triage", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const visit = await tx.emergencyVisit.findFirst({
      where: { id: i.emergencyVisitId, hospitalId: i.hospitalId, tenantId: ctx.tenantId },
    });
    if (!visit) throw new UserError("Emergency visit not found.");

    const updated = await tx.emergencyVisit.update({
      where: { id: visit.id },
      data: {
        status: i.status,
        dispositionNotes: i.dispositionNotes,
        closedAt: new Date(),
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.er.close",
      entity: "EmergencyVisit",
      entityId: visit.id,
      ip: ctx.ip,
      after: { erNo: visit.erNo, status: i.status },
    });

    return updated;
  });
}
