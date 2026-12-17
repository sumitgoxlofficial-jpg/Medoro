import { randomBytes } from "node:crypto";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { nextSeq, pad } from "@/server/sequence";
import { UserError } from "@/server/action";
import {
  authorizeHms,
  authorizeHospitalScope,
  getOrgForTenant,
  logPatientAccess,
  requireOrgForTenant,
  type HmsCtx,
} from "../context";
import {
  addAllergySchema,
  addMedicalHistorySchema,
  amendMedicalHistorySchema,
  grantConsentSchema,
  grantFamilyAccessSchema,
  normalizePhone,
  registerPatientSchema,
  requestMergeSchema,
  reviewMergeSchema,
  revokeConsentSchema,
  updatePatientSchema,
} from "./contracts";

export const formatUhid = (orgCode: string, year: number, seq: number) =>
  `${orgCode.toUpperCase()}-${year}-${pad(seq, 6)}`;

export const fullNameOf = (first: string, middle?: string | null, last?: string | null) =>
  [first, middle, last].map((x) => x?.trim()).filter(Boolean).join(" ");

export type DuplicateCandidateInput = {
  fullName: string;
  phone?: string | null;
  dob?: string | null;
  gender?: string | null;
  abhaNumber?: string | null;
  employeeHealthId?: string | null;
  aadhaarLast4?: string | null;
};

export type ExistingCandidateRow = {
  id: string;
  uhid: string;
  fullName: string;
  phone: string | null;
  dob: Date | null;
  gender: string;
  abhaNumber: string | null;
  employeeHealthId: string | null;
  aadhaarLast4: string | null;
};

export type DuplicateMatch = {
  patientId: string;
  uhid: string;
  fullName: string;
  phone: string | null;
  dob: string | null;
  score: number;
  reasons: string[];
};

const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();

/** Pure duplicate scoring function used during registration and merge review. */
export function scoreDuplicateCandidates(
  input: DuplicateCandidateInput,
  candidates: readonly ExistingCandidateRow[],
): DuplicateMatch[] {
  const inName = normName(input.fullName);
  const inPhone = normalizePhone(input.phone);
  const inAbha = input.abhaNumber?.trim().replaceAll("-", "") || "";
  const inEmp = input.employeeHealthId?.trim().toUpperCase() || "";
  const inAadhaar = input.aadhaarLast4?.trim() || "";
  const inDob = input.dob?.trim() || "";

  const matches: DuplicateMatch[] = [];
  for (const c of candidates) {
    let score = 0;
    const reasons: string[] = [];
    const cDob = c.dob ? c.dob.toISOString().slice(0, 10) : "";

    if (inAbha && c.abhaNumber && inAbha === c.abhaNumber.replaceAll("-", "")) {
      score += 75;
      reasons.push("Exact ABHA number match");
    }
    if (inEmp && c.employeeHealthId && inEmp === c.employeeHealthId.toUpperCase()) {
      score += 65;
      reasons.push("Exact Employee Health ID match");
    }
    if (inPhone && c.phone && inPhone === normalizePhone(c.phone)) {
      score += 45;
      reasons.push("Exact mobile number match");
    }
    if (inAadhaar && c.aadhaarLast4 && inAadhaar === c.aadhaarLast4 && inDob && cDob === inDob) {
      score += 60;
      reasons.push("Aadhaar last 4 + DOB match");
    }
    const cName = normName(c.fullName);
    if (inName && cName === inName) {
      if (inDob && cDob === inDob) {
        score += 55;
        reasons.push("Exact full name + DOB match");
      } else {
        score += 30;
        reasons.push("Exact full name match");
      }
    } else if (inName && cName && (cName.includes(inName) || inName.includes(cName)) && inDob && cDob === inDob) {
      score += 30;
      reasons.push("Similar name + DOB match");
    }

    if (score >= 30) {
      matches.push({
        patientId: c.id,
        uhid: c.uhid,
        fullName: c.fullName,
        phone: c.phone,
        dob: cDob || null,
        score: Math.min(100, score),
        reasons,
      });
    }
  }
  return matches.sort((a, b) => b.score - a.score);
}

