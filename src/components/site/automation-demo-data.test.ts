import { describe, expect, it } from "vitest";
import {
  ADMIN_DASHBOARD_SAMPLE,
  AUTOMATION_FEATURES_SHOWCASE,
  AUTOMATION_FLOW_STEPS,
  AUTOMATION_SCENARIOS,
  DIAGNOSTIC_AVAILABILITY,
  DOCTOR_CATALOG,
  IMAGING_PRESETS,
  SAMPLE_CBC_REPORT,
  TESTS_BY_CATEGORY,
  buildSampleWeek,
} from "./automation-demo-data";

describe("automation demo data", () => {
  it("provides the six core WhatsApp hospital scenarios in order", () => {
    expect(AUTOMATION_SCENARIOS.map((s) => s.id)).toEqual([
      "booking",
      "queue",
      "reminders",
      "lab",
      "imaging",
      "reports",
    ]);
  });

  it("keeps complete flow step sequences across booking, lab, imaging and reports", () => {
    expect(AUTOMATION_FLOW_STEPS.booking).toEqual(["department", "clinician", "date", "time", "confirmation"]);
    expect(AUTOMATION_FLOW_STEPS.lab).toEqual([
      "test category",
      "ordered test",
      "collection date",
      "collection time",
      "confirmation",
    ]);
    expect(AUTOMATION_FLOW_STEPS.imaging).toEqual(["exam type", "body area", "centre", "date", "time", "confirmation"]);
    expect(AUTOMATION_FLOW_STEPS.reports).toEqual(["open viewer", "access requirements", "placeholder report"]);
  });

  it("builds a five-day hospital booking calendar cleanly", () => {
    const days = buildSampleWeek(new Date("2026-12-15T09:00:00Z"));
    expect(days).toHaveLength(5);
    expect(days[0]).toMatchObject({
      id: "2026-12-15",
      isoDate: "2026-12-15",
      label: "15 December 2026",
    });
  });

  it("includes realistic hospital specialists, diagnostic suites, all 10 showcase features and CBC report data", () => {
    expect(DOCTOR_CATALOG.some((d) => d.name === "Dr. Ananya Sharma" && d.department === "Cardiology")).toBe(true);
    expect(IMAGING_PRESETS.map((p) => p.label)).toEqual([
      "MRI Brain",
      "MRI Spine",
      "Chest X-Ray",
      "Digital X-Ray",
      "CT Scan",
      "Ultrasound",
    ]);
    expect(TESTS_BY_CATEGORY["Blood Tests"].some((t) => t.code === "CBC")).toBe(true);
    expect(AUTOMATION_FEATURES_SHOWCASE).toHaveLength(10);
    expect(DIAGNOSTIC_AVAILABILITY.length).toBeGreaterThanOrEqual(3);
    expect(ADMIN_DASHBOARD_SAMPLE.queue.length).toBeGreaterThanOrEqual(4);
    expect(SAMPLE_CBC_REPORT.parameters.length).toBeGreaterThanOrEqual(5);
  });
});
