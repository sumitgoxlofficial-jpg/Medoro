import { describe, expect, it } from "vitest";
import { cacheDel, cacheGet, cacheSet, cached } from "@/server/cache";
import { CLINICAL_TERMINOLOGY, searchClinicalTerminology } from "./terminology";
import { toFhirPatientResource } from "./fhir/service";
import {
  convertPreRegSchema,
  lookupPreRegSchema,
  publicPreRegSchema,
} from "./preregistration/contracts";
import { buildPreRegQrPayload } from "./preregistration/service";
import { addDiagnosisSchema } from "./encounter/contracts";
import {
  closeEmergencySchema,
  createDietaryOrderSchema,
  createShiftHandoverSchema,
} from "./ipd/contracts";
import {
  recordTransfusionReactionSchema,
  updateOtProgressSchema,
} from "./clinical-ops/contracts";
import {
  completeCssdCycleSchema,
  createCssdCycleSchema,
} from "./operations/contracts";

const SAMPLE_UUID_1 = "11111111-1111-4111-8111-111111111111";
const SAMPLE_UUID_2 = "22222222-2222-4222-8222-222222222222";
const SAMPLE_UUID_3 = "33333333-3333-4333-8333-333333333333";

describe("SAIL e-Sushrut G6i Enterprise Upgrades", () => {
  describe("Clinical Terminology Service (ICD-10, LOINC, SNOMED-CT)", () => {
    it("searches across all coding systems and filters cleanly", () => {
      expect(CLINICAL_TERMINOLOGY.length).toBeGreaterThan(25);
      const icd = searchClinicalTerminology("J06.9", "ICD-10");
      expect(icd.some((t) => t.code === "J06.9" && t.system === "ICD-10")).toBe(true);

      const loinc = searchClinicalTerminology("Creatinine", "LOINC");
      expect(loinc.some((t) => t.code === "2160-0" && t.system === "LOINC")).toBe(true);

      const snomed = searchClinicalTerminology("Appendectomy", "SNOMED-CT");
      expect(snomed.some((t) => t.code === "80146002" && t.system === "SNOMED-CT")).toBe(true);
    });
  });

  describe("HL7 FHIR R4 Resource Serializer", () => {
    it("formats Patient resource with UHID, ABHA, and normalized gender", () => {
      const resource = toFhirPatientResource({
        id: SAMPLE_UUID_1,
        uhid: "BGH-2026-000123",
        fullName: "Asha Devi",
        gender: "female",
        dob: new Date("1988-05-14T00:00:00.000Z"),
        phone: "9876543210",
        email: "asha@example.com",
        abhaNumber: "91-1234-5678-9012",
        status: "active",
      });

      expect(resource.resourceType).toBe("Patient");
      expect(resource.active).toBe(true);
      expect(resource.gender).toBe("female");
      expect(resource.birthDate).toBe("1988-05-14");
      expect(resource.identifier).toEqual([
        { system: "https://medoro.in/fhir/uhid", value: "BGH-2026-000123" },
        { system: "https://healthid.ndhm.gov.in", value: "91-1234-5678-9012" },
      ]);
      expect(resource.telecom).toEqual([
        { system: "phone", value: "9876543210" },
        { system: "email", value: "asha@example.com" },
      ]);
    });
  });

  describe("Cache Layer (Local LRU + BigInt JSON Safety)", () => {
    it("stores, retrieves, caches loaders, and evicts prefixes", async () => {
      await cacheDel("test:hms:");
      await cacheSet("test:hms:kpi", { count: 42, billed: 1200n }, 30);
      const hit = await cacheGet<{ count: number; billed: string }>("test:hms:kpi");
      expect(hit).toEqual({ count: 42, billed: "1200" });

      let calls = 0;
      const a = await cached("test:hms:loader", 30, async () => {
        calls++;
        return { ok: true };
      });
      const b = await cached("test:hms:loader", 30, async () => {
        calls++;
        return { ok: false };
      });
      expect(a).toEqual({ ok: true });
      expect(b).toEqual({ ok: true });
      expect(calls).toBe(1);

      await cacheDel("test:hms:");
      expect(await cacheGet("test:hms:kpi")).toBeNull();
    });
  });

  describe("Citizen Pre-Registration & Slip Contracts", () => {
    it("validates citizen pre-registration input and normalizes Indian mobile prefix", () => {
      const parsed = publicPreRegSchema.parse({
        hospitalId: SAMPLE_UUID_1,
        departmentId: SAMPLE_UUID_2,
        patientName: "Ramesh Kumar",
        gender: "male",
        phone: "+91 98765 43210",
        preferredDate: "2027-01-20",
        slotStartTime: "10:00",
        chiefComplaint: "Fever x 2 days",
      });
      expect(parsed.phone).toBe("9876543210");
      expect(parsed.patientName).toBe("Ramesh Kumar");

      expect(lookupPreRegSchema.parse({ preRegNo: "PREREG-2027-000001", phone: "9876543210" }).phone).toBe("9876543210");
      expect(
        convertPreRegSchema.parse({
          preRegId: SAMPLE_UUID_1,
          hospitalId: SAMPLE_UUID_2,
          doctorId: SAMPLE_UUID_3,
          priority: "senior_citizen",
        }).autoCheckIn,
      ).toBe(true);

      expect(buildPreRegQrPayload("PREREG-2027-000001", "BGH", "2027-01-20")).toBe(
        "MEDORO-PREREG|PREREG-2027-000001|BGH|2027-01-20",
      );
    });
  });

  describe("Phase 14 Clinical & Operations Schemas", () => {
    it("validates SNOMED-CT diagnoses, dietary orders, ISBAR handovers, OT implants, haemovigilance, and CSSD cycles", () => {
      const diag = addDiagnosisSchema.parse({
        encounterId: SAMPLE_UUID_1,
        hospitalId: SAMPLE_UUID_2,
        codingSystem: "SNOMED-CT",
        icdCode: "38341003",
        description: "Hypertensive disorder",
      });
      expect(diag.codingSystem).toBe("SNOMED-CT");

      const diet = createDietaryOrderSchema.parse({
        hospitalId: SAMPLE_UUID_1,
        admissionId: SAMPLE_UUID_2,
        dietType: "diabetic",
        caloriesKcal: 1800,
      });
      expect(diet.dietType).toBe("diabetic");

      const isbar = createShiftHandoverSchema.parse({
        hospitalId: SAMPLE_UUID_1,
        admissionId: SAMPLE_UUID_2,
        shiftName: "night",
        situation: "Post-op day 1 lap chole stable",
        background: "Known type 2 DM on insulin",
        assessment: "Afebrile, vitals within target",
        recommendation: "Monitor RBS 6-hourly and ambulate",
      });
      expect(isbar.shiftName).toBe("night");

      const erClose = closeEmergencySchema.parse({
        hospitalId: SAMPLE_UUID_1,
        emergencyVisitId: SAMPLE_UUID_2,
        status: "discharged",
        dispositionNotes: "Observed 4 hours, tolerating oral fluids.",
      });
      expect(erClose.status).toBe("discharged");

      const ot = updateOtProgressSchema.parse({
        hospitalId: SAMPLE_UUID_1,
        scheduleId: SAMPLE_UUID_2,
        status: "completed",
        implantsUsed: "Titanium LCP Plate Lot#TP-982",
        postOpNotes: "Shifted to SICU recovery.",
      });
      expect(ot.implantsUsed).toContain("Titanium");

      const rxn = recordTransfusionReactionSchema.parse({
        hospitalId: SAMPLE_UUID_1,
        issueId: SAMPLE_UUID_2,
        reactionSeverity: "mild_febrile",
        actionTaken: "Transfusion paused; Inj Paracetamol given and unit returned for workup.",
      });
      expect(rxn.reactionSeverity).toBe("mild_febrile");

      const cssdStart = createCssdCycleSchema.parse({
        hospitalId: SAMPLE_UUID_1,
        autoclaveUnit: "AUTO-02",
        packSummary: "Ortho Instrument Tray x 3",
      });
      expect(cssdStart.temperatureC).toBe(134);

      const cssdDone = completeCssdCycleSchema.parse({
        hospitalId: SAMPLE_UUID_1,
        cycleId: SAMPLE_UUID_2,
        status: "sterile_released",
        bioIndicatorPassed: true,
      });
      expect(cssdDone.bioIndicatorPassed).toBe(true);
    });
  });
});
