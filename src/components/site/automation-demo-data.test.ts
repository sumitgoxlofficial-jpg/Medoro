import { describe, expect, it } from "vitest";
import { AUTOMATION_FLOW_STEPS, AUTOMATION_SCENARIOS, buildSampleWeek } from "./automation-demo-data";

describe("hospital automation sample data", () => {
  it("covers the six requested patient journeys with scenario-specific flow steps", () => {
    expect(AUTOMATION_SCENARIOS.map((scenario) => scenario.id)).toEqual([
      "booking",
      "queue",
      "reminders",
      "lab",
      "imaging",
      "reports",
    ]);
    expect(AUTOMATION_FLOW_STEPS.booking).toEqual(["department", "clinician", "date", "time", "confirmation"]);
    expect(AUTOMATION_FLOW_STEPS.lab).toEqual(["test category", "ordered test", "collection date", "collection time", "confirmation"]);
    expect(AUTOMATION_FLOW_STEPS.imaging).toEqual(["exam type", "body area", "centre", "date", "time", "confirmation"]);
    expect(AUTOMATION_FLOW_STEPS.reports).toEqual(["open viewer", "access requirements", "placeholder report"]);
  });

  it("builds a selectable seven-day calendar across month and year boundaries", () => {
    const week = buildSampleWeek(new Date(2026, 11, 30, 12));
    expect(week).toHaveLength(7);
    expect(week[0].id).toBe("2026-12-30");
    expect(week[6].id).toBe("2027-01-05");
    expect(new Set(week.map((day) => day.id)).size).toBe(7);
  });
});
