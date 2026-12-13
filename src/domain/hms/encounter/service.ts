import { createHash } from "node:crypto";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { nextSeq, pad } from "@/server/sequence";
import { UserError } from "@/server/action";
import { enqueuePrescriptionFinalized, handOverSoon } from "@/domain/pharmaflow/intake";
import { todayISO } from "@/lib/dates";
import { HmsForbiddenError } from "../permissions";
import {
  authorizeHms,
  authorizeHospitalScope,
  logPatientAccess,
  requireOrgForTenant,
  type HmsCtx,
} from "../context";
import {
  addDiagnosisSchema,
  createLabOrderSchema,
  createPrescriptionSchema,
  createRadiologyOrderSchema,
  createReferralSchema,
  openEncounterSchema,
  saveClinicalNoteSchema,
  signEncounterSchema,
} from "./contracts";

/** Checks prescribed medicines against active patient allergies and returns human-readable warnings. */
export function detectAllergyConflicts(
  allergies: readonly { allergenName: string; severity: string }[],
  lines: readonly { medicineName: string; genericName?: string | null }[],
): string[] {
  const warnings: string[] = [];
  for (const line of lines) {
    const med = `${line.medicineName} ${line.genericName ?? ""}`.toLowerCase();
    for (const a of allergies) {
      const alg = a.allergenName.trim().toLowerCase();
      if (alg.length >= 3 && (med.includes(alg) || alg.includes(line.medicineName.trim().toLowerCase()))) {
        warnings.push(`Allergy alert (${a.severity}): ${line.medicineName} matches recorded allergen "${a.allergenName}".`);
      }
    }
  }
  return warnings;
}

export async function openEncounter(ctx: HmsCtx, raw: unknown) {
  const i = openEncounterSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, {
    perm: "hms.encounter.write",
    hospitalId: i.hospitalId,
    departmentId: i.departmentId,
    patientId: i.patientId,
    write: true,
  });

  return db.$transaction(async (tx) => {
    const org = await requireOrgForTenant(tx, ctx.tenantId);

    if (i.appointmentId) {
      const existing = await tx.clinicalEncounter.findUnique({ where: { appointmentId: i.appointmentId } });
      if (existing) return existing;
      await tx.opdAppointment.updateMany({
        where: { id: i.appointmentId, tenantId: ctx.tenantId },
        data: { status: "in_consultation", version: { increment: 1 } },
      });
      await tx.opdQueueToken.updateMany({
        where: { appointmentId: i.appointmentId, tenantId: ctx.tenantId },
        data: { status: "in_consultation", consultStartedAt: new Date() },
      });
    }

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `ENC:${org.code}:${year}`);
    const encounterNo = `ENC-${year}-${pad(seq, 6)}`;

    const encounter = await tx.clinicalEncounter.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: org.id,
        hospitalId: i.hospitalId,
        departmentId: i.departmentId,
        doctorId: i.doctorId,
        patientId: i.patientId,
        appointmentId: i.appointmentId ?? null,
        encounterNo,
        encounterType: i.encounterType,
        status: "in_consultation",
        createdBy: ctx.userId,
      },
    });

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: i.patientId,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "edit",
      resource: "patient_chart",
      resourceId: encounter.id,
      reason: `Clinical encounter ${encounterNo} opened`,
      ip: ctx.ip ?? null,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Clinical encounter opened",
      entity: "clinical_encounter",
      entityId: encounter.id,
      detail: encounterNo,
      ip: ctx.ip ?? null,
    });

    return encounter;
  });
}

