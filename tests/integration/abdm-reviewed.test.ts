import { afterEach, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { toHmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { createClinicalDoctor } from "@/domain/hms/doctor/service";
import { addPatientMedicalHistory, amendMedicalHistory, attachPatientDocumentRecord, getPatientChart,
  registerPatient, signMedicalHistory } from "@/domain/hms/patient/service";
import { saveDocument, putObject } from "@/server/storage";
import { reviewSource, reviewOptions } from "@/server/abdm/chart-review";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

afterEach(() => { vi.unstubAllEnvs(); });
it("checks synthetic administration and document evidence without releasing records", async () => {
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
  const patientId = patient.id;
  const title = "COVID-19 antigen vaccine";
  vi.stubEnv("ABDM_ENVIRONMENT","sandbox").stubEnv("ABDM_SANDBOX_SERVICE","true")
    .stubEnv("ABDM_SANDBOX_SEED","s".repeat(36)).stubEnv("ABDM_SANDBOX_KEY","")
    .stubEnv("STORAGE_BACKEND","database").stubEnv("SUPABASE_URL","")
    .stubEnv("ABDM_TEST_VACCINES",JSON.stringify([{ code: "1119305005", display: title }]))
    .stubEnv("ABDM_CARE_FIXTURES", ["hospital",ctx.tenantId,hospitalId,patientId].join(":"))
    .stubEnv("HMIS_DATA_FLOWS", JSON.stringify({ "abdm.exchange": { destination: "https://abhasbx.abdm.gov.in",
      purpose: "test", approvedAt: new Date().toISOString(), approvedBy: "test" } }));
  const options = async () => reviewOptions(ctx, await getPatientChart(ctx, patientId, hospitalId), hospitalId);
  const h = await addPatientMedicalHistory(ctx, { patientId, hospitalId, title, entryType: "immunization", onsetDate: "2024-05-01" });
  expect(await options()).toHaveLength(0);
  await signMedicalHistory(ctx, h.id, hospitalId);
  const vaccination = { ...(await options())[0], patientId, hospitalId, time: "2024-05-01T12:00", lot: "TEST-1", confirmed: "yes" };
  expect(await reviewSource(ctx, vaccination)).toBe("ImmunizationRecord");
  for (const change of [{ confirmed: "" }, { lot: "" }, { time: "2024-05-02T12:00" }, { proof: "0".repeat(64) }])
    await expect(reviewSource(ctx, { ...vaccination, ...change })).rejects.toThrow();
  await amendMedicalHistory(ctx, { historyId: h.id, hospitalId, title, amendmentReason: "Test correction" });
  await expect(reviewSource(ctx, vaccination)).rejects.toThrow();
  const bytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
  const { rel } = await saveDocument(ctx.tenantId, bytes, "image/png");
  for (const category of ["medical_report", "id_proof"] as const)
    await attachPatientDocumentRecord(ctx, { patientId, hospitalId, category, title: "Synthetic report",
      fileKey: rel, mimeType: "image/png", sizeBytes: bytes.length });
  const files = (await options()).filter(o => o.kind === "file");
  expect(files).toHaveLength(1);
  const file = { ...files[0], patientId, hospitalId, confirmed: "yes" };
  expect(await reviewSource(ctx, file)).toBe("HealthDocumentRecord");
  expect(await db.patientRecordAccessLog.count({ where: { patientId, resource: { in: ["abdm_review_file","abdm_review_vaccine"] } } })).toBe(2);
  await expect(reviewSource(ctx, { ...file, confirmed: "no" })).rejects.toThrow();
  await expect(reviewSource({ ...ctx, userId: "other" }, file)).rejects.toThrow();
  bytes[22] ^= 1;
  await putObject(rel, bytes, "image/png");
  await expect(reviewSource(ctx, file)).rejects.toThrow("File mismatch");
  vi.stubEnv("ABDM_ENVIRONMENT","production");
  expect(await options()).toEqual([]);
  await expect(reviewSource(ctx, file)).rejects.toThrow();
});
