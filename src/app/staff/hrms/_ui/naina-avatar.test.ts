import { describe, expect, it } from "vitest";
import { EMOTIONS, MOUTHS, blendExpr, computePose, limbPose, GESTURES, expressionFor, mouthArt, mouthPath } from "./naina-avatar";

const finite = (o: object) => Object.values(o).every((v) => typeof v !== "number" || Number.isFinite(v));

describe("Naina's face", () => {
  it("draws a valid open mouth for every opening, wider for 'ee' than for 'oo', and nothing when shut", () => {
    const widthOf = (d: string) => { const n = d.match(/-?\d+\.?\d*/g)!.map(Number); return Math.abs(n[4] - n[0]); };
    for (const o of [0.05, 0.1, 0.5, 1]) for (const w of [0, 0.5, 1]) expect(mouthPath(o, w)).toMatch(/^M [\d. -]+ Q [\d. -]+ Q [\d. -]+ Z$/);
    expect(mouthPath(0, 1)).toBe("");                              // shut: her own drawn smile shows
    expect(widthOf(mouthPath(0.6, 1))).toBeGreaterThan(widthOf(mouthPath(0.6, 0)));
    expect(mouthPath(1.5, 1)).toBe(mouthPath(1, 1));               // never opens past fully open
  });
  it("her mouth follows her voice: closed when quiet, opens with the level, shut again for a pause", () => {
    expect(computePose("speaking", 1, 0, 0).open).toBe(0);
    expect(computePose("speaking", 1, 0.05, 0).open).toBeGreaterThan(0.1);
    expect(computePose("speaking", 1, 0.2, 0).open).toBeGreaterThan(computePose("speaking", 1, 0.05, 0).open);
    expect(computePose("listening", 1, 0.5, 0).open).toBe(0);      // not her voice: her mouth stays shut
  });
  it("each state has its own body language", () => {
    const at = (s: Parameters<typeof computePose>[0]) => computePose(s, 2, 0.1, 0.1);
    expect(at("thinking").gazeY).toBeLessThan(0);
    expect(at("listening").browL).toBeLessThan(0);
    expect(computePose("hearing", 1.0, 0, 0.3).lift).not.toBe(computePose("hearing", 1.0, 0, 0).lift);   // nods with the caller's voice
    expect(computePose("listening", 2, 0, 0, 0.1).lid).toBe(0.1);  // a blink closes the eyes
  });
});

