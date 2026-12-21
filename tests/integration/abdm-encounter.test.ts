import { afterEach, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { toHmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { registerPatient } from "@/domain/hms/patient/service";
import { createClinicalDoctor } from "@/domain/hms/doctor/service";
import { admitIpdPatient, createWardWithBeds, dischargeIpdPatient } from "@/domain/hms/ipd/service";
import { labPreview } from "@/server/abdm/laboratory";
import { collectLabSample, createLabTestCatalog, enterLabResults, getLabReportVersion,
  registerDirectLabOrder, updateLabSampleStage, verifyAndReleaseLabResult } from "@/domain/hms/lis/service";
import { dischargePreview } from "@/server/abdm/discharge";
import { signAndCompleteEncounter, createPrescription, getEncounterDetail, openEncounter, saveClinicalNote, signClinicalNote } from "@/domain/hms/encounter/service";
import { encounterPreview } from "@/server/abdm/encounter";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

afterEach(() => { vi.unstubAllEnvs(); });
it("checks signed outpatient, discharge and lab sources and suppresses pending amendments", async () => {
  await resetDb();
  await makePharmacy();
  const ctx = toHmsCtx(await ctxFor("Owner"));
  const { hospital } = await bootstrapHospitalOrg(ctx, { orgCode: "TST", orgName: "Test hospital",
    firstHospital: { code: "MAIN", name: "Main", bedCapacity: 5 } });
  const hospitalId = hospital.id;
  const departmentId = (await db.hospitalDepartment.findFirstOrThrow({ where: { hospitalId } })).id;
  const doctor = await createClinicalDoctor(ctx, { primaryHospitalId: hospitalId, departmentId,
    fullName: "Test doctor", qualification: "MD", specialization: "Medicine", registrationNo: "TEST-1",
    consultationFeeRupees: 100, followUpFeeRupees: 50 });
  await db.doctorProfile.update({ where: { id: doctor.id }, data: { userId: ctx.userId } });
  const patient = await registerPatient(ctx, { hospitalId, firstName: "Test", lastName: "Patient", gender: "male", phone: "9000000010" });
  const enc = await openEncounter(ctx, { hospitalId, departmentId, doctorId: doctor.id, patientId: patient.id });
  const input = { encounterId: enc.id, hospitalId };
  const note = await saveClinicalNote(ctx, { ...input, subjective: "Test", vitalsPulse: 71 });
  const rx = await createPrescription(ctx, { ...input, signNow: true, lines: [{ medicineName: "Test medicine",
    genericName: "Synthetic", dosage: "1 tab", frequency: "Daily", durationDays: 5, quantity: 5, route: "oral" }] });
  vi.stubEnv("ABDM_ENVIRONMENT","sandbox").stubEnv("ABDM_SANDBOX_SERVICE","true")
    .stubEnv("ABDM_SANDBOX_SEED","s".repeat(36)).stubEnv("ABDM_SANDBOX_KEY","")
    .stubEnv("HMIS_DATA_FLOWS", JSON.stringify({ "abdm.exchange": { destination: "https://abhasbx.abdm.gov.in",
      purpose: "test", approvedAt: new Date().toISOString(), approvedBy: "test" } }));
  const chart = () => getEncounterDetail(ctx, enc.id);
  expect(encounterPreview(ctx, await chart())).toEqual([]);
  vi.stubEnv("ABDM_CARE_FIXTURES", ["hospital",ctx.tenantId,hospitalId,patient.id].join(":"));
  expect(encounterPreview(ctx, await chart()).map(d => d.kind)).toEqual(["Prescription"]);
  await signClinicalNote(ctx, note.id, hospitalId);
  const signed = await chart();
  const docs = encounterPreview(ctx, signed);
  expect(docs.map(d => d.kind)).toEqual(["Prescription","WellnessRecord"]);
  expect(docs[0].lines[0].detail).toContain("oral");
  expect(docs[1].lines[0].detail).toBe("71 beats/minute");
  expect(JSON.stringify(docs)).not.toContain(patient.id);
  expect(encounterPreview({ ...ctx, userId: "other" }, signed)).toEqual([]);
  expect(encounterPreview({ ...ctx, readOnly: true }, signed)).toEqual([]);
  expect(encounterPreview(ctx, { ...signed, patientId: "other" })).toEqual([]);
  await saveClinicalNote(ctx, { ...input, subjective: "Correction", amendmentReason: "Correct pulse", vitalsPulse: 73 });
  expect(encounterPreview(ctx, await chart()).map(d => d.kind)).toEqual(["Prescription"]);
  await db.prescriptionOrder.update({ where: { id: rx.id }, data: { status: "cancelled", cancelledAt: new Date() } });
  expect(encounterPreview(ctx, await chart())).toEqual([]);
  await signAndCompleteEncounter(ctx, input);
  const completed = await chart();
  const previews = encounterPreview(ctx, completed);
  expect(previews.map(x => x.kind)).toEqual(["WellnessRecord", "OPConsultation"]);
  expect(JSON.stringify(previews)).not.toContain("Correction");
  expect(encounterPreview(ctx, { ...completed, signedBy: "other" }).map(x => x.kind)).toEqual(["WellnessRecord"]);

  const ward = await createWardWithBeds(ctx, { hospitalId, code: "TST", name: "Test ICU",
    wardType: "icu", dailyRateRupees: 4500, bedCount: 2, bedType: "icu_ventilator" });
  const admission = await admitIpdPatient(ctx, { hospitalId, departmentId, patientId: patient.id,
    attendingDoctorId: doctor.id, bedId: ward.beds[0].id });
  vi.stubEnv("ABDM_DISCHARGE_FIXTURE", admission.id);
  expect(await dischargePreview(ctx, hospitalId)).toBeNull();
  await dischargeIpdPatient(ctx, { hospitalId, admissionId: admission.id,
    dischargeSummary: "Synthetic discharge", dischargeCondition: "improved" });
  const released = await dischargePreview(ctx, hospitalId);
  expect(released?.title).toBe("Discharge summary");
  expect(JSON.stringify(released)).not.toContain("Synthetic discharge");
  expect(await db.patientRecordAccessLog.count({ where: { resource: "abdm_discharge_preview", resourceId: admission.id } })).toBe(1);
  expect(await dischargePreview({ ...ctx, userId: "other" }, hospitalId)).toBeNull();
  expect(await dischargePreview(ctx, "other")).toBeNull();
  const catalog = await createLabTestCatalog(ctx, { testCode: "LIPID", testName: "Test lipid panel",
    category: "biochemistry", sampleType: "serum", containerType: "SST", tatMinutes: 90, priceRupees: 100,
    parameters: [{ parameterCode: "CHOL", parameterName: "Cholesterol", unit: "mg/dL", ranges: [] }] });
  const order = await registerDirectLabOrder(ctx, { hospitalId, patientId: patient.id, testCatalogId: catalog.id,
    testCode: "LIPID", priority: "routine" });
  const sample = await collectLabSample(ctx, { hospitalId, patientId: patient.id, orderIds: [order.id],
    sampleType: "serum", containerType: "SST" });
  for (const action of ["receive","process"]) await updateLabSampleStage(ctx, { hospitalId, sampleId: sample.id, action });
  const labInput = { labOrderId: order.id, hospitalId, qcPassed: true,
    items: [{ parameterCode: "CHOL", parameterName: "Cholesterol", valueNumeric: 156, unit: "mg/dL" }] };
  const result = await enterLabResults(ctx, labInput);
  await verifyAndReleaseLabResult(ctx, { hospitalId, resultVersionId: result.id });
  const report = await getLabReportVersion(ctx, result.id);
  expect(await labPreview(ctx, report)).toBeNull();
  vi.stubEnv("ABDM_LAB_MAPPING", JSON.stringify({ tenantId: ctx.tenantId, hospitalId, testCatalogId: catalog.id,
    testCode: "LIPID", panel: { code: "24331-1", display: "Lipid 1996 panel - Serum or Plasma" },
    tests: { CHOL: { code: "2093-3", display: "Cholesterol [Mass/volume] in Serum or Plasma", unit: "mg/dL" } } }));
  expect(await labPreview(ctx, report)).toMatchObject({ observations: 1 });
  expect(await labPreview({ ...ctx, userId: "other" }, report)).toBeNull();
  await enterLabResults(ctx, { ...labInput, amendmentReason: "Repeat sample confirmed" });
  expect(await labPreview(ctx, report)).toBeNull();
  vi.stubEnv("ABDM_ENVIRONMENT","production");
  expect(await dischargePreview(ctx, hospitalId)).toBeNull();
  expect(encounterPreview(ctx, signed)).toEqual([]);
});
