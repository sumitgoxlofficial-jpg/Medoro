import { describe, expect, it } from "vitest";
import { parseAnalyzerMessage } from "./lis/analyzer-adapter";
import { evaluateNumericFlag, formatRangeDisplay, selectReferenceRange } from "./lis/service";

describe("Medoro HMS Phase 4 LIS unit rules", () => {
  it("parses HL7 v2 ORU^R01 analyzer messages", () => {
    const parsed = parseAnalyzerMessage(
      "MSH|^~\\&|SYS-XN550|LAB|MEDORO|HOSP|20261203||ORU^R01|1|P|2.5\nOBR|1||SMP-2026-000001|CBC\nOBX|1|NM|HB^Hemoglobin||11.2|g/dL\nOBX|2|NM|WBC^WBC Count||8400|/uL",
    );
    expect(parsed.protocol).toBe("hl7_oru");
    expect(parsed.accessionOrBarcode).toBe("SMP-2026-000001");
    expect(parsed.observations).toHaveLength(2);
    expect(parsed.observations[0]).toMatchObject({ parameterCode: "HB", valueNumeric: 11.2, unit: "g/dL" });
  });

  it("parses ASTM E1394 analyzer messages", () => {
    const parsed = parseAnalyzerMessage(
      "H|\\^&|||Cobas-c311|||||HOST\nP|1\nO|1|MEDLAB2600000001\nR|1|^^^GLU|210|mg/dL",
    );
    expect(parsed.protocol).toBe("astm_e1394");
    expect(parsed.accessionOrBarcode).toBe("MEDLAB2600000001");
    expect(parsed.observations[0]).toMatchObject({ parameterCode: "GLU", valueNumeric: 210, unit: "mg/dL" });
  });

  it("selects gender/age reference ranges and evaluates critical flags", () => {
    const ranges = [
      { gender: "male", ageMinDays: 6570, ageMaxDays: 36500, normalLow: 13.5, normalHigh: 17.5, normalText: null, criticalLow: 7.0, criticalHigh: 21.0 },
      { gender: "female", ageMinDays: 6570, ageMaxDays: 36500, normalLow: 12.0, normalHigh: 15.5, normalText: null, criticalLow: 7.0, criticalHigh: 21.0 },
    ];
    const femaleRange = selectReferenceRange(ranges, "female", 10000);
    expect(formatRangeDisplay(femaleRange, "g/dL")).toBe("12 – 15.5 g/dL");
    expect(evaluateNumericFlag(13.0, femaleRange)).toBe("normal");
    expect(evaluateNumericFlag(10.5, femaleRange)).toBe("low");
    expect(evaluateNumericFlag(6.2, femaleRange)).toBe("critical_low");
    expect(evaluateNumericFlag(22.5, femaleRange)).toBe("critical_high");
  });
});