export async function findDuplicatePatients(ctx: HmsCtx, input: DuplicateCandidateInput, excludePatientId?: string) {
  authorizeHms(ctx, "hms.patient.view");
  const org = await requireOrgForTenant(db, ctx.tenantId);
  const phone = normalizePhone(input.phone);
  const or: Record<string, unknown>[] = [];
  if (phone) or.push({ phone });
  const digits = input.abhaNumber?.trim().replaceAll("-", "");
  if (digits) or.push({ abhaNumber: { in: [digits, digits.replace(/^(\d{2})(\d{4})(\d{4})(\d{4})$/, "$1-$2-$3-$4")] } });
  if (input.employeeHealthId?.trim()) or.push({ employeeHealthId: input.employeeHealthId.trim() });
  if (input.fullName.trim().length >= 3) {
    const firstToken = input.fullName.trim().split(/\s+/)[0];
    or.push({ fullName: { contains: firstToken, mode: "insensitive" } });
  }
  if (!or.length) return [];

  const rows = await db.patient.findMany({
    where: {
      tenantId: ctx.tenantId,
      organizationId: org.id,
      status: { not: "merged" },
      ...(excludePatientId ? { NOT: { id: excludePatientId } } : {}),
      OR: or as never,
    },
    select: {
      id: true,
      uhid: true,
      fullName: true,
      phone: true,
      dob: true,
      gender: true,
      abhaNumber: true,
      employeeHealthId: true,
      aadhaarLast4: true,
    },
    take: 50,
  });

  return scoreDuplicateCandidates(input, rows);
}

export async function registerPatient(ctx: HmsCtx, raw: unknown) {
  const i = registerPatientSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.patient.register", hospitalId: i.hospitalId, write: true });

  const fullName = fullNameOf(i.firstName, i.middleName, i.lastName);
  if (!i.isUnknownEmergency && !i.allowPotentialDuplicate) {
    const dups = await findDuplicatePatients(ctx, {
      fullName,
      phone: i.phone,
      dob: i.dob || null,
      gender: i.gender,
      abhaNumber: i.abhaNumber || null,
      employeeHealthId: i.employeeHealthId || null,
      aadhaarLast4: i.aadhaarLast4 || null,
    });
    if (dups.length > 0 && dups[0].score >= 60) {
      throw new UserError(
        `Potential duplicate patient found: ${dups[0].fullName} (${dups[0].uhid}, score ${dups[0].score}% — ${dups[0].reasons.join(", ")}). Confirm duplicate override or open the existing UHID.`,
      );
    }
  }

  return db.$transaction(async (tx) => {
    const org = await requireOrgForTenant(tx, ctx.tenantId);
    const hospital = await tx.hospital.findFirst({
      where: { id: i.hospitalId, tenantId: ctx.tenantId, active: true },
    });
    if (!hospital) throw new UserError("Hospital not found or inactive.");

    const year = new Date().getUTCFullYear();
    const seq = await nextSeq(tx, ctx.tenantId, `UHID:${org.code}:${year}`);
    const uhid = formatUhid(org.code, year, seq);
    const qrToken = `medoro:uhid:${randomBytes(12).toString("base64url")}`;

    const patient = await tx.patient.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: org.id,
        registeredHospitalId: hospital.id,
        uhid,
        qrToken,
        abhaNumber: i.abhaNumber || null,
        abhaAddress: i.abhaAddress || null,
        firstName: i.firstName,
        middleName: i.middleName || null,
        lastName: i.lastName || null,
        fullName,
        dob: i.dob ? new Date(`${i.dob}T00:00:00.000Z`) : null,
        ageYears: i.ageYears ?? null,
        gender: i.gender,
        bloodGroup: i.bloodGroup,
        phone: i.phone || null,
        altPhone: i.altPhone || null,
        email: i.email || null,
        addressLine1: i.addressLine1 || null,
        addressLine2: i.addressLine2 || null,
        city: i.city || null,
        state: i.state || null,
        pincode: i.pincode || null,
        aadhaarLast4: i.aadhaarLast4 || null,
        idProofType: i.idProofType || null,
        idProofNoMasked: i.idProofNoMasked || null,
        maritalStatus: i.maritalStatus || null,
        occupation: i.occupation || null,
        patientCategory: i.isUnknownEmergency ? "emergency" : i.patientCategory,
        employeeHealthId: i.employeeHealthId || null,
        employeeNumber: i.employeeNumber || null,
        sponsorName: i.sponsorName || null,
        relationshipToEmployee: i.relationshipToEmployee || null,
        emergencyContactName: i.emergencyContactName || null,
        emergencyContactPhone: i.emergencyContactPhone || null,
        emergencyContactRelation: i.emergencyContactRelation || null,
        isUnknownEmergency: i.isUnknownEmergency,
        createdBy: ctx.userId,
      },
    });

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: hospital.id,
      patientId: patient.id,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "register",
      resource: "patient_chart",
      resourceId: patient.id,
      reason: i.isUnknownEmergency ? "Emergency quick registration" : "New patient registration",
      ip: ctx.ip ?? null,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: i.isUnknownEmergency ? "Emergency patient registered" : "Patient registered",
      entity: "patient",
      entityId: patient.id,
      detail: `${patient.uhid} · ${patient.fullName} @ ${hospital.code}`,
      ip: ctx.ip ?? null,
    });

    return patient;
  });
}