describe("Naina's emotions and mouths", () => {
  it("has the whole range of feelings, each producing valid numbers at any moment", () => {
    expect(EMOTIONS).toEqual(expect.arrayContaining(["happy", "laugh", "excited", "dance", "celebrate", "love", "kiss", "caring", "sad", "sorry", "cry", "surprised", "confused", "sleepy", "shy", "wink", "silly", "whistle"]));
    for (const e of EMOTIONS) for (const t of [0, 0.1, 0.7, 3.3, 12]) { const x = expressionFor(e, t); expect(finite(x), `${e}@${t}`).toBe(true); expect(MOUTHS).toContain(x.shape); }
  });
  it("dancing moves her side to side and up and down; celebrating throws confetti; a neutral Naina stands still", () => {
    const xs = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => expressionFor("dance", t).x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(30);
    expect(Math.min(...[0.1, 0.2, 0.3].map((t) => expressionFor("dance", t).y))).toBeLessThan(-3);
    expect(expressionFor("celebrate", 1).effects).toContain("confetti");
    expect(expressionFor("love", 1).effects).toContain("hearts");
    expect(expressionFor("cry", 1).effects).toContain("tears");
    const n = expressionFor("neutral", 5);
    expect([n.x, n.y, n.rot, n.shut, n.wink, n.amt]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(n.shape).toBe("smile");
  });
  it("happy eyes are shut in a smile, a wink closes only one eye, a droopy sad face has heavy lids", () => {
    expect(expressionFor("happy", 1)).toMatchObject({ eyes: "happy", shut: 1 });
    const w = expressionFor("wink", 1);
    expect(w.wink).toBe(1); expect(w.shut).toBe(0);
    expect(expressionFor("sad", 1).eyes).toBe("soft");
    expect(expressionFor("sad", 1).y).toBeGreaterThan(5);        // droops
  });
  it("every mouth shape draws something sensible; a frown differs from a grin; a smile is her own drawn one", () => {
    for (const m of MOUTHS) {
      const a = mouthArt(m, 0.8, 0.5, 1, 1);
      expect(typeof a.fill + typeof a.line, m).toBe("stringstring");
      if (m !== "smile") expect(a.fill || a.line, m).toBeTruthy();
      expect(`${a.fill}${a.line}`).not.toMatch(/NaN|undefined/);
    }
    expect(mouthArt("smile", 0, 0, 1)).toMatchObject({ fill: "", line: "", cover: false });
    expect(mouthArt("grin", 0.8, 0, 1).line).not.toBe(mouthArt("frown", 0.8, 0, 1).line);
    expect(mouthArt("frown", 0.8, 0, 1).cover).toBe(true);        // the drawn smile is hidden before a frown is drawn
    expect(mouthArt("tongue", 1, 0.35, 1).tongueOut).toBe(true);
    expect(mouthArt("yawn", 1, 0, 1).fill).toMatch(/^M /);
  });
  it("eases from one feeling into the next instead of jumping", () => {
    const a = expressionFor("neutral", 0), b = expressionFor("dance", 0.3);
    expect(blendExpr(a, b, 0).x).toBe(a.x);
    expect(blendExpr(a, b, 1).x).toBeCloseTo(b.x, 6);
    const mid = blendExpr(a, b, 0.5).x;
    expect(Math.abs(mid)).toBeLessThan(Math.abs(b.x) + 1e-9);
    expect(blendExpr(a, b, 1).effects).toEqual(b.effects);
  });
});

describe("limbPose: the hands and tail follow the scene", () => {
  const span = (f: (t: number) => number) => { const v = Array.from({ length: 200 }, (_, i) => f(i * 0.05)); return Math.max(...v) - Math.min(...v); };
  it("waves with the left arm while the phone rings, and when the call ends", () => {
    expect(span((t) => limbPose("calling", "neutral", t).fore)).toBeGreaterThan(20);
    expect(span((t) => limbPose("ended", "neutral", t).fore)).toBeGreaterThan(20);
    expect(span((t) => limbPose("listening", "neutral", t).fore)).toBeLessThan(10);
  });
  it("talks with the other hand while she speaks, harder with a louder voice", () => {
    const quiet = span((t) => limbPose("speaking", "neutral", t, 0).hand), loud = span((t) => limbPose("speaking", "neutral", t, 1).hand);
    expect(loud).toBeGreaterThan(quiet);
    expect(loud).toBeGreaterThan(14);
  });
  it("lifts a hand to think and to her heart, and lets both droop when she is sad", () => {
    expect(limbPose("thinking", "neutral", 1).rarm).toBeGreaterThan(40);
    expect(limbPose("listening", "caring", 1).rarm).toBeGreaterThan(15);
    const sad = limbPose("listening", "sad", 1);
    expect(sad.arm).toBeGreaterThan(0); expect(limbPose("calling", "neutral", 1).wrist).not.toBe(limbPose("calling", "neutral", 1).fore); expect(sad.hand).toBeLessThan(2);
  });
  it("stays finite for every state and feeling", () => {
    for (const st of ["calling", "listening", "hearing", "thinking", "speaking", "ended"] as const) for (const e of EMOTIONS) {
      const l = limbPose(st, e, 3.3, 0.5); expect(Object.values(l).every(Number.isFinite)).toBe(true);
    }
  });
  it("puts both palms together at her chest for a Namaste, and bows a little to say thanks", () => {
    const n = limbPose("listening", "namaste", 1), th = limbPose("listening", "thanks", 1);
    expect(n.armK).toBeGreaterThan(1.4); expect(n.rk).toBeGreaterThan(1.4);      // both arms reach across
    expect(n.bow).toBe(0); expect(th.bow).toBe(1);
    expect(GESTURES.namaste.arm).toBeLessThan(-150);                             // the left arm sweeps down across her body, not up over her face
  });
  it("waves bye-bye with a raised arm that swings, a beat of delay between the forearm and the hand", () => {
    const span = (f: (t: number) => number) => { const v = Array.from({ length: 200 }, (_, i) => f(i * 0.05)); return Math.max(...v) - Math.min(...v); };
    expect(span((t) => limbPose("listening", "bye", t).fore)).toBeGreaterThan(35);
    expect(span((t) => limbPose("listening", "bye", t).wrist)).toBeGreaterThan(20);
    expect(limbPose("listening", "bye", 0.3).arm).toBeGreaterThan(10);           // lifted
  });
  it("keeps the right arm at rest for the wide gestures, so nothing is left uncovered", () => {
    expect(GESTURES.welcome.rarm ?? 0).toBe(0); expect(GESTURES.shrug.rarm ?? 0).toBe(0);
  });
});