export async function getEncounterDetail(ctx: HmsCtx, encounterId: string) {
  const encounter = await db.clinicalEncounter.findFirst({
    where: { id: encounterId, tenantId: ctx.tenantId },
    include: {
      hospital: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      doctor: true,
      appointment: { include: { token: true } },
      patient: {
        include: {
          allergies: { where: { active: true }, orderBy: { recordedAt: "desc" } },
          medicalHistories: { orderBy: [{ recordedAt: "desc" }, { version: "desc" }], take: 20 },
        },
      },
      notes: { orderBy: { version: "desc" } },
      diagnoses: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
      prescriptions: { include: { lines: true }, orderBy: { createdAt: "desc" } },
      labOrders: { orderBy: { createdAt: "desc" } },
      radiologyOrders: { orderBy: { createdAt: "desc" } },
      referrals: {
        include: {
          toDepartment: { select: { code: true, name: true } },
          toDoctor: { select: { fullName: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!encounter) throw new UserError("Encounter not found.");

  const scope = await authorizeHospitalScope(db, ctx, {
    perm: "hms.patient.view",
    hospitalId: encounter.hospitalId,
    departmentId: encounter.departmentId,
    patientId: encounter.patientId,
  });

  await logPatientAccess(db, {
    tenantId: ctx.tenantId,
    hospitalId: encounter.hospitalId,
    patientId: encounter.patientId,
    userId: ctx.userId,
    userName: ctx.userName,
    accessType: scope.via === "break_glass" ? "break_glass" : "view",
    resource: "patient_chart",
    resourceId: encounter.id,
    breakGlassId: scope.breakGlassId ?? null,
    ip: ctx.ip ?? null,
  });

  return encounter;
}

export async function listDoctorDeskEncounters(ctx: HmsCtx, opts: { hospitalId?: string; doctorId?: string } = {}) {
  authorizeHms(ctx, "hms.opd.view");
  return db.clinicalEncounter.findMany({
    where: {
      tenantId: ctx.tenantId,
      ...(opts.hospitalId ? { hospitalId: opts.hospitalId } : {}),
      ...(opts.doctorId ? { doctorId: opts.doctorId } : {}),
    },
    include: {
      patient: { select: { id: true, uhid: true, fullName: true, gender: true, bloodGroup: true } },
      doctor: { select: { id: true, fullName: true, specialization: true } },
      department: { select: { id: true, code: true, name: true } },
      appointment: { select: { appointmentNo: true, token: { select: { tokenNo: true } } } },
    },
    orderBy: { startedAt: "desc" },
    take: 100,
  });
}

export async function saveClinicalNote(ctx: HmsCtx, raw: unknown) {
  const i = saveClinicalNoteSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const enc = await tx.clinicalEncounter.findFirst({ where: { id: i.encounterId, hospitalId: i.hospitalId, tenantId: ctx.tenantId } });
    if (!enc) throw new UserError("Encounter not found.");
    await authorizeHospitalScope(tx, ctx, {
      perm: "hms.encounter.write",
      hospitalId: enc.hospitalId,
      departmentId: enc.departmentId,
      patientId: enc.patientId,
      write: true,
    });

    const latest = await tx.clinicalNoteVersion.findFirst({
      where: { encounterId: enc.id, tenantId: ctx.tenantId },
      orderBy: { version: "desc" },
    });

    if (latest && !latest.isSigned) {
      const updated = await tx.clinicalNoteVersion.update({
        where: { id: latest.id },
        data: {
          subjective: i.subjective || null,
          objective: i.objective || null,
          assessment: i.assessment || null,
          plan: i.plan || null,
          vitalsBpSystolic: i.vitalsBpSystolic ?? null,
          vitalsBpDiastolic: i.vitalsBpDiastolic ?? null,
          vitalsPulse: i.vitalsPulse ?? null,
          vitalsTempC: i.vitalsTempC ?? null,
          vitalsSpo2: i.vitalsSpo2 ?? null,
          vitalsWeightKg: i.vitalsWeightKg ?? null,
          vitalsHeightCm: i.vitalsHeightCm ?? null,
        },
      });
      return updated;
    }

    if (latest?.isSigned && (!i.amendmentReason || i.amendmentReason.length < 5)) {
      throw new UserError("Previous clinical note is signed. Provide an amendment reason (min 5 characters) to create a new version.");
    }

    const nextVer = (latest?.version ?? 0) + 1;
    const note = await tx.clinicalNoteVersion.create({
      data: {
        tenantId: ctx.tenantId,
        encounterId: enc.id,
        patientId: enc.patientId,
        hospitalId: enc.hospitalId,
        doctorId: enc.doctorId,
        subjective: i.subjective || null,
        objective: i.objective || null,
        assessment: i.assessment || null,
        plan: i.plan || null,
        vitalsBpSystolic: i.vitalsBpSystolic ?? null,
        vitalsBpDiastolic: i.vitalsBpDiastolic ?? null,
        vitalsPulse: i.vitalsPulse ?? null,
        vitalsTempC: i.vitalsTempC ?? null,
        vitalsSpo2: i.vitalsSpo2 ?? null,
        vitalsWeightKg: i.vitalsWeightKg ?? null,
        vitalsHeightCm: i.vitalsHeightCm ?? null,
        version: nextVer,
        supersedesId: latest?.id ?? null,
        amendmentReason: latest ? i.amendmentReason : null,
        authoredBy: ctx.userId,
        authoredByName: ctx.userName,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: latest ? "Clinical note amended" : "Clinical note created",
      entity: "clinical_note_version",
      entityId: note.id,
      detail: `${enc.encounterNo} · v${note.version}`,
      ip: ctx.ip ?? null,
    });
    return note;
  });
}

export async function signClinicalNote(ctx: HmsCtx, noteId: string, hospitalId: string) {
  authorizeHms(ctx, "hms.encounter.sign", { write: true });
  return db.$transaction(async (tx) => {
    const note = await tx.clinicalNoteVersion.findFirst({ where: { id: noteId, hospitalId, tenantId: ctx.tenantId } });
    if (!note) throw new UserError("Clinical note not found.");
    if (note.isSigned) throw new UserError("This clinical note is already signed and immutable.");
    await authorizeHospitalScope(tx, ctx, { perm: "hms.encounter.sign", hospitalId, patientId: note.patientId, write: true });

    const signed = await tx.clinicalNoteVersion.update({
      where: { id: note.id },
      data: { isSigned: true, signedBy: ctx.userId, signedByName: ctx.userName, signedAt: new Date() },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Clinical note signed",
      entity: "clinical_note_version",
      entityId: note.id,
      detail: `v${note.version} signed`,
      ip: ctx.ip ?? null,
    });
    return signed;
  });
}

export async function addDiagnosis(ctx: HmsCtx, raw: unknown) {
  const i = addDiagnosisSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const enc = await tx.clinicalEncounter.findFirst({ where: { id: i.encounterId, hospitalId: i.hospitalId, tenantId: ctx.tenantId } });
    if (!enc) throw new UserError("Encounter not found.");
    await authorizeHospitalScope(tx, ctx, { perm: "hms.encounter.write", hospitalId: enc.hospitalId, departmentId: enc.departmentId, patientId: enc.patientId, write: true });

    const diag = await tx.encounterDiagnosis.create({
      data: {
        tenantId: ctx.tenantId,
        encounterId: enc.id,
        patientId: enc.patientId,
        codingSystem: i.codingSystem,
        icdCode: i.icdCode || null,
        description: i.description,
        diagnosisType: i.diagnosisType,
        isPrimary: i.isPrimary,
        notes: i.notes || null,
        recordedBy: ctx.userId,
      },
    });
    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Diagnosis documented",
      entity: "encounter_diagnosis",
      entityId: diag.id,
      detail: `${enc.encounterNo} · ${i.icdCode ? `${i.icdCode} ` : ""}${i.description}`,
      ip: ctx.ip ?? null,
    });
    return diag;
  });
}

export async function createPrescription(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.encounter.write", { write: true });
  const i = createPrescriptionSchema.parse(raw);
  const canSign = ctx.hmsPerms.has("hms.encounter.sign");
  const shouldSign = i.signNow;
  if (shouldSign && !canSign) {
    throw new HmsForbiddenError("hms.encounter.sign");
  }

  return db.$transaction(async (tx) => {
    const enc = await tx.clinicalEncounter.findFirst({ where: { id: i.encounterId, hospitalId: i.hospitalId, tenantId: ctx.tenantId } });
    if (!enc) throw new UserError("Encounter not found.");
    await authorizeHospitalScope(tx, ctx, { perm: "hms.encounter.write", hospitalId: enc.hospitalId, departmentId: enc.departmentId, patientId: enc.patientId, write: true });

    const allergies = await tx.patientAllergy.findMany({
      where: { tenantId: ctx.tenantId, patientId: enc.patientId, active: true },
      select: { allergenName: true, severity: true },
    });
    const allergyWarnings = detectAllergyConflicts(allergies, i.lines);

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `RX:${enc.organizationId}:${year}`);
    const rxNo = `RX-${year}-${pad(seq, 6)}`;

    const rx = await tx.prescriptionOrder.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: enc.organizationId,
        hospitalId: enc.hospitalId,
        encounterId: enc.id,
        patientId: enc.patientId,
        doctorId: enc.doctorId,
        rxNo,
        status: i.signNow ? "sent_to_pharmacy" : "draft",
        allergyWarnings,
        notes: i.notes || null,
        isSigned: i.signNow,
        signedBy: i.signNow ? ctx.userId : null,
        signedByName: i.signNow ? ctx.userName : null,
        signedAt: i.signNow ? new Date() : null,
        lines: {
          create: i.lines.map((l) => ({
            tenantId: ctx.tenantId,
            medicineId: l.medicineId ?? null,
            medicineName: l.medicineName,
            genericName: l.genericName || null,
            dosage: l.dosage,
            frequency: l.frequency,
            durationDays: l.durationDays,
            quantity: l.quantity,
            route: l.route,
            instructions: l.instructions || null,
          })),
        },
      },
      include: { lines: true },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: i.signNow ? "E-prescription signed & sent to pharmacy" : "E-prescription drafted",
      entity: "prescription_order",
      entityId: rx.id,
      detail: `${rxNo} · ${i.lines.length} medicine(s)${allergyWarnings.length ? ` · ${allergyWarnings.length} allergy warning(s)` : ""}`,
      ip: ctx.ip ?? null,
    });
    // PharmaFlow: a signed prescription is handed to the hospital pharmacy through the transactional outbox.
    if (i.signNow) await enqueuePrescriptionFinalized(tx, { id: rx.id, tenantId: ctx.tenantId, hospitalId: enc.hospitalId, version: rx.version });
    return rx;
  }).then((rx) => {
    if (rx.isSigned) handOverSoon(rx.id);
    return rx;
  });
}