export async function searchPatients(
  ctx: HmsCtx,
  opts: { q?: string; qrToken?: string; category?: string; includeMerged?: boolean; limit?: number } = {},
) {
  authorizeHms(ctx, "hms.patient.view");
  const org = await getOrgForTenant(db, ctx.tenantId);
  if (!org) return [];
  const q = opts.q?.trim();
  const normPhone = q ? normalizePhone(q) : "";

  return db.patient.findMany({
    where: {
      tenantId: ctx.tenantId,
      organizationId: org.id,
      ...(opts.includeMerged ? {} : { status: { not: "merged" } }),
      ...(opts.category && opts.category !== "all" ? { patientCategory: opts.category } : {}),
      ...(opts.qrToken ? { qrToken: opts.qrToken.trim() } : {}),
      ...(q
        ? {
            OR: [
              { uhid: { contains: q, mode: "insensitive" } },
              { fullName: { contains: q, mode: "insensitive" } },
              { abhaNumber: { contains: q, mode: "insensitive" } },
              { employeeHealthId: { contains: q, mode: "insensitive" } },
              { employeeNumber: { contains: q, mode: "insensitive" } },
              ...(normPhone ? [{ phone: { contains: normPhone } }] : []),
            ],
          }
        : {}),
    },
    include: {
      registeredHospital: { select: { id: true, code: true, name: true } },
    },
    orderBy: [{ updatedAt: "desc" }],
    take: Math.min(Math.max(opts.limit ?? 50, 1), 200),
  });
}

export async function getPatientChart(ctx: HmsCtx, patientId: string, hospitalId?: string) {
  const patient = await db.patient.findFirst({
    where: { id: patientId, tenantId: ctx.tenantId },
    include: {
      registeredHospital: { select: { id: true, code: true, name: true } },
      mergedInto: { select: { id: true, uhid: true, fullName: true } },
      allergies: { where: { active: true }, orderBy: { recordedAt: "desc" } },
      medicalHistories: { orderBy: [{ recordedAt: "desc" }, { version: "desc" }] },
      consents: { orderBy: { grantedAt: "desc" } },
      familyAccesses: { where: { active: true }, orderBy: { createdAt: "desc" } },
      documents: { where: { deletedAt: null }, orderBy: { uploadedAt: "desc" } },
    },
  });
  if (!patient) throw new UserError("Patient not found.");

  const scopeHospitalId = hospitalId || patient.registeredHospitalId;
  const scope = await authorizeHospitalScope(db, ctx, {
    perm: "hms.patient.view",
    hospitalId: scopeHospitalId,
    patientId: patient.id,
  });

  await logPatientAccess(db, {
    tenantId: ctx.tenantId,
    hospitalId: scopeHospitalId,
    patientId: patient.id,
    userId: ctx.userId,
    userName: ctx.userName,
    accessType: scope.via === "break_glass" ? "break_glass" : "view",
    resource: "patient_chart",
    resourceId: patient.id,
    breakGlassId: scope.breakGlassId ?? null,
    ip: ctx.ip ?? null,
  });

  return { patient, accessVia: scope.via, breakGlassId: scope.breakGlassId ?? null };
}

