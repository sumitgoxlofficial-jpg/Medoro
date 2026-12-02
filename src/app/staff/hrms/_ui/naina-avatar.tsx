"use client";
import { useEffect, useId, useRef } from "react";

/**
 * Naina's face on a call: an original illustration that moves like a person on a video call. She blinks and breathes, tilts her head and
 * nods while she listens (more when your voice is loud), looks up while she thinks, and her mouth follows her real voice: it opens with the
 * loudness of the audio that is playing, so the lips match what you hear.
 *
 * It is drawn with SVG and animated by a requestAnimationFrame loop that writes straight to the elements (no React re-render 60 times a
 * second). `getLevel` is the loudness of her voice (0..1) and `getMic` the loudness of yours; both are read every frame. With reduced motion
 * set in the system, she holds still and only the mouth and the pose of the state change.
 */
export type AvatarState = "calling" | "listening" | "hearing" | "thinking" | "speaking" | "ended";

export type Pose = {
  tilt: number;        // head tilt, degrees
  lift: number;        // head vertical offset, px (breathing, nods)
  open: number;        // mouth opening 0..1
  wide: number;        // 0 = round "oo", 1 = wide "ee"
  lid: number;         // eye openness 0..1 (blink)
  gazeX: number; gazeY: number;   // pupil offset, px
  browL: number; browR: number;   // eyebrow raise, px (up is negative)
  smile: number;       // resting smile 0..1
};

/** The mouth as an SVG path: a smile when shut, an opening that is wide for "ee" and rounder for "oo". */
export function mouthPath(open: number, wide: number, smile: number): string {
  const o = Math.max(0, Math.min(1, open)), cx = 120, cy = 150, f = (n: number) => n.toFixed(2);
  const half = 16 - 6 * o * (1 - wide) + 2 * smile * (1 - o);                 // narrower when round
  const y0 = cy - 3.4 * smile * (1 - o);                                       // the corners lift into a smile when the mouth is shut
  const upper = cy + 1.6 * smile * (1 - o) - 3.5 * o;                          // shut: a smile curve; open: a gentle arch
  const lower = cy + 3.8 * smile * (1 - o) + (1.5 + 24 * o) * 1.35;            // how far the lower lip drops
  return `M ${f(cx - half)} ${f(y0)} Q ${f(cx)} ${f(upper)} ${f(cx + half)} ${f(y0)} Q ${f(cx)} ${f(lower)} ${f(cx - half)} ${f(y0)} Z`;
}

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/** What her body is doing at time `t` seconds, for a state, her voice level and your voice level. Pure, so it can be tested and drawn without a browser. */
export function computePose(state: AvatarState, t: number, level: number, mic: number, blink = 1): Pose {
  const breathe = Math.sin(t * 1.6) * 1.1;
  const sway = Math.sin(t * 0.7) * 1.0;
  const talk = state === "speaking" ? clamp(level * 5, 0, 1) : 0;
  const p: Pose = { tilt: sway, lift: breathe, open: talk, wide: 0.5 + 0.5 * Math.sin(t * 9.3), lid: blink, gazeX: 0, gazeY: 0, browL: 0, browR: 0, smile: state === "speaking" ? 0.6 : 1 };
  if (state === "calling") { p.tilt = sway * 1.6; p.browL = p.browR = -1; }
  if (state === "listening") { p.tilt = -2.2 + sway * 0.8; p.browL = p.browR = -2; p.gazeX = Math.sin(t * 0.9) * 0.8; }
  if (state === "hearing") {
    const m = clamp(mic * 6, 0, 1);
    p.tilt = -3 + Math.sin(t * 5.5) * 1.4 * m; p.lift = breathe + Math.sin(t * 5.5) * 1.6 * m; p.browL = p.browR = -3; p.smile = 1;
  }
  if (state === "thinking") { p.tilt = 3 + sway * 0.5; p.gazeX = -3 + Math.sin(t * 0.8); p.gazeY = -3; p.browL = -4; p.browR = -1; p.smile = 0.4; }
  if (state === "speaking") { p.tilt = sway * 0.6 + Math.sin(t * 4.6) * 1.6 * talk; p.lift = breathe + Math.sin(t * 9) * 1.4 * talk; p.browL = -1.5 * talk; p.browR = -1.5 * talk; }
  if (state === "ended") { p.tilt = 0; p.smile = 1; p.browL = p.browR = 0; }
  return p;
}

const SKIN = "#E9B48E", SKIN_SHADE = "#D79C76", HAIR = "#2A1A16", BLAZER = "#1E4F5F", BLAZER_DARK = "#173C49";

