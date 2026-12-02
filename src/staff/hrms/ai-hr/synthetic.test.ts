import { describe, expect, it } from "vitest";
import { makeRecord } from "../../../../scripts/ai-hr/synthetic-calls";
import { scenarios } from "./scenarios";

// The synthetic call generator: deterministic, clearly marked synthetic, varied, and (because the replies come from the real engine) a stress test.
describe("synthetic Naina calls", () => {
  const list = scenarios(), recs = Array.from({ length: 600 }, (_, i) => makeRecord(list, 7, i));
  it("is deterministic for a seed and marked synthetic", () => {
    expect(makeRecord(list, 7, 5)).toEqual(makeRecord(list, 7, 5));
    expect(makeRecord(list, 7, 5)).not.toEqual(makeRecord(list, 8, 5));
    for (const r of recs) { expect(r.synthetic).toBe(true); expect(r.generator).toMatch(/synthetic/); }
  });
  it("is varied: many different people, days, hours and openings", () => {
    expect(new Set(recs.map((r) => r.persona.name)).size).toBeGreaterThan(80);
    expect(new Set(recs.map((r) => r.call.date)).size).toBeGreaterThan(200);
    expect(new Set(recs.map((r) => r.call.part))).toEqual(new Set(["morning", "afternoon", "evening"]));
    expect(new Set(recs.map((r) => r.turns[0].text)).size).toBeGreaterThan(550);
  });
  it("never breaks the product rules: she says she is an AI, asks one question at a time and sounds human", () => {
    const hard = new Set(["ai_disclosure", "one_question", "not_robotic", "no_false_stop", "stop_compliance"]);
    for (const r of recs) expect(r.failed.filter((f) => hard.has(f)), r.id).toEqual([]);
    expect(recs.filter((r) => r.pass).length / recs.length).toBeGreaterThan(0.97);
  });
});