export async function updatePatientDemographics(ctx: HmsCtx, patientId: string, hospitalId: string, raw: unknown) {
  const i = updatePatientSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.patient.edit", hospitalId, patientId, write: true });

  return db.$transaction(async (tx) => {
    const existing = await tx.patient.findFirst({ where: { id: patientId, tenantId: ctx.tenantId } });
    if (!existing) throw new UserError("Patient not found.");
    if (existing.status === "merged") throw new UserError("Merged patient records cannot be edited directly.");

    const nextFirst = i.firstName ?? existing.firstName;
    const nextMid = i.middleName !== undefined ? i.middleName || null : existing.middleName;
    const nextLast = i.lastName !== undefined ? i.lastName || null : existing.lastName;
    const nextFull = fullNameOf(nextFirst, nextMid, nextLast);

    const updated = await tx.patient.updateMany({
      where: { id: patientId, tenantId: ctx.tenantId, version: i.version },
      data: {
        firstName: nextFirst,
        middleName: nextMid,
        lastName: nextLast,
        fullName: nextFull,
        ...(i.dob !== undefined ? { dob: i.dob ? new Date(`${i.dob}T00:00:00.000Z`) : null } : {}),
        ...(i.ageYears !== undefined ? { ageYears: i.ageYears } : {}),
        ...(i.gender !== undefined ? { gender: i.gender } : {}),
        ...(i.bloodGroup !== undefined ? { bloodGroup: i.bloodGroup } : {}),
        ...(i.phone !== undefined ? { phone: i.phone || null } : {}),
        ...(i.altPhone !== undefined ? { altPhone: i.altPhone || null } : {}),
        ...(i.email !== undefined ? { email: i.email || null } : {}),
        ...(i.addressLine1 !== undefined ? { addressLine1: i.addressLine1 || null } : {}),
        ...(i.addressLine2 !== undefined ? { addressLine2: i.addressLine2 || null } : {}),
        ...(i.city !== undefined ? { city: i.city || null } : {}),
        ...(i.state !== undefined ? { state: i.state || null } : {}),
        ...(i.pincode !== undefined ? { pincode: i.pincode || null } : {}),
        ...(i.abhaNumber !== undefined ? { abhaNumber: i.abhaNumber || null } : {}),
        ...(i.abhaAddress !== undefined ? { abhaAddress: i.abhaAddress || null } : {}),
        ...(i.patientCategory !== undefined ? { patientCategory: i.patientCategory } : {}),
        ...(i.employeeHealthId !== undefined ? { employeeHealthId: i.employeeHealthId || null } : {}),
        ...(i.employeeNumber !== undefined ? { employeeNumber: i.employeeNumber || null } : {}),
        ...(i.sponsorName !== undefined ? { sponsorName: i.sponsorName || null } : {}),
        ...(i.relationshipToEmployee !== undefined ? { relationshipToEmployee: i.relationshipToEmployee || null } : {}),
        ...(i.emergencyContactName !== undefined ? { emergencyContactName: i.emergencyContactName || null } : {}),
        ...(i.emergencyContactPhone !== undefined ? { emergencyContactPhone: i.emergencyContactPhone || null } : {}),
        ...(i.emergencyContactRelation !== undefined ? { emergencyContactRelation: i.emergencyContactRelation || null } : {}),
        ...(i.isUnknownEmergency !== undefined ? { isUnknownEmergency: i.isUnknownEmergency } : {}),
        ...(i.status !== undefined ? { status: i.status } : {}),
        version: { increment: 1 },
      },
    });
    if (!updated.count) throw new UserError("Patient record was modified concurrently. Refresh and retry.");

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId,
      patientId,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "edit",
      resource: "patient_chart",
      resourceId: patientId,
      ip: ctx.ip ?? null,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Patient demographics updated",
      entity: "patient",
      entityId: patientId,
      detail: `${existing.uhid} · ${nextFull}`,
      before: { fullName: existing.fullName, phone: existing.phone, status: existing.status },
      after: { fullName: nextFull, phone: i.phone ?? existing.phone, status: i.status ?? existing.status },
      ip: ctx.ip ?? null,
    });

    return tx.patient.findUniqueOrThrow({ where: { id: patientId } });
  });
}

export async function addPatientAllergy(ctx: HmsCtx, raw: unknown) {
  const i = addAllergySchema.parse(raw);
  const scope = await authorizeHospitalScope(db, ctx, {
    perm: "hms.ehr.write",
    hospitalId: i.hospitalId,
    patientId: i.patientId,
    write: true,
  });

  return db.$transaction(async (tx) => {
    const p = await tx.patient.findFirst({ where: { id: i.patientId, tenantId: ctx.tenantId, status: { not: "merged" } } });
    if (!p) throw new UserError("Active patient not found.");

    const row = await tx.patientAllergy.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: p.organizationId,
        patientId: p.id,
        hospitalId: i.hospitalId,
        allergenType: i.allergenType,
        allergenName: i.allergenName,
        reaction: i.reaction || null,
        severity: i.severity,
        verificationStatus: i.verificationStatus,
        notes: i.notes || null,
        recordedBy: ctx.userId,
        recordedByName: ctx.userName,
      },
    });

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: p.id,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "edit",
      resource: "allergy",
      resourceId: row.id,
      breakGlassId: scope.breakGlassId ?? null,
      ip: ctx.ip ?? null,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Patient allergy recorded",
      entity: "patient_allergy",
      entityId: row.id,
      detail: `${p.uhid} · ${i.allergenName} (${i.severity})`,
      ip: ctx.ip ?? null,
    });

    return row;
  });
}

