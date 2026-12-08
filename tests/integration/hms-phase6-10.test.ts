import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { toHmsCtx, type HmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg, createDepartment } from "@/domain/hms/org/service";
import { registerPatient } from "@/domain/hms/patient/service";
import { createClinicalDoctor } from "@/domain/hms/doctor/service";
import {
  admitIpdPatient,
  createWardWithBeds,
  dischargeIpdPatient,
  recordNursingEntry,
  registerEmergencyVisit,
  listEmergencyBoard,
} from "@/domain/hms/ipd/service";
import {
  collectBloodUnit,
  crossmatchAndIssueBlood,
  screenBloodUnit,
} from "@/domain/hms/clinical-ops/service";
import {
  createBeneficiaryCategoryRule,
  createHospitalInvoice,
  recordHospitalPayment,
  registerEmployeeBeneficiary,
} from "@/domain/hms/billing/service";
import { recordBirthOrDeath } from "@/domain/hms/operations/service";
import { getCommandCentreMetrics } from "@/domain/hms/command/service";
import { runHmsAiAssist } from "@/domain/hms/ai/service";
import { pushSyncBatch, registerSyncNode } from "@/domain/hms/sync/service";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

describe("Medoro HMS Phases 6–10 & 12 PostgreSQL integration", () => {
  let ownerHms: HmsCtx;
  let hospitalId: string;
  let departmentId: string;
  let doctorId: string;
  let patientId: string;

  beforeAll(async () => {
    await resetDb();
    await makePharmacy();
    ownerHms = toHmsCtx(await ctxFor("Owner", "Main"));

    const { hospital } = await bootstrapHospitalOrg(ownerHms, {
      orgCode: "ENT",
      orgName: "Enterprise Multi-Specialty Hospital",
      firstHospital: { code: "HOSP1", name: "Main Tower", bedCapacity: 500 },
    });
    hospitalId = hospital.id;

    const dept = await createDepartment(ownerHms, {
      hospitalId,
      code: "EMER",
      name: "Emergency & Critical Care",
      category: "emergency",
    });
    departmentId = dept.id;

    const doc = await createClinicalDoctor(ownerHms, {
      primaryHospitalId: hospitalId,
      departmentId,
      fullName: "Rohan Deshmukh",
      qualification: "MD Emergency Medicine",
      registrationNo: "NMC-ER-99001",
      specialization: "Critical Care",
    });
    doctorId = doc.id;

    const pat = await registerPatient(ownerHms, {
      hospitalId,
      firstName: "Asha",
      lastName: "Kumari",
      dob: "1982-05-12",
      gender: "female",
      bloodGroup: "A+",
      phone: "9876500112",
    });
    patientId = pat.id;
  });

  it("executes ER -> IPD bed lock -> critical Nursing vitals -> Blood issue -> Beneficiary invoice -> Command Centre & Sync", async () => {
    const ward = await createWardWithBeds(ownerHms, {
      hospitalId,
      code: "ICU-A",
      name: "Medical ICU",
      wardType: "icu",
      dailyRateRupees: 4500,
      bedCount: 2,
      bedType: "icu_ventilator",
    });
    const bed1 = ward.beds[0]!;

    const er = await registerEmergencyVisit(ownerHms, {
      hospitalId,
      patientId,
      doctorId,
      triageLevel: "red_resuscitation",
      arrivalMode: "ambulance",
      chiefComplaint: "Acute respiratory distress",
      mlcFlag: true,
      mlcCaseNo: "MLC-2026-441",
    });
    expect(er.erNo).toMatch(/^ER-/);

    // Emergency board: the green case was triaged later but the red case must be listed first.
    const green = await registerEmergencyVisit(ownerHms, { hospitalId, patientId, triageLevel: "green_less_urgent", arrivalMode: "walk_in", chiefComplaint: "Sprained ankle" });
    const board = await listEmergencyBoard(ownerHms, hospitalId);
    expect(board.map((b) => b.id)).toEqual([er.id, green.id]);
    expect(board[0]!.waitingMinutes).toBeGreaterThanOrEqual(0);

    const admission = await admitIpdPatient(ownerHms, {
      hospitalId,
      departmentId,
      patientId,
      attendingDoctorId: doctorId,
      emergencyVisitId: er.id,
      bedId: bed1.id,
      admissionType: "emergency",
    });
    expect(admission.status).toBe("icu");

    const vitals = await recordNursingEntry(ownerHms, {
      hospitalId,
      admissionId: admission.id,
      recordType: "vitals",
      vitalsBpSystolic: 86,
      vitalsSpo2: 88,
      intakeMl: 500,
      outputMl: 300,
    });
    expect(vitals.criticalAlert).toBe(true);
    await expect(db.nursingRecord.delete({ where: { id: vitals.id } })).rejects.toThrow(/append-only/i);

    const unit = await collectBloodUnit(ownerHms, { hospitalId, bloodGroup: "O-", component: "prbc", volumeMl: 350 });
    await screenBloodUnit(ownerHms, { hospitalId, unitId: unit.id });
    const issue = await crossmatchAndIssueBlood(ownerHms, { hospitalId, unitId: unit.id, patientId, admissionId: admission.id });
    expect(issue.compatibility).toBe("compatible");

    const rule = await createBeneficiaryCategoryRule(ownerHms, {
      code: "IND-STD",
      name: "Configurable Industrial Staff Rule",
      employmentTypes: ["active_employee", "retired"],
      annualLimitRupees: 200000,
      coPayPct: 10,
    });
    const ben = await registerEmployeeBeneficiary(ownerHms, {
      categoryRuleId: rule.id,
      patientId,
      employeeHealthId: "EMP-H-7788",
      employeeNumber: "E7788",
      fullName: "Asha Kumari",
      employmentStatus: "active_employee",
    });

    const inv = await createHospitalInvoice(ownerHms, {
      hospitalId,
      patientId,
      admissionId: admission.id,
      beneficiaryId: ben.id,
      billingType: "ipd",
      lines: [{ description: "ICU Bed + Critical Care", category: "ipd_bed", qty: 2, unitRateRupees: 4500 }],
    });
    expect(Number(inv.corporateSharePaise)).toBe(810000);
    expect(Number(inv.patientSharePaise)).toBe(90000);

    await recordHospitalPayment(ownerHms, {
      hospitalId,
      invoiceId: inv.id,
      kind: "payment",
      mode: "upi",
      amountRupees: 900,
    });

    const br = await recordBirthOrDeath(ownerHms, {
      hospitalId,
      recordType: "birth",
      fullName: "Baby of Asha Kumari",
      gender: "female",
      eventAt: new Date().toISOString(),
      weightGrams: 3050,
    });
    expect(br.recordNo).toMatch(/^BR-/);

    const metrics = await getCommandCentreMetrics(ownerHms, { hospitalId });
    expect(metrics.kpis.ipdActiveCount).toBe(1);
    expect(metrics.kpis.icuOccupiedBeds).toBe(1);

    const aiDraft = await runHmsAiAssist(ownerHms, {
      hospitalId,
      patientId,
      capability: "clinical_summary",
    });
    expect(aiDraft.isDraft).toBe(true);
    expect(aiDraft.clinicalDisclaimer).toContain("AI ASSISTANCE DRAFT ONLY");

    await registerSyncNode(ownerHms, {
      hospitalId,
      nodeCode: "ONPREM-MAIN-01",
      nodeType: "on_premise_server",
      deviceFingerprint: "fp-onprem-main-01",
      softwareVersion: "2.0.0",
    });
    const batch = await pushSyncBatch(ownerHms, {
      nodeCode: "ONPREM-MAIN-01",
      fromCursorSeq: 0,
      toCursorSeq: 5,
      records: [{ entity: "NursingRecord", recordId: vitals.id, op: "update", payload: {} }],
    });
    expect(batch.status).toBe("conflict_flagged");

    const disc = await dischargeIpdPatient(ownerHms, {
      hospitalId,
      admissionId: admission.id,
      dischargeSummary: "Recovered well from respiratory episode.",
      dischargeCondition: "improved",
    });
    expect(disc.status).toBe("discharged");
  });
});
