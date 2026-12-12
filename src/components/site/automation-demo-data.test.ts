import { describe, expect, it } from "vitest";
import { AUTOMATION_SCENARIOS, buildSampleWeek } from "./automation-demo-data";

describe("hospital automation sample data", () => {
  it("covers the six requested patient journeys with sample-only messages", () => {
    expect(AUTOMATION_SCENARIOS.map((scenario) => scenario.id)).toEqual([
      "booking",
      "queue",
      "reminders",
      "lab",
      "imaging",
      "reports",
    ]);
    expect(AUTOMATION_SCENARIOS.every((scenario) => scenario.messages.length > 0)).toBe(true);
    expect(AUTOMATION_SCENARIOS.find((scenario) => scenario.id === "reports")?.messages[0].text).toContain("Results are not sent in this chat");
  });

  it("builds a selectable seven-day calendar across month and year boundaries", () => {
    const week = buildSampleWeek(new Date(2026, 11, 30, 12));
    expect(week).toHaveLength(7);
    expect(week[0].id).toBe("2026-12-30");
    expect(week[6].id).toBe("2027-01-05");
    expect(new Set(week.map((day) => day.id)).size).toBe(7);
  });
});