export async function deactivatePatientAllergy(ctx: HmsCtx, allergyId: string, hospitalId: string, reason: string) {
  return db.$transaction(async (tx) => {
    const row = await tx.patientAllergy.findFirst({ where: { id: allergyId, tenantId: ctx.tenantId } });
    if (!row) throw new UserError("Allergy record not found.");
    await authorizeHospitalScope(tx, ctx, {
      perm: "hms.ehr.write",
      hospitalId,
      patientId: row.patientId,
      write: true,
    });
    const updated = await tx.patientAllergy.update({
      where: { id: row.id },
      data: { active: false, notes: [row.notes, `Deactivated: ${reason}`].filter(Boolean).join(" | ") },
    });
    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Patient allergy deactivated",
      entity: "patient_allergy",
      entityId: row.id,
      detail: `${row.allergenName} · ${reason}`,
      ip: ctx.ip ?? null,
    });
    return updated;
  });
}

export async function addPatientMedicalHistory(ctx: HmsCtx, raw: unknown) {
  const i = addMedicalHistorySchema.parse(raw);
  const scope = await authorizeHospitalScope(db, ctx, {
    perm: "hms.ehr.write",
    hospitalId: i.hospitalId,
    patientId: i.patientId,
    write: true,
  });

  return db.$transaction(async (tx) => {
    const p = await tx.patient.findFirst({ where: { id: i.patientId, tenantId: ctx.tenantId, status: { not: "merged" } } });
    if (!p) throw new UserError("Active patient not found.");

    const row = await tx.patientMedicalHistory.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: p.organizationId,
        patientId: p.id,
        hospitalId: i.hospitalId,
        entryType: i.entryType,
        title: i.title,
        icdCode: i.icdCode || null,
        onsetDate: i.onsetDate ? new Date(`${i.onsetDate}T00:00:00.000Z`) : null,
        status: i.status,
        notes: i.notes || null,
        version: 1,
        recordedBy: ctx.userId,
        recordedByName: ctx.userName,
      },
    });

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: p.id,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "edit",
      resource: "history",
      resourceId: row.id,
      breakGlassId: scope.breakGlassId ?? null,
      ip: ctx.ip ?? null,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Medical history recorded",
      entity: "patient_medical_history",
      entityId: row.id,
      detail: `${p.uhid} · ${i.entryType}: ${i.title}`,
      ip: ctx.ip ?? null,
    });

    return row;
  });
}

export async function signMedicalHistory(ctx: HmsCtx, historyId: string, hospitalId: string) {
  authorizeHms(ctx, "hms.ehr.sign", { write: true });
  return db.$transaction(async (tx) => {
    const row = await tx.patientMedicalHistory.findFirst({ where: { id: historyId, tenantId: ctx.tenantId } });
    if (!row) throw new UserError("Medical history entry not found.");
    await authorizeHospitalScope(tx, ctx, {
      perm: "hms.ehr.sign",
      hospitalId,
      patientId: row.patientId,
      write: true,
    });
    if (row.isSigned) throw new UserError("This clinical entry is already signed.");

    const signed = await tx.patientMedicalHistory.update({
      where: { id: row.id },
      data: { isSigned: true, signedBy: ctx.userId, signedByName: ctx.userName, signedAt: new Date() },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Medical history signed",
      entity: "patient_medical_history",
      entityId: row.id,
      detail: `${row.title} (v${row.version})`,
      ip: ctx.ip ?? null,
    });
    return signed;
  });
}

/**
 * Signed clinical history records cannot be edited in place; an authorized clinician must
 * create a new version linked via `supersedesId` with an explicit amendment reason.
 */