export async function createLabOrder(ctx: HmsCtx, raw: unknown) {
  const i = createLabOrderSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const enc = await tx.clinicalEncounter.findFirst({ where: { id: i.encounterId, hospitalId: i.hospitalId, tenantId: ctx.tenantId } });
    if (!enc) throw new UserError("Encounter not found.");
    await authorizeHospitalScope(tx, ctx, { perm: "hms.encounter.write", hospitalId: enc.hospitalId, departmentId: enc.departmentId, patientId: enc.patientId, write: true });

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `LABORD:${enc.organizationId}:${year}`);
    const orderNo = `LAB-${year}-${pad(seq, 6)}`;

    const order = await tx.labOrderRequest.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: enc.organizationId,
        hospitalId: enc.hospitalId,
        encounterId: enc.id,
        patientId: enc.patientId,
        doctorId: enc.doctorId,
        orderNo,
        testCode: i.testCode.toUpperCase(),
        testName: i.testName,
        priority: i.priority,
        clinicalIndication: i.clinicalIndication || null,
      },
    });
    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Laboratory order created",
      entity: "lab_order_request",
      entityId: order.id,
      detail: `${orderNo} · ${i.testName} (${i.priority})`,
      ip: ctx.ip ?? null,
    });
    return order;
  });
}