export function NainaAvatar({ state, getLevel, getMic, previewPose, className }: {
  state: AvatarState;
  /** Loudness of her voice right now, 0..1. Without it, speaking uses a gentle stand-in motion. */
  getLevel?: () => number;
  /** Loudness of the caller's voice right now, 0..1. */
  getMic?: () => number;
  /** Draws one fixed pose (tests and screenshots) instead of animating. */
  previewPose?: Pose;
  className?: string;
}) {
  const head = useRef<SVGGElement>(null), hairBack = useRef<SVGGElement>(null), teeth = useRef<SVGRectElement>(null), clip = useRef<SVGPathElement>(null), body = useRef<SVGGElement>(null), mouth = useRef<SVGPathElement>(null), mouthIn = useRef<SVGPathElement>(null);
  const eyeL = useRef<SVGGElement>(null), eyeR = useRef<SVGGElement>(null), irisL = useRef<SVGGElement>(null), irisR = useRef<SVGGElement>(null);
  const browL = useRef<SVGPathElement>(null), browR = useRef<SVGPathElement>(null), dots = useRef<SVGGElement>(null);
  const stateRef = useRef(state), levelFn = useRef(getLevel), micFn = useRef(getMic);
  useEffect(() => { stateRef.current = state; levelFn.current = getLevel; micFn.current = getMic; });   // read by the loop, which never restarts

  useEffect(() => {
    const draw = (p: Pose, thinking: boolean) => {
      const ht = `translate(0 ${p.lift.toFixed(2)}) rotate(${p.tilt.toFixed(2)} 120 190)`;
      head.current?.setAttribute("transform", ht); hairBack.current?.setAttribute("transform", ht);
      body.current?.setAttribute("transform", `translate(0 ${(p.lift * 0.35).toFixed(2)})`);
      const d = mouthPath(p.open, p.wide, p.smile);
      mouth.current?.setAttribute("d", d); mouthIn.current?.setAttribute("d", d); clip.current?.setAttribute("d", d);
      teeth.current?.setAttribute("opacity", p.open > 0.22 ? "1" : "0");
      for (const e of [eyeL.current, eyeR.current]) e?.setAttribute("transform", `translate(0 110) scale(1 ${clamp(p.lid, 0.06, 1).toFixed(3)}) translate(0 -110)`);
      for (const i of [irisL.current, irisR.current]) i?.setAttribute("transform", `translate(${p.gazeX.toFixed(2)} ${p.gazeY.toFixed(2)})`);
      browL.current?.setAttribute("transform", `translate(0 ${p.browL.toFixed(2)})`);
      browR.current?.setAttribute("transform", `translate(0 ${p.browR.toFixed(2)})`);
      dots.current?.setAttribute("opacity", thinking ? "1" : "0");
    };
    if (previewPose) { draw(previewPose, state === "thinking"); return; }
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { draw(computePose(state, 0, 0, 0), state === "thinking"); return; }
    let raf = 0, level = 0, mic = 0, blinkAt = performance.now() + 2200, blinkFrom = -1;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = (now - t0) / 1000, st = stateRef.current;
      // Her voice: the real loudness when we have it, otherwise a soft stand-in so she still looks like she is talking.
      const raw = st === "speaking" ? (levelFn.current ? levelFn.current() : 0.12 + 0.1 * Math.sin(t * 7) * Math.sin(t * 2.3)) : 0;
      level += (raw - level) * (raw > level ? 0.6 : 0.3);   // opens fast, closes a little slower: like lips
      mic += ((micFn.current ? micFn.current() : 0) - mic) * 0.3;
      // A blink every 2.5 to 5.5 seconds, 150 ms long.
      let lid = 1;
      if (blinkFrom < 0 && now >= blinkAt) blinkFrom = now;
      if (blinkFrom >= 0) { const k = (now - blinkFrom) / 150; if (k >= 1) { blinkFrom = -1; blinkAt = now + 2500 + Math.random() * 3000; } else lid = Math.abs(k - 0.5) * 2; }
      draw(computePose(st, t, level, mic, lid), st === "thinking");
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [previewPose, state]);

  const init = previewPose ?? computePose(state, 0, 0, 0), cid = useId().replace(/:/g, "");
  const md = mouthPath(init.open, init.wide, init.smile);
  const eye = (cx: number, ref: React.RefObject<SVGGElement | null>, iris: React.RefObject<SVGGElement | null>) => (
    <g ref={ref}>
      <ellipse cx={cx} cy={110} rx={10.5} ry={8.2} fill="#fff" />
      <g ref={iris}><circle cx={cx} cy={110.5} r={5.4} fill="#4B2F24" /><circle cx={cx} cy={110.5} r={2.7} fill="#120A08" /><circle cx={cx + 1.8} cy={108.4} r={1.5} fill="#fff" /></g>
      <path d={`M ${cx - 11.5} 108 Q ${cx} 98.5 ${cx + 11.5} 108`} fill="none" stroke={HAIR} strokeWidth={2.4} strokeLinecap="round" />
    </g>
  );
  return (
    <svg viewBox="0 0 240 280" role="img" aria-label="Naina" className={className} style={{ overflow: "visible" }}>
      <ellipse cx="120" cy="268" rx="86" ry="9" fill="#000" opacity=".16" />
      <g ref={hairBack}>
        <path d="M 120 34 C 66 34 46 82 49 128 C 51 168 44 200 58 236 C 66 252 86 248 92 234 L 148 234 C 154 248 174 252 182 236 C 196 200 189 168 191 128 C 194 82 174 34 120 34 Z" fill={HAIR} />
      </g>
      <g ref={body}>
        <path d="M 14 282 C 18 238 50 216 92 208 L 148 208 C 190 216 222 238 226 282 Z" fill={BLAZER} />
        <path d="M 92 208 L 120 262 L 148 208 L 138 206 L 120 238 L 102 206 Z" fill={BLAZER_DARK} />
        <path d="M 100 207 L 120 250 L 140 207 Z" fill="#F8FAFC" />
        <path d="M 104 168 L 136 168 L 140 214 Q 120 228 100 214 Z" fill={SKIN_SHADE} />
        <circle cx="160" cy="238" r="3" fill="#E7C46A" /><path d="M 158 244 l 4 0 l -2 10 z" fill="#E7C46A" opacity=".0" />
      </g>
      <g ref={head}>
        <circle cx="72" cy="118" r="9.5" fill={SKIN} /><circle cx="168" cy="118" r="9.5" fill={SKIN} />
        <circle cx="72" cy="131" r="3.2" fill="#E7C46A" /><circle cx="168" cy="131" r="3.2" fill="#E7C46A" />
        <path d="M 72 108 C 72 70 94 52 120 52 C 146 52 168 70 168 108 C 168 148 148 178 120 178 C 92 178 72 148 72 108 Z" fill={SKIN} />
        <path d="M 70 102 C 64 64 92 38 124 40 C 154 42 174 66 170 102 C 160 80 140 66 116 66 C 96 68 80 82 70 102 Z" fill={HAIR} />
        <path d="M 96 52 C 110 44 134 44 146 54" fill="none" stroke="#5A3A30" strokeWidth="2" opacity=".5" strokeLinecap="round" />
        <circle cx="88" cy="140" r="9" fill="#F28B82" opacity=".32" /><circle cx="152" cy="140" r="9" fill="#F28B82" opacity=".32" />
        {eye(101, eyeL, irisL)}{eye(139, eyeR, irisR)}
        <path ref={browL} d="M 89 96 Q 101 89 114 94" fill="none" stroke={HAIR} strokeWidth="3.6" strokeLinecap="round" />
        <path ref={browR} d="M 126 94 Q 139 89 151 96" fill="none" stroke={HAIR} strokeWidth="3.6" strokeLinecap="round" />
        <path d="M 120 118 Q 125 131 119 135" fill="none" stroke={SKIN_SHADE} strokeWidth="2.2" strokeLinecap="round" />
        <path ref={mouth} d={md} fill="#8E2F3B" stroke="#8E2F3B" strokeWidth="2" strokeLinejoin="round" />
        <clipPath id={`mc${cid}`}><path ref={clip} d={md} /></clipPath>
        <path ref={mouthIn} d={md} fill="none" />
        <rect ref={teeth} x="100" y="146" width="40" height="7" rx="2" fill="#FBF7F2" opacity="0" clipPath={`url(#mc${cid})`} />
        <g ref={dots} opacity="0" fill="#fff"><circle cx="150" cy="22" r="3.4" opacity=".9"><animate attributeName="opacity" values=".25;1;.25" dur="1.2s" repeatCount="indefinite" /></circle><circle cx="163" cy="14" r="3.4"><animate attributeName="opacity" values=".25;1;.25" dur="1.2s" begin=".2s" repeatCount="indefinite" /></circle><circle cx="176" cy="22" r="3.4"><animate attributeName="opacity" values=".25;1;.25" dur="1.2s" begin=".4s" repeatCount="indefinite" /></circle></g>
      </g>
    </svg>
  );
}