export async function amendMedicalHistory(ctx: HmsCtx, raw: unknown) {
  const i = amendMedicalHistorySchema.parse(raw);
  authorizeHms(ctx, "hms.ehr.sign", { write: true });

  return db.$transaction(async (tx) => {
    const prev = await tx.patientMedicalHistory.findFirst({ where: { id: i.historyId, tenantId: ctx.tenantId } });
    if (!prev) throw new UserError("Medical history entry not found.");
    await authorizeHospitalScope(tx, ctx, {
      perm: "hms.ehr.sign",
      hospitalId: i.hospitalId,
      patientId: prev.patientId,
      write: true,
    });

    const amended = await tx.patientMedicalHistory.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: prev.organizationId,
        patientId: prev.patientId,
        hospitalId: i.hospitalId,
        entryType: prev.entryType,
        title: i.title,
        icdCode: i.icdCode || null,
        onsetDate: prev.onsetDate,
        status: i.status,
        notes: `${i.notes || ""}${i.notes ? "\n" : ""}[Amendment reason: ${i.amendmentReason}]`,
        version: prev.version + 1,
        supersedesId: prev.id,
        recordedBy: ctx.userId,
        recordedByName: ctx.userName,
      },
    });

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: prev.patientId,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "edit",
      resource: "history",
      resourceId: amended.id,
      reason: `Amended v${prev.version} -> v${amended.version}: ${i.amendmentReason}`,
      ip: ctx.ip ?? null,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Medical history amended",
      entity: "patient_medical_history",
      entityId: amended.id,
      detail: `Supersedes ${prev.id} (v${prev.version} → v${amended.version}): ${i.amendmentReason}`,
      ip: ctx.ip ?? null,
    });

    return amended;
  });
}

export async function grantPatientConsent(ctx: HmsCtx, raw: unknown) {
  const i = grantConsentSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, {
    perm: "hms.consent.manage",
    hospitalId: i.hospitalId,
    patientId: i.patientId,
    write: true,
  });

  return db.$transaction(async (tx) => {
    const p = await tx.patient.findFirst({ where: { id: i.patientId, tenantId: ctx.tenantId } });
    if (!p) throw new UserError("Patient not found.");
    const c = await tx.patientConsent.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: p.organizationId,
        patientId: p.id,
        hospitalId: i.hospitalId,
        consentType: i.consentType,
        status: "granted",
        grantedByName: i.grantedByName,
        relationship: i.relationship,
        purpose: i.purpose,
        scope: i.scope,
        expiresAt: i.expiresAt ? new Date(`${i.expiresAt}T23:59:59.000Z`) : null,
        recordedBy: ctx.userId,
      },
    });

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: p.id,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "edit",
      resource: "consent",
      resourceId: c.id,
      ip: ctx.ip ?? null,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Patient consent granted",
      entity: "patient_consent",
      entityId: c.id,
      detail: `${p.uhid} · ${i.consentType} (${i.grantedByName})`,
      ip: ctx.ip ?? null,
    });
    return c;
  });
}

export async function revokePatientConsent(ctx: HmsCtx, raw: unknown) {
  const i = revokeConsentSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const c = await tx.patientConsent.findFirst({ where: { id: i.consentId, tenantId: ctx.tenantId } });
    if (!c) throw new UserError("Consent record not found.");
    await authorizeHospitalScope(tx, ctx, {
      perm: "hms.consent.manage",
      hospitalId: i.hospitalId,
      patientId: c.patientId,
      write: true,
    });
    if (c.status === "revoked") throw new UserError("Consent is already revoked.");

    const updated = await tx.patientConsent.update({
      where: { id: c.id },
      data: { status: "revoked", revokedAt: new Date(), revokedReason: i.revokedReason },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Patient consent revoked",
      entity: "patient_consent",
      entityId: c.id,
      detail: `${c.consentType} · ${i.revokedReason}`,
      ip: ctx.ip ?? null,
    });
    return updated;
  });
}

export async function grantFamilyAccess(ctx: HmsCtx, raw: unknown) {
  const i = grantFamilyAccessSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, {
    perm: "hms.consent.manage",
    hospitalId: i.hospitalId,
    patientId: i.patientId,
    write: true,
  });

  return db.$transaction(async (tx) => {
    const p = await tx.patient.findFirst({ where: { id: i.patientId, tenantId: ctx.tenantId } });
    if (!p) throw new UserError("Patient not found.");
    if (i.guardianPatientId === i.patientId) throw new UserError("A patient cannot be their own guardian.");
    if (i.guardianPatientId) {
      const gp = await tx.patient.findFirst({ where: { id: i.guardianPatientId, tenantId: ctx.tenantId } });
      if (!gp) throw new UserError("Guardian patient record not found.");
    }

    const fa = await tx.patientFamilyAccess.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: p.organizationId,
        patientId: p.id,
        guardianPatientId: i.guardianPatientId ?? null,
        guardianName: i.guardianName,
        guardianPhone: i.guardianPhone,
        relationship: i.relationship,
        accessLevel: i.accessLevel,
        consentId: i.consentId ?? null,
        createdBy: ctx.userId,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Patient family access granted",
      entity: "patient_family_access",
      entityId: fa.id,
      detail: `${p.uhid} → ${i.guardianName} (${i.relationship}, ${i.accessLevel})`,
      ip: ctx.ip ?? null,
    });
    return fa;
  });
}

