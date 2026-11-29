// Pure helpers for the live voice call (no DOM), so they can be unit-tested.
// Wire format: see voice-engine/docs/REALTIME.md and ai-service/app/realtime/session.py.

export const MIC_RATE = 16_000;
export const FRAME_SAMPLES = 512;       // what the server's VAD scores: 32 ms at 16 kHz
export const HEADER_BYTES = 12;         // "MAUD", generation u32, sequence u16, flags u16 (little endian)

export type AudioFrame = { gen: number; seq: number; first: boolean; pcm: Int16Array };

export function parseAudioFrame(buf: ArrayBuffer): AudioFrame | null {
  if (buf.byteLength <= HEADER_BYTES) return null;
  const v = new DataView(buf);
  if (v.getUint32(0, true) !== 0x4455414d) return null; // "MAUD"
  const body = buf.slice(HEADER_BYTES);
  return { gen: v.getUint32(4, true), seq: v.getUint16(8, true), first: (v.getUint16(10, true) & 1) === 1, pcm: new Int16Array(body.slice(0, body.byteLength - (body.byteLength % 2))) };
}

/** Linear-interpolation resampler (mic rate -> 16 kHz). Speech recognition does not need better. */
export function resample(input: Float32Array, from: number, to = MIC_RATE): Float32Array {
  if (from === to) return input;
  const n = Math.floor((input.length * to) / from), out = new Float32Array(n), k = from / to;
  for (let i = 0; i < n; i++) {
    const p = i * k, a = Math.floor(p), b = Math.min(a + 1, input.length - 1), f = p - a;
    out[i] = input[a] * (1 - f) + input[b] * f;
  }
  return out;
}

export function toPcm16(f: Float32Array): Int16Array {
  const o = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) { const s = Math.max(-1, Math.min(1, f[i])); o[i] = s < 0 ? s * 0x8000 : s * 0x7fff; }
  return o;
}

/** Collects resampled samples and hands out whole 512-sample PCM16 frames. */
export class Framer {
  private buf = new Float32Array(0);
  push(samples: Float32Array): Int16Array[] {
    const merged = new Float32Array(this.buf.length + samples.length);
    merged.set(this.buf); merged.set(samples, this.buf.length);
    const out: Int16Array[] = [];
    let i = 0;
    for (; i + FRAME_SAMPLES <= merged.length; i += FRAME_SAMPLES) out.push(toPcm16(merged.subarray(i, i + FRAME_SAMPLES)));
    this.buf = merged.slice(i);
    return out;
  }
}

/**
 * Generation gate: after the server says clear_audio(gen), every audio frame of an older generation is ignored, even one that
 * was already in flight. This is what makes "stop talking and discard stale audio" true on the client.
 */
export class GenGate {
  min = 0;
  clear(gen: number) { this.min = Math.max(this.min, gen); }
  accept(gen: number) { return gen >= this.min; }
}

export const rms = (f: Float32Array) => { let s = 0; for (let i = 0; i < f.length; i++) s += f[i] * f[i]; return Math.sqrt(s / Math.max(1, f.length)); };

export type CallState = "connecting" | "listening" | "hearing" | "thinking" | "speaking" | "interrupted" | "reconnecting" | "ended" | "error";
export const STATE_LABEL: Record<CallState, string> = {
  connecting: "Connecting…", listening: "Listening", hearing: "Listening…", thinking: "Thinking…", speaking: "Speaking · talk to interrupt",
  interrupted: "Go ahead", reconnecting: "Reconnecting…", ended: "Call ended", error: "Couldn’t connect",
};
