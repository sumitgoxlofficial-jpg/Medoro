import { describe, expect, it } from "vitest";
import { FRAME_SAMPLES, Framer, GenGate, HEADER_BYTES, parseAudioFrame, resample, rms, toPcm16 } from "./live-protocol";

describe("live call protocol helpers", () => {
  it("parses the server's audio frame header", () => {
    const b = new ArrayBuffer(HEADER_BYTES + 6), v = new DataView(b);
    v.setUint32(0, 0x4455414d, true); v.setUint32(4, 7, true); v.setUint16(8, 3, true); v.setUint16(10, 1, true);
    new Int16Array(b, HEADER_BYTES, 3).set([100, -200, 300]);
    const f = parseAudioFrame(b)!;
    expect(f.gen).toBe(7); expect(f.seq).toBe(3); expect(f.first).toBe(true); expect(Array.from(f.pcm)).toEqual([100, -200, 300]);
    expect(parseAudioFrame(new ArrayBuffer(4))).toBeNull();
    const bad = new ArrayBuffer(20); expect(parseAudioFrame(bad)).toBeNull();
  });
  it("drops audio of an older generation after clear_audio (stale audio can never play)", () => {
    const g = new GenGate();
    expect(g.accept(0)).toBe(true);
    g.clear(2);
    expect(g.accept(1)).toBe(false); expect(g.accept(2)).toBe(true); expect(g.accept(3)).toBe(true);
    g.clear(1); expect(g.min).toBe(2);   // never goes backwards
  });
  it("resamples 48 kHz to 16 kHz and frames into 512-sample PCM16 chunks", () => {
    const tone = new Float32Array(4800).map((_, i) => Math.sin((2 * Math.PI * 440 * i) / 48000));
    const r = resample(tone, 48000);
    expect(r.length).toBe(1600);
    const fr = new Framer();
    const frames = [...fr.push(r.subarray(0, 700)), ...fr.push(r.subarray(700))];
    expect(frames.length).toBe(3); expect(frames[0].length).toBe(FRAME_SAMPLES);
    expect(rms(r)).toBeGreaterThan(0.6);
    expect(Array.from(toPcm16(new Float32Array([1, -1, 0])))).toEqual([32767, -32768, 0]);
  });
});