export async function revokeFamilyAccess(ctx: HmsCtx, familyAccessId: string, hospitalId: string) {
  return db.$transaction(async (tx) => {
    const fa = await tx.patientFamilyAccess.findFirst({ where: { id: familyAccessId, tenantId: ctx.tenantId } });
    if (!fa) throw new UserError("Family access record not found.");
    await authorizeHospitalScope(tx, ctx, {
      perm: "hms.consent.manage",
      hospitalId,
      patientId: fa.patientId,
      write: true,
    });
    const updated = await tx.patientFamilyAccess.update({
      where: { id: fa.id },
      data: { active: false, revokedAt: new Date() },
    });
    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Patient family access revoked",
      entity: "patient_family_access",
      entityId: fa.id,
      detail: `${fa.guardianName} (${fa.relationship})`,
      ip: ctx.ip ?? null,
    });
    return updated;
  });
}

export async function attachPatientDocumentRecord(
  ctx: HmsCtx,
  input: {
    patientId: string;
    hospitalId: string;
    category: "photo" | "id_proof" | "consent_form" | "external_record" | "referral_letter" | "medical_report";
    title: string;
    fileKey: string;
    mimeType: string;
    sizeBytes: number;
  },
) {
  await authorizeHospitalScope(db, ctx, {
    perm: "hms.patient.edit",
    hospitalId: input.hospitalId,
    patientId: input.patientId,
    write: true,
  });

  return db.$transaction(async (tx) => {
    const p = await tx.patient.findFirst({ where: { id: input.patientId, tenantId: ctx.tenantId } });
    if (!p) throw new UserError("Patient not found.");
    const doc = await tx.patientDocument.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: p.organizationId,
        patientId: p.id,
        hospitalId: input.hospitalId,
        category: input.category,
        title: input.title,
        fileKey: input.fileKey,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        uploadedBy: ctx.userId,
      },
    });
    if (input.category === "photo") {
      await tx.patient.update({ where: { id: p.id }, data: { photoFileKey: input.fileKey } });
    }
    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: input.hospitalId,
      patientId: p.id,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "edit",
      resource: "document",
      resourceId: doc.id,
      ip: ctx.ip ?? null,
    });
    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Patient document attached",
      entity: "patient_document",
      entityId: doc.id,
      detail: `${p.uhid} · ${input.category}: ${input.title}`,
      ip: ctx.ip ?? null,
    });
    return doc;
  });
}

export async function requestPatientMerge(ctx: HmsCtx, raw: unknown) {
  const i = requestMergeSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.patient.edit", hospitalId: i.hospitalId, write: true });
  if (i.sourcePatientId === i.targetPatientId) throw new UserError("Source and target patient cannot be the same.");

  return db.$transaction(async (tx) => {
    const [src, tgt] = await Promise.all([
      tx.patient.findFirst({ where: { id: i.sourcePatientId, tenantId: ctx.tenantId } }),
      tx.patient.findFirst({ where: { id: i.targetPatientId, tenantId: ctx.tenantId } }),
    ]);
    if (!src || !tgt) throw new UserError("Source or target patient not found.");
    if (src.organizationId !== tgt.organizationId) throw new UserError("Cannot merge patients across different organizations.");
    if (src.status === "merged" || tgt.status === "merged") throw new UserError("One of these records is already merged.");

    const dup = scoreDuplicateCandidates(
      {
        fullName: src.fullName,
        phone: src.phone,
        dob: src.dob ? src.dob.toISOString().slice(0, 10) : null,
        gender: src.gender,
        abhaNumber: src.abhaNumber,
        employeeHealthId: src.employeeHealthId,
        aadhaarLast4: src.aadhaarLast4,
      },
      [tgt],
    )[0];

    const req = await tx.patientMergeRequest.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: src.organizationId,
        sourcePatientId: src.id,
        targetPatientId: tgt.id,
        matchScore: dup?.score ?? 0,
        matchReasons: dup?.reasons ?? ["Manual merge request"],
        requestedBy: ctx.userId,
        requestNote: i.requestNote,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Patient merge requested",
      entity: "patient_merge_request",
      entityId: req.id,
      detail: `${src.uhid} → ${tgt.uhid}`,
      ip: ctx.ip ?? null,
    });
    return req;
  });
}

