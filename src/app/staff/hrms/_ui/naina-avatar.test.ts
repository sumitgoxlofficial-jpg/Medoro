import { describe, expect, it } from "vitest";
import { computePose, mouthPath } from "./naina-avatar";

describe("Naina's face", () => {
  it("draws a valid mouth for every opening, wider for 'ee' than for 'oo'", () => {
    const widthOf = (d: string) => { const n = d.match(/-?\d+\.\d+/g)!.map(Number); return Math.max(n[0], n[4]) - Math.min(n[0], n[4]); };
    for (const o of [0, 0.1, 0.5, 1]) for (const w of [0, 0.5, 1]) for (const sm of [0, 0.6, 1]) expect(mouthPath(o, w, sm)).toMatch(/^M [\d. -]+ Q [\d. -]+ Q [\d. -]+ Z$/);
    expect(widthOf(mouthPath(0.6, 1, 0.5))).toBeGreaterThan(widthOf(mouthPath(0.6, 0, 0.5)));
    expect(mouthPath(1.5, 1, 1)).toBe(mouthPath(1, 1, 1));   // never opens past fully open
  });
  it("her mouth follows her voice: closed when quiet, opens with the level, shut again for a pause", () => {
    expect(computePose("speaking", 1, 0, 0).open).toBe(0);
    expect(computePose("speaking", 1, 0.05, 0).open).toBeGreaterThan(0.1);
    expect(computePose("speaking", 1, 0.2, 0).open).toBeGreaterThan(computePose("speaking", 1, 0.05, 0).open);
    expect(computePose("listening", 1, 0.5, 0).open).toBe(0);   // not her voice: her mouth stays shut
  });
  it("each state has its own body language", () => {
    const at = (s: Parameters<typeof computePose>[0]) => computePose(s, 2, 0.1, 0.1);
    expect(at("thinking").gazeY).toBeLessThan(0);                    // looks up while thinking
    expect(at("listening").browL).toBeLessThan(0);                   // eyebrows up while listening
    expect(computePose("hearing", 1.0, 0, 0.3).lift).not.toBe(computePose("hearing", 1.0, 0, 0).lift);   // nods with the caller's voice
    expect(computePose("calling", 0, 0, 0).tilt).toBeCloseTo(0, 5);
    expect(computePose("listening", 2, 0, 0, 0.1).lid).toBe(0.1);    // a blink closes the eyes
  });
});
