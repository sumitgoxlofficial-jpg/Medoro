import { afterEach, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { toHmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { registerPatient } from "@/domain/hms/patient/service";
import { createClinicalDoctor } from "@/domain/hms/doctor/service";
import { createPrescription, getEncounterDetail, openEncounter, saveClinicalNote, signClinicalNote } from "@/domain/hms/encounter/service";
import { encounterPreview } from "@/server/abdm/encounter";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

afterEach(() => { vi.unstubAllEnvs(); });
it("builds scoped test drafts from signed HMS chart rows and suppresses pending amendments", async () => {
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
  vi.stubEnv("ABDM_ENVIRONMENT","production");
  expect(encounterPreview(ctx, signed)).toEqual([]);
});
