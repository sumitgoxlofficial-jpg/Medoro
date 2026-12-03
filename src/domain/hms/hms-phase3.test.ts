import { describe, expect, it } from "vitest";
import { estimateWaitMinutes, generateScheduleSlots } from "./opd/service";
import { detectAllergyConflicts } from "./encounter/service";
import { PRIORITY_RANK } from "./opd/contracts";

describe("Medoro HMS Phase 3 OPD & Doctor Desk unit rules", () => {
  it("generates available slots and excludes booked slots", () => {
    const slots = generateScheduleSlots("09:00", "10:00", 15, new Set(["09:15", "09:45"]));
    expect(slots).toEqual([
      { startTime: "09:00", endTime: "09:15", available: true },
      { startTime: "09:15", endTime: "09:30", available: false },
      { startTime: "09:30", endTime: "09:45", available: true },
      { startTime: "09:45", endTime: "10:00", available: false },
    ]);
  });

  it("estimates wait time and enforces priority rank ordering", () => {
    expect(estimateWaitMinutes(0, 15)).toBe(0);
    expect(estimateWaitMinutes(4, 15)).toBe(60);
    expect(PRIORITY_RANK.emergency).toBeLessThan(PRIORITY_RANK.urgent);
    expect(PRIORITY_RANK.urgent).toBeLessThan(PRIORITY_RANK.senior_citizen);
    expect(PRIORITY_RANK.senior_citizen).toBeLessThan(PRIORITY_RANK.normal);
  });

  it("detects allergy conflicts against prescribed medicines", () => {
    const warnings = detectAllergyConflicts(
      [{ allergenName: "Penicillin", severity: "severe" }],
      [
        { medicineName: "Amoxicillin + Penicillin V", genericName: "Penicillin" },
        { medicineName: "Paracetamol 650 mg", genericName: "Acetaminophen" },
      ],
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("Penicillin");
  });
});