export async function listPatientMergeRequests(ctx: HmsCtx, status?: string) {
  authorizeHms(ctx, "hms.patient.view");
  return db.patientMergeRequest.findMany({
    where: { tenantId: ctx.tenantId, ...(status ? { status } : {}) },
    include: {
      sourcePatient: { select: { id: true, uhid: true, fullName: true, phone: true, dob: true, status: true } },
      targetPatient: { select: { id: true, uhid: true, fullName: true, phone: true, dob: true, status: true } },
    },
    orderBy: { requestedAt: "desc" },
    take: 100,
  });
}

/**
 * Approval-gated merge: reassigns clinical sub-records from source UHID to target UHID
 * and marks source `merged` without deleting clinical or access history.
 */
export async function reviewPatientMerge(ctx: HmsCtx, raw: unknown) {
  const i = reviewMergeSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.patient.merge", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const req = await tx.patientMergeRequest.findFirst({
      where: { id: i.mergeRequestId, tenantId: ctx.tenantId },
      include: { sourcePatient: true, targetPatient: true },
    });
    if (!req) throw new UserError("Merge request not found.");
    if (req.status !== "pending") throw new UserError("This merge request has already been reviewed.");

    const now = new Date();
    if (i.decision === "reject") {
      const rejected = await tx.patientMergeRequest.update({
        where: { id: req.id },
        data: { status: "rejected", reviewedBy: ctx.userId, reviewedAt: now, reviewNote: i.reviewNote },
      });
      await writeAudit(tx, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        userName: ctx.userName,
        action: "Patient merge rejected",
        entity: "patient_merge_request",
        entityId: req.id,
        detail: `${req.sourcePatient.uhid} → ${req.targetPatient.uhid} · ${i.reviewNote}`,
        ip: ctx.ip ?? null,
      });
      return rejected;
    }

    if (req.sourcePatient.status === "merged" || req.targetPatient.status === "merged") {
      throw new UserError("Source or target patient is already merged.");
    }

    await Promise.all([
      tx.patientAllergy.updateMany({ where: { tenantId: ctx.tenantId, patientId: req.sourcePatientId }, data: { patientId: req.targetPatientId } }),
      tx.patientMedicalHistory.updateMany({ where: { tenantId: ctx.tenantId, patientId: req.sourcePatientId }, data: { patientId: req.targetPatientId } }),
      tx.patientConsent.updateMany({ where: { tenantId: ctx.tenantId, patientId: req.sourcePatientId }, data: { patientId: req.targetPatientId } }),
      tx.patientDocument.updateMany({ where: { tenantId: ctx.tenantId, patientId: req.sourcePatientId }, data: { patientId: req.targetPatientId } }),
      tx.patientFamilyAccess.updateMany({ where: { tenantId: ctx.tenantId, patientId: req.sourcePatientId }, data: { patientId: req.targetPatientId } }),
      tx.breakGlassAccess.updateMany({ where: { tenantId: ctx.tenantId, patientId: req.sourcePatientId }, data: { patientId: req.targetPatientId } }),
    ]);

    await tx.patient.update({
      where: { id: req.sourcePatientId },
      data: { status: "merged", mergedIntoPatientId: req.targetPatientId, version: { increment: 1 } },
    });

    const approved = await tx.patientMergeRequest.update({
      where: { id: req.id },
      data: { status: "approved", reviewedBy: ctx.userId, reviewedAt: now, reviewNote: i.reviewNote },
    });

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: req.targetPatientId,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "merge",
      resource: "patient_chart",
      resourceId: req.sourcePatientId,
      reason: `Merged ${req.sourcePatient.uhid} into ${req.targetPatient.uhid}: ${i.reviewNote}`,
      ip: ctx.ip ?? null,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Patient merge approved",
      entity: "patient_merge_request",
      entityId: req.id,
      detail: `${req.sourcePatient.uhid} merged into ${req.targetPatient.uhid}`,
      ip: ctx.ip ?? null,
    });

    return approved;
  });
}

export async function listPatientAccessHistory(ctx: HmsCtx, patientId: string) {
  authorizeHms(ctx, "hms.audit.view");
  return db.patientRecordAccessLog.findMany({
    where: { tenantId: ctx.tenantId, patientId },
    include: { hospital: { select: { id: true, code: true, name: true } } },
    orderBy: { at: "desc" },
    take: 250,
  });
}