export async function createRadiologyOrder(ctx: HmsCtx, raw: unknown) {
  const i = createRadiologyOrderSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const enc = await tx.clinicalEncounter.findFirst({ where: { id: i.encounterId, hospitalId: i.hospitalId, tenantId: ctx.tenantId } });
    if (!enc) throw new UserError("Encounter not found.");
    await authorizeHospitalScope(tx, ctx, { perm: "hms.encounter.write", hospitalId: enc.hospitalId, departmentId: enc.departmentId, patientId: enc.patientId, write: true });

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `RADORD:${enc.organizationId}:${year}`);
    const orderNo = `RAD-${year}-${pad(seq, 6)}`;

    const order = await tx.radiologyOrderRequest.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: enc.organizationId,
        hospitalId: enc.hospitalId,
        encounterId: enc.id,
        patientId: enc.patientId,
        doctorId: enc.doctorId,
        orderNo,
        modality: i.modality,
        studyName: i.studyName,
        bodyPart: i.bodyPart || null,
        priority: i.priority,
        clinicalIndication: i.clinicalIndication || null,
      },
    });
    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Radiology order created",
      entity: "radiology_order_request",
      entityId: order.id,
      detail: `${orderNo} · ${i.modality.toUpperCase()} ${i.studyName}`,
      ip: ctx.ip ?? null,
    });
    return order;
  });
}

