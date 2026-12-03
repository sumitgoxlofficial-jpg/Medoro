import { describe, expect, it } from "vitest";
import { computeFluidBalance, isCriticalVitals } from "./ipd/service";
import { isBloodCompatible } from "./clinical-ops/service";
import { evaluateBeneficiaryEligibility } from "./billing/service";
import { classifyGrievanceSuggestion } from "./operations/service";
import { AI_CLINICAL_DISCLAIMER, predictOpdWaitMinutes } from "./ai/service";
import { computeSyncPayloadSha256 } from "./sync/service";

describe("Medoro HMS Phases 6–12 domain unit rules", () => {
  it("evaluates critical inpatient vitals and fluid balance (Phase 6)", () => {
    expect(isCriticalVitals({ vitalsSpo2: 98, vitalsBpSystolic: 120, vitalsPulse: 78 })).toBe(false);
    expect(isCriticalVitals({ vitalsSpo2: 88, vitalsBpSystolic: 120 })).toBe(true);
    expect(isCriticalVitals({ vitalsBpSystolic: 85 })).toBe(true);
    expect(isCriticalVitals({ vitalsTempC: 39.8 })).toBe(true);

    expect(computeFluidBalance([{ intakeMl: 1200, outputMl: 700 }, { intakeMl: 500, outputMl: 600 }])).toEqual({
      intakeMl: 1700,
      outputMl: 1300,
      netBalanceMl: 400,
    });
  });

  it("enforces ABO/Rh blood component compatibility (Phase 7)", () => {
    expect(isBloodCompatible("A+", "O-", "prbc")).toBe(true);
    expect(isBloodCompatible("O-", "A+", "prbc")).toBe(false);
    expect(isBloodCompatible("AB+", "B+", "prbc")).toBe(true);
    expect(isBloodCompatible("O+", "AB+", "ffp")).toBe(true);
    expect(isBloodCompatible("unknown", "O-", "prbc")).toBe(true);
    expect(isBloodCompatible("unknown", "A+", "prbc")).toBe(false);
  });

  it("evaluates DB-configurable employee/dependent eligibility rules without hardcoded employer logic (Phase 8)", () => {
    const rule = {
      employmentTypes: ["active_employee", "retired"],
      retiredEligible: true,
      spouseEligible: true,
      childMaxAgeYears: 25,
      annualLimitPaise: 500_000_00n,
      coPayPct: 10,
      opdCovered: true,
      ipdCovered: true,
      active: true,
    };

    const res = evaluateBeneficiaryEligibility({
      rule,
      member: {
        employmentStatus: "retired",
        relationship: "self",
        dob: new Date("1960-01-01"),
        annualUsedPaise: 100_000_00n,
        eligibilityStatus: "eligible",
        validUntil: null,
      },
      billingType: "ipd",
      netAmountPaise: 100_000_00n,
    });

    expect(res.eligible).toBe(true);
    expect(res.corporateSharePaise).toBe(90_000_00n);
    expect(res.patientSharePaise).toBe(10_000_00n);

    const agedOutChild = evaluateBeneficiaryEligibility({
      rule,
      member: {
        employmentStatus: "dependent",
        relationship: "child",
        dob: new Date("1995-01-01"),
        annualUsedPaise: 0n,
        eligibilityStatus: "eligible",
        validUntil: null,
      },
      billingType: "opd",
      netAmountPaise: 50_000n,
      asOfDate: new Date("2026-12-03"),
    });
    expect(agedOutChild.eligible).toBe(false);
  });

  it("routes grievances, computes OPD wait forecast, enforces AI draft banner & SHA-256 sync checksum (Phases 9, 10, 12)", () => {
    expect(classifyGrievanceSuggestion("billing", "Double charged on IPD invoice")).toBe("Billing & TPA Desk");
    expect(classifyGrievanceSuggestion("pharmacy", "Delay in medicine dispense")).toBe("Hospital Pharmacy");

    expect(predictOpdWaitMinutes(15, 3, 12)).toBe(60);
    expect(predictOpdWaitMinutes(0, 3, 12)).toBe(0);

    expect(AI_CLINICAL_DISCLAIMER).toContain("AI ASSISTANCE DRAFT ONLY");
    const h1 = computeSyncPayloadSha256([{ id: 1, val: "a" }]);
    const h2 = computeSyncPayloadSha256([{ id: 1, val: "a" }]);
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });
});
