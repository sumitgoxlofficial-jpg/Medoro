import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { DEFAULT_GRANTS } from "@/domain/identity/permissions";
import { toHmsCtx, type HmsCtx } from "@/domain/hms/context";
import {
  bootstrapHospitalOrg,
  createBuilding,
  createDepartment,
  createHospital,
  grantUserHospitalAccess,
  requestBreakGlassAccess,
  reviewBreakGlassAccess,
} from "@/domain/hms/org/service";
import {
  addPatientAllergy,
  addPatientMedicalHistory,
  amendMedicalHistory,
  getPatientChart,
  grantFamilyAccess,
  grantPatientConsent,
  registerPatient,
  requestPatientMerge,
  reviewPatientMerge,
  searchPatients,
  signMedicalHistory,
} from "@/domain/hms/patient/service";
import { createClinicalDoctor, listClinicalDoctors, upsertDoctorSchedule } from "@/domain/hms/doctor/service";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

describe("Medoro HMS Phase 1 & 2 PostgreSQL integration", () => {
  let ownerHms: HmsCtx;
  let hospitalId: string;
  let secondHospitalId: string;
  let cardioDeptId: string;

  beforeAll(async () => {
    await resetDb();
    await makePharmacy();
    ownerHms = toHmsCtx(await ctxFor("Owner"));
  });

  it("bootstraps multi-hospital org, creates second hospital, building & department", async () => {
    const { org, hospital } = await bootstrapHospitalOrg(ownerHms, {
      orgCode: "REF",
      orgName: "Reference Medical Group",
      orgType: "industrial",
      firstHospital: { code: "MAIN", name: "Main General Hospital", city: "Bokaro", state: "Jharkhand", bedCapacity: 1000 },
    });
    expect(org.code).toBe("REF");
    expect(hospital.bedCapacity).toBe(1000);
    hospitalId = hospital.id;

    const h2 = await createHospital(ownerHms, { code: "NORTH", name: "North Wing Annex", bedCapacity: 250 });
    secondHospitalId = h2.id;

    const bldg = await createBuilding(ownerHms, { hospitalId, code: "SURG", name: "Surgical Block", floors: 5 });
    expect(bldg.floors).toBe(5);

    const dept = await createDepartment(ownerHms, {
      hospitalId,
      buildingId: bldg.id,
      code: "CARDIO",
      name: "Cardiology",
      category: "clinical",
      floor: "3F",
    });
    cardioDeptId = dept.id;
  });

  it("registers patients with UHID, prevents duplicate, and supports approval-gated merge", async () => {
    const p1 = await registerPatient(ownerHms, {
      hospitalId,
      firstName: "Aarav",
      lastName: "Kumar",
      dob: "1988-04-12",
      gender: "male",
      bloodGroup: "O+",
      phone: "9876500001",
      patientCategory: "employee",
      employeeHealthId: "EMP-1001",
    });
    expect(p1.uhid).toMatch(/^REF-\d{4}-000001$/);
    expect(p1.qrToken).toContain("medoro:uhid:");

    // Duplicate phone + name + DOB must be rejected unless explicitly overridden
    await expect(
      registerPatient(ownerHms, {
        hospitalId,
        firstName: "Aarav",
        lastName: "Kumar",
        dob: "1988-04-12",
        phone: "9876500001",
      }),
    ).rejects.toThrow(/duplicate/i);

    const p2 = await registerPatient(ownerHms, {
      hospitalId: secondHospitalId,
      firstName: "Aarav",
      lastName: "Kumar",
      dob: "1988-04-12",
      phone: "9876500001",
      allowPotentialDuplicate: true,
    });
    expect(p2.uhid).toMatch(/^REF-\d{4}-000002$/);

    await addPatientAllergy(ownerHms, {
      patientId: p2.id,
      hospitalId: secondHospitalId,
      allergenType: "drug",
      allergenName: "Penicillin",
      severity: "severe",
    });

    const mergeReq = await requestPatientMerge(ownerHms, {
      sourcePatientId: p2.id,
      targetPatientId: p1.id,
      hospitalId,
      requestNote: "Duplicate registration across Main and North wing",
    });
    expect(mergeReq.matchScore).toBeGreaterThanOrEqual(60);

    const approved = await reviewPatientMerge(ownerHms, {
      mergeRequestId: mergeReq.id,
      hospitalId,
      decision: "approve",
      reviewNote: "Verified identity and merged",
    });
    expect(approved.status).toBe("approved");

    const mergedChart = await getPatientChart(ownerHms, p1.id, hospitalId);
    expect(mergedChart.patient.allergies.some((a) => a.allergenName === "Penicillin")).toBe(true);

    const srcRow = await db.patient.findUniqueOrThrow({ where: { id: p2.id } });
    expect(srcRow.status).toBe("merged");
    expect(srcRow.mergedIntoPatientId).toBe(p1.id);
  });

  it("enforces signed medical history immutability, consents, family access, and immutable access logs", async () => {
    const patients = await searchPatients(ownerHms, { q: "Aarav" });
    const p = patients[0];

    const hist = await addPatientMedicalHistory(ownerHms, {
      patientId: p.id,
      hospitalId,
      entryType: "chronic_condition",
      title: "Hypertension",
      icdCode: "I10",
      notes: "Initial diagnosis",
    });
    const signed = await signMedicalHistory(ownerHms, hist.id, hospitalId);
    expect(signed.isSigned).toBe(true);

    const v2 = await amendMedicalHistory(ownerHms, {
      historyId: signed.id,
      hospitalId,
      title: "Essential Hypertension",
      icdCode: "I10",
      status: "chronic",
      notes: "Stage 2 confirmed",
      amendmentReason: "Updated staging after repeat BP log",
    });
    expect(v2.version).toBe(2);
    expect(v2.supersedesId).toBe(signed.id);

    const consent = await grantPatientConsent(ownerHms, {
      patientId: p.id,
      hospitalId,
      consentType: "general_treatment",
      grantedByName: p.fullName,
      purpose: "OPD & diagnostic care",
    });
    expect(consent.status).toBe("granted");

    const fam = await grantFamilyAccess(ownerHms, {
      patientId: p.id,
      hospitalId,
      guardianName: "Priya Kumar",
      guardianPhone: "9876500099",
      relationship: "spouse",
      accessLevel: "full_proxy",
      consentId: consent.id,
    });
    expect(fam.active).toBe(true);

    // PatientRecordAccessLog is protected by PostgreSQL append-only trigger
    const logRow = await db.patientRecordAccessLog.findFirstOrThrow({ where: { patientId: p.id } });
    await expect(
      db.patientRecordAccessLog.update({ where: { id: logRow.id }, data: { accessType: "tampered" } }),
    ).rejects.toThrow(/append-only/i);
    await expect(db.patientRecordAccessLog.delete({ where: { id: logRow.id } })).rejects.toThrow(/append-only/i);
  });

  it("enforces ABAC scope and allows audited emergency break-glass override", async () => {
    const t = await db.tenant.findFirstOrThrow();
    const role = await db.role.findFirstOrThrow({ where: { tenantId: t.id, name: "Pharmacist" } });
    const scopedUser = await db.user.create({
      data: {
        tenantId: t.id,
        name: "Dr Scoped",
        email: "dr.scoped@test.in",
        roleId: role.id,
        permGrants: ["hms.patient.view", "hms.breakglass.request"],
      },
    });
    await grantUserHospitalAccess(ownerHms, {
      userId: scopedUser.id,
      hospitalId,
      scopeType: "hospital",
      canBreakGlass: true,
    });

    const scopedCtx = toHmsCtx(
      {
        tenantId: t.id,
        tenantName: t.name,
        userId: scopedUser.id,
        userName: scopedUser.name,
        userEmail: scopedUser.email!,
        realRole: "Doctor",
        role: "Doctor",
        perms: [...DEFAULT_GRANTS.Pharmacist],
        branchId: "",
        branchName: "",
        branchCode: "",
        branches: [],
        lang: "en",
        sessionId: "s-scoped",
        counterId: null,
        counterName: null,
      },
      "127.0.0.1",
      { grants: ["hms.patient.view", "hms.breakglass.request"] },
    );

    const emergencyPatient = await registerPatient(ownerHms, {
      hospitalId: secondHospitalId,
      firstName: "Unknown Casualty",
      isUnknownEmergency: true,
    });

    // Denied at secondHospitalId without scope
    await expect(getPatientChart(scopedCtx, emergencyPatient.id, secondHospitalId)).rejects.toThrow(/not assigned/i);

    // Invoke break-glass override
    const bg = await requestBreakGlassAccess(scopedCtx, {
      hospitalId: secondHospitalId,
      patientId: emergencyPatient.id,
      emergencyContext: "Trauma Code Blue",
      reason: "Unconscious patient brought to Casualty requiring immediate allergy check",
      durationMinutes: 60,
    });

    const chart = await getPatientChart(scopedCtx, emergencyPatient.id, secondHospitalId);
    expect(chart.accessVia).toBe("break_glass");
    expect(chart.breakGlassId).toBe(bg.id);

    const reviewed = await reviewBreakGlassAccess(ownerHms, {
      breakGlassId: bg.id,
      reviewNote: "Verified casualty arrival; closed",
      revokeImmediately: true,
    });
    expect(reviewed.revokedAt).not.toBeNull();
  });

  it("creates clinical doctor profile bridged to Pharmacy Doctor master and schedules OPD", async () => {
    const doc = await createClinicalDoctor(ownerHms, {
      primaryHospitalId: hospitalId,
      departmentId: cardioDeptId,
      fullName: "Ananya Verma",
      qualification: "MBBS, MD, DM (Cardiology)",
      specialization: "Cardiology",
      registrationNo: "NMC-2020-8812",
      consultationFeeRupees: 500,
      followUpFeeRupees: 250,
    });
    expect(doc.legacyDoctorId).not.toBeNull();

    await upsertDoctorSchedule(ownerHms, {
      doctorId: doc.id,
      hospitalId,
      departmentId: cardioDeptId,
      dayOfWeek: 1,
      startTime: "09:00",
      endTime: "13:00",
      roomNo: "CARD-201",
      maxTokens: 35,
    });

    const list = await listClinicalDoctors(ownerHms, { hospitalId });
    expect(list[0].schedules).toHaveLength(1);
  });

  it("enforces strict two-tenant isolation across all HMS tables", async () => {
    const otherTenant = await db.tenant.create({ data: { code: "OTHER-HSP", name: "Other Hospital Group" } });
    const otherRole = await db.role.create({
      data: { tenantId: otherTenant.id, name: "Owner", permissions: [...DEFAULT_GRANTS.Owner], locked: true },
    });
    const otherUser = await db.user.create({
      data: { tenantId: otherTenant.id, name: "Other Owner", email: "other@hsp.in", roleId: otherRole.id },
    });
    const otherCtx = toHmsCtx({
      tenantId: otherTenant.id,
      tenantName: otherTenant.name,
      userId: otherUser.id,
      userName: otherUser.name,
      userEmail: otherUser.email!,
      realRole: "Owner",
      role: "Owner",
      perms: [...DEFAULT_GRANTS.Owner],
      branchId: "",
      branchName: "",
      branchCode: "",
      branches: [],
      lang: "en",
      sessionId: "s-other",
      counterId: null,
      counterName: null,
    });

    await bootstrapHospitalOrg(otherCtx, {
      orgCode: "OTH",
      orgName: "Other Group",
      firstHospital: { code: "O1", name: "Other Main" },
    });

    const otherPatients = await searchPatients(otherCtx, { q: "Aarav" });
    expect(otherPatients).toHaveLength(0);
    const otherDoctors = await listClinicalDoctors(otherCtx);
    expect(otherDoctors).toHaveLength(0);
  });
});