export async function createClinicalReferral(ctx: HmsCtx, raw: unknown) {
  const i = createReferralSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const enc = await tx.clinicalEncounter.findFirst({ where: { id: i.encounterId, hospitalId: i.hospitalId, tenantId: ctx.tenantId } });
    if (!enc) throw new UserError("Encounter not found.");
    await authorizeHospitalScope(tx, ctx, { perm: "hms.encounter.write", hospitalId: enc.hospitalId, departmentId: enc.departmentId, patientId: enc.patientId, write: true });

    const ref = await tx.clinicalReferral.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: enc.hospitalId,
        encounterId: enc.id,
        patientId: enc.patientId,
        fromDoctorId: enc.doctorId,
        toHospitalId: i.toHospitalId ?? null,
        toDepartmentId: i.toDepartmentId ?? null,
        toDoctorId: i.toDoctorId ?? null,
        externalFacility: i.externalFacility || null,
        referralType: i.referralType,
        priority: i.priority,
        reason: i.reason,
        clinicalSummary: i.clinicalSummary || null,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Clinical referral created",
      entity: "clinical_referral",
      entityId: ref.id,
      detail: `${enc.encounterNo} · ${i.referralType} (${i.priority})`,
      ip: ctx.ip ?? null,
    });
    return ref;
  });
}

export async function signAndCompleteEncounter(ctx: HmsCtx, raw: unknown) {
  const i = signEncounterSchema.parse(raw);
  authorizeHms(ctx, "hms.encounter.sign", { write: true });

  return db.$transaction(async (tx) => {
    const enc = await tx.clinicalEncounter.findFirst({
      where: { id: i.encounterId, hospitalId: i.hospitalId, tenantId: ctx.tenantId },
      include: { notes: true, diagnoses: true, prescriptions: { include: { lines: true } }, labOrders: true, radiologyOrders: true },
    });
    if (!enc) throw new UserError("Encounter not found.");
    if (enc.status === "signed") throw new UserError("Encounter is already signed.");
    await authorizeHospitalScope(tx, ctx, { perm: "hms.encounter.sign", hospitalId: enc.hospitalId, departmentId: enc.departmentId, patientId: enc.patientId, write: true });

    const now = new Date();
    // Sign any unsigned draft notes & prescriptions inside this encounter
    await tx.clinicalNoteVersion.updateMany({
      where: { encounterId: enc.id, isSigned: false },
      data: { isSigned: true, signedBy: ctx.userId, signedByName: ctx.userName, signedAt: now },
    });
    const unsignedRx = enc.prescriptions.filter((p) => !p.isSigned);
    await tx.prescriptionOrder.updateMany({
      where: { encounterId: enc.id, isSigned: false },
      data: { isSigned: true, status: "sent_to_pharmacy", signedBy: ctx.userId, signedByName: ctx.userName, signedAt: now },
    });
    for (const p of unsignedRx) await enqueuePrescriptionFinalized(tx, { id: p.id, tenantId: ctx.tenantId, hospitalId: enc.hospitalId, version: p.version });

    const signatureHash = createHash("sha256")
      .update(
        JSON.stringify({
          encounterNo: enc.encounterNo,
          patientId: enc.patientId,
          doctorId: enc.doctorId,
          notes: enc.notes.map((n) => n.id),
          diagnoses: enc.diagnoses.map((d) => d.id),
          prescriptions: enc.prescriptions.map((p) => p.rxNo),
          signedAt: now.toISOString(),
        }),
      )
      .digest("hex");

    const signed = await tx.clinicalEncounter.update({
      where: { id: enc.id },
      data: {
        status: "signed",
        endedAt: now,
        followUpDate: i.followUpDate ? new Date(`${i.followUpDate}T00:00:00.000Z`) : null,
        followUpNotes: i.followUpNotes || null,
        signedBy: ctx.userId,
        signedByName: ctx.userName,
        signedAt: now,
        signatureHash,
        version: { increment: 1 },
      },
    });

    if (enc.appointmentId) {
      await tx.opdAppointment.updateMany({
        where: { id: enc.appointmentId },
        data: { status: "completed", version: { increment: 1 } },
      });
      await tx.opdQueueToken.updateMany({
        where: { appointmentId: enc.appointmentId },
        data: { status: "completed", completedAt: now },
      });
    }

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Clinical encounter digitally signed & completed",
      entity: "clinical_encounter",
      entityId: enc.id,
      detail: `${enc.encounterNo} · sha256:${signatureHash.slice(0, 12)}`,
      ip: ctx.ip ?? null,
    });
    return { signed, handedOver: unsignedRx.map((p) => p.id) };
  }).then(({ signed, handedOver }) => {
    for (const id of handedOver) handOverSoon(id);
    return signed;
  });
}
