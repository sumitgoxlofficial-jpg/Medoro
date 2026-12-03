import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { toHmsCtx, type HmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { registerPatient } from "@/domain/hms/patient/service";
import {
  acknowledgeCriticalAlert,
  collectLabSample,
  createLabTestCatalog,
  enterLabResults,
  ingestAnalyzerPayload,
  recordLabQcRun,
  registerDirectLabOrder,
  updateLabSampleStage,
  verifyAndReleaseLabResult,
} from "@/domain/hms/lis/service";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

describe("Medoro HMS Phase 4 LIS PostgreSQL integration", () => {
  let ownerHms: HmsCtx;
  let hospitalId: string;
  let patientId: string;

  beforeAll(async () => {
    await resetDb();
    await makePharmacy();
    ownerHms = toHmsCtx(await ctxFor("Owner"));

    const { hospital } = await bootstrapHospitalOrg(ownerHms, {
      orgCode: "LIS",
      orgName: "LIS Test Hospital",
      firstHospital: { code: "MAIN", name: "Main Campus", bedCapacity: 300 },
    });
    hospitalId = hospital.id;

    const pat = await registerPatient(ownerHms, {
      hospitalId,
      firstName: "Suresh",
      lastName: "Patel",
      dob: "1985-06-15",
      gender: "male",
      phone: "9899900011",
    });
    patientId = pat.id;
  });

  it("runs full LIS flow: catalogue -> order -> sample barcode -> QC -> critical alert -> pathologist verify -> immutable -> v2 amend", async () => {
    const cbc = await createLabTestCatalog(ownerHms, {
      testCode: "CBC",
      testName: "Complete Blood Count",
      category: "hematology",
      sampleType: "whole_blood",
      containerType: "EDTA",
      tatMinutes: 90,
      priceRupees: 450,
      parameters: [
        {
          parameterCode: "HB",
          parameterName: "Hemoglobin",
          unit: "g/dL",
          ranges: [
            { gender: "male", normalLow: 13.5, normalHigh: 17.5, criticalLow: 7.0, criticalHigh: 21.0 },
            { gender: "female", normalLow: 12.0, normalHigh: 15.5, criticalLow: 7.0, criticalHigh: 21.0 },
          ],
        },
      ],
    });

    const order = await registerDirectLabOrder(ownerHms, {
      hospitalId,
      patientId,
      testCatalogId: cbc.id,
      testCode: "CBC",
      priority: "urgent",
    });
    expect(order.orderNo).toMatch(/^LAB-/);

    const sample = await collectLabSample(ownerHms, {
      hospitalId,
      patientId,
      orderIds: [order.id],
      sampleType: "whole_blood",
      containerType: "EDTA",
    });
    expect(sample.accessionNo).toMatch(/^SMP-/);
    expect(sample.barcode).toMatch(/^MEDLAB/);

    await updateLabSampleStage(ownerHms, { sampleId: sample.id, hospitalId, action: "receive" });
    await updateLabSampleStage(ownerHms, { sampleId: sample.id, hospitalId, action: "process" });

    // Chain of custody events must be append-only
    const ev = await db.labSampleEvent.findFirstOrThrow({ where: { sampleId: sample.id } });
    await expect(db.labSampleEvent.delete({ where: { id: ev.id } })).rejects.toThrow(/append-only/i);

    const qc = await recordLabQcRun(ownerHms, {
      hospitalId,
      labSection: "hematology",
      analyzerName: "Sysmex XN-550",
      controlLotNo: "LOT-2026-A",
      testCode: "HB",
      measuredValue: 13.6,
      targetMean: 13.5,
      targetSd: 0.3,
    });
    expect(qc.passed).toBe(true);

    // Stage analyzer output first
    const stagedFromAnalyzer = await ingestAnalyzerPayload(
      ownerHms,
      hospitalId,
      `MSH|^~\\&|SYS-XN550|LAB|MEDORO|HOSP|20261203||ORU^R01|1|P|2.5\nOBR|1||${sample.accessionNo}|CBC\nOBX|1|NM|HB^Hemoglobin||6.4|g/dL`,
    );
    expect(stagedFromAnalyzer.hasCriticalValue).toBe(true);
    expect(stagedFromAnalyzer.items[0].flag).toBe("critical_low");

    const alert = await db.labCriticalAlert.findFirstOrThrow({ where: { resultVersionId: stagedFromAnalyzer.id } });
    const acked = await acknowledgeCriticalAlert(ownerHms, {
      alertId: alert.id,
      hospitalId,
      notifiedTo: "Dr On-Call",
      acknowledgementNote: "Urgent transfusion consult alerted",
    });
    expect(acked.acknowledgedAt).not.toBeNull();

    const verified = await verifyAndReleaseLabResult(ownerHms, {
      resultVersionId: stagedFromAnalyzer.id,
      hospitalId,
    });
    expect(verified.status).toBe("verified");
    expect(verified.reportHash).toHaveLength(64);

    // Verified lab report must be immutable in PostgreSQL
    await expect(
      db.labResultVersion.update({ where: { id: verified.id }, data: { qcNotes: "Tampered" } }),
    ).rejects.toThrow(/append-only/i);

    // Amendment creates v2
    const amended = await enterLabResults(ownerHms, {
      labOrderId: order.id,
      hospitalId,
      qcPassed: true,
      amendmentReason: "Repeat sample confirmed Hb 7.2 g/dL",
      items: [{ parameterCode: "HB", parameterName: "Hemoglobin", valueNumeric: 7.2, unit: "g/dL" }],
    });
    expect(amended.version).toBe(2);
    expect(amended.supersedesId).toBe(verified.id);
  });
});
