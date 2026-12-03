import { describe, expect, it } from "vitest";
import { checkDrugInteractions } from "./pharmacy/service";
import { dispensePrescriptionSchema, upsertInteractionRuleSchema } from "./pharmacy/contracts";

describe("Medoro HMS Phase 5 Hospital Pharmacy unit rules", () => {
  it("detects baseline and tenant drug-drug interactions symmetrically", () => {
    const tenantRules = [
      {
        ingredientA: "ciprofloxacin",
        ingredientB: "tizanidine",
        severity: "contraindicated",
        description: "CYP1A2 inhibition causes severe hypotension and sedation.",
        management: "Avoid concomitant administration.",
      },
    ];

    const baselineHits = checkDrugInteractions(tenantRules, ["Warfarin 5mg", "Aspirin 75mg"]);
    expect(baselineHits).toHaveLength(1);
    expect(baselineHits[0]).toMatchObject({ ingredientA: "warfarin", ingredientB: "aspirin", severity: "major" });

    const tenantHits = checkDrugInteractions(tenantRules, ["Tizanidine 2mg", "Ciprofloxacin 500mg"]);
    expect(tenantHits).toHaveLength(1);
    expect(tenantHits[0]).toMatchObject({ severity: "contraindicated" });

    // Duplicate drug tokens in a single drug should not self-interact
    expect(checkDrugInteractions(tenantRules, ["Warfarin 5mg (Warfarin Sodium)"])).toHaveLength(0);
  });

  it("validates dispense & interaction rule schemas strictly", () => {
    const okRule = upsertInteractionRuleSchema.parse({
      ingredientA: "Amiodarone",
      ingredientB: "Digoxin",
      severity: "major",
      description: "Raises serum digoxin concentration",
    });
    expect(okRule.active).toBe(true);

    expect(() =>
      dispensePrescriptionSchema.parse({
        hospitalId: "11111111-1111-4111-8111-111111111111",
        prescriptionId: "22222222-2222-4222-8222-222222222222",
        idempotencyKey: "short",
        pay: { mode: "cash" },
        lines: [],
      }),
    ).toThrow();
  });
});
