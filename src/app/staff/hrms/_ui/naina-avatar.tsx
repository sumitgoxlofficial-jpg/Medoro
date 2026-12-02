"use client";
import { useEffect, useId, useRef } from "react";

/**
 * Naina on a call: the Medoro HR koala, animated like a person on a video call. The artwork is a picture (`/naina/naina-koala.webp`), so the
 * life is added around it: she breathes and sways, tilts her head toward you while she listens (and nods with your voice), looks up with
 * thinking dots while she thinks, blinks (eyelids drawn over her eyes), and her mouth opens with the real loudness of her voice (a mouth and
 * tongue drawn over her smile), so the lips match what you hear. She bounces a little when she picks up.
 *
 * Animated by a requestAnimationFrame loop that writes straight to the elements (no React re-render 60 times a second). `getLevel` is the
 * loudness of her voice (0..1), `getMic` the loudness of yours; both are read every frame. With reduced motion set in the system she holds
 * still and only the state's pose and the mouth change.
 */
export type AvatarState = "calling" | "listening" | "hearing" | "thinking" | "speaking" | "ended";

export type Pose = {
  tilt: number;        // head tilt, degrees
  lift: number;        // vertical offset, px (breathing, nods)
  open: number;        // mouth opening 0..1
  wide: number;        // 0 = round "oo", 1 = wide "ee"
  lid: number;         // eye openness 0..1 (blink)
  gazeX: number; gazeY: number;   // where she looks (thinking looks up and away)
  browL: number; browR: number;   // eyebrow raise (up is negative)
  smile: number;       // resting smile 0..1
};

export const NAINA_IMAGE = "/naina/naina-koala.webp";
const AX_L = -151.6, AX_R = 132;   // the direction each arm points at rest (degrees), which is the way it stretches
const NAINA_SLEEVE = "/naina/naina-sleeve.webp", NAINA_FORE = "/naina/naina-fore.webp", NAINA_WAVE = "/naina/naina-wave.webp", NAINA_HAND = "/naina/naina-hand.webp", NAINA_BODY = "/naina/naina-body.webp", NAINA_ARM = "/naina/naina-arm.webp", NAINA_TAIL = "/naina/naina-tail.webp";
/** The artwork's coordinate space: the picture is cropped out of a larger one, so its box starts at (x, y). The eyes and mouth below are measured in this space. */
export const ART = { x: 189, y: 0, w: 1154, h: 1138 };
const EYES = [{ cx: 552, cy: 325, top: "#CB8D72", bottom: "#DD9876" }, { cx: 862, cy: 325, top: "#DD9560", bottom: "#EBA967" }];
const MOUTH = { cx: 706, cornerY: 445, bottomY: 476, half: 81 };

/**
 * The inside of her mouth as an SVG path, in the artwork's coordinates. Its top edge is her own smile line, so it grows out of the smile;
 * the lower edge drops with the opening. Wide for "ee", narrower for "oo". Empty when shut: her drawn smile shows as it is.
 */
export function mouthPath(open: number, wide: number): string {
  const o = Math.max(0, Math.min(1, open));
  if (o < 0.04) return "";
  const half = MOUTH.half - 22 * o * (1 - wide), c = MOUTH.cx, y = MOUTH.cornerY, f = (n: number) => n.toFixed(1);
  const up = 2 * MOUTH.bottomY - MOUTH.cornerY;            // control point that reproduces her smile curve
  const down = up + 2 * (4 + 38 * o);                       // the lower lip drops
  return `M ${f(c - half)} ${y} Q ${c} ${up} ${f(c + half)} ${y} Q ${c} ${f(down)} ${f(c - half)} ${y} Z`;
}

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/** What her body is doing at time `t` seconds, for a state, her voice level and your voice level. Pure, so it can be tested and drawn without a browser. */
export function computePose(state: AvatarState, t: number, level: number, mic: number, blink = 1): Pose {
  const breathe = Math.sin(t * 1.9) * 2.2;
  const sway = Math.sin(t * 0.8) * 2.2 + Math.sin(t * 1.9 + 1) * 0.8;
  const talk = state === "speaking" ? clamp(level * 5, 0, 1) : 0;
  const p: Pose = { tilt: sway, lift: breathe, open: talk, wide: 0.5 + 0.5 * Math.sin(t * 9.3), lid: blink, gazeX: 0, gazeY: 0, browL: 0, browR: 0, smile: state === "speaking" ? 0.6 : 1 };
  if (state === "calling") { p.tilt = sway * 1.6; p.browL = p.browR = -1; }
  if (state === "listening") { p.tilt = -2.2 + sway * 0.8; p.browL = p.browR = -2; p.gazeX = Math.sin(t * 0.9) * 0.8; }
  if (state === "hearing") {
    const m = clamp(mic * 6, 0, 1);
    p.tilt = -3.5 + Math.sin(t * 5.5) * 2.2 * m; p.lift = breathe + Math.sin(t * 5.5) * 2.6 * m; p.browL = p.browR = -3; p.smile = 1;
  }
  if (state === "thinking") { p.tilt = 3 + sway * 0.5; p.gazeX = -3 + Math.sin(t * 0.8); p.gazeY = -3; p.browL = -4; p.browR = -1; p.smile = 0.4; }
  if (state === "speaking") { p.tilt = sway * 0.8 + Math.sin(t * 3.4) * 2.6 * (0.45 + talk); p.lift = breathe + Math.sin(t * 6.8) * 2.4 * (0.4 + talk); p.browL = -1.5 * talk; p.browR = -1.5 * talk; }
  if (state === "ended") { p.tilt = 0; p.smile = 1; p.browL = p.browR = 0; }
  return p;
}

/**
 * Her arms and tail, for what is happening in the call. They follow the scene and move like real limbs: each arm turns at the shoulder (and the elbow and wrist on the left),
 * stretching a little like a cartoon arm when it has to reach across her chest. Angles are in degrees (clockwise is positive); `armK` and `rk` stretch the left and right arm.
 * Gestures: she does a Namaste (both palms together at her chest, she bows a little for thanks), waves bye-bye (and hello, and when the phone rings), claps, opens her arms
 * to welcome you, shrugs, puts a hand to her heart when caring or sorry, a hand to her chin when thinking, talks with her hands while she explains, and droops when sad.
 */
export type Limbs = { arm: number; armK: number; fore: number; wrist: number; rarm: number; rk: number; hand: number; tail: number; bow: number };
const REST: Limbs = { arm: 0, armK: 1, fore: 0, wrist: 0, rarm: 0, rk: 1, hand: 0, tail: 0, bow: 0 };
const NAMASTE: Partial<Limbs> = { arm: -182.5, armK: 1.7, fore: -0.3, wrist: -144.3, rarm: 24.8, rk: 1.6, hand: 24.2 };
export const GESTURES: { [k: string]: Partial<Limbs> } = {
  namaste: NAMASTE, thanks: { ...NAMASTE, bow: 1 }, clap: NAMASTE,
  bye: { arm: 23.6, armK: 1.3, fore: 0.4, wrist: -4.7 },
  welcome: { arm: -12.5, armK: 1, fore: -4.9, wrist: -40.5 },
  shrug: { arm: -49.2, armK: 1.1, fore: -16.1, wrist: 29.9 },
  think: { rarm: 66.9, rk: 1.1, hand: 8.2 },
  heart: { rarm: 26.7, rk: 1.5, hand: 22.5 },
};
/** Where her limbs are heading (`pose`, which her body follows with a spring) and the quick back-and-forth on top of it (`osc`, applied at once so a wave stays crisp). */
export function limbParts(state: AvatarState, emotion: Emotion, t: number, talk = 0): { pose: Limbs; osc: Limbs } {
  const pose: Limbs = { ...REST }, osc: Limbs = { ...REST, armK: 0, rk: 0 };
  const party = emotion === "happy" || emotion === "laugh" || emotion === "excited" || emotion === "dance" || emotion === "celebrate" || emotion === "love" || emotion === "proud";
  const down = emotion === "sad" || emotion === "sorry" || emotion === "cry" || emotion === "sleepy";
  const warm = emotion === "caring" || emotion === "sorry" || emotion === "love" || emotion === "shy";
  // alive even when still
  osc.arm = Math.sin(t * 1.3) * 2 + Math.sin(t * 0.6 + 1) * 1.4; osc.fore = Math.sin(t * 1.1 + 0.6) * 2.4; osc.wrist = Math.sin(t * 1.7 + 1.2) * 3; osc.rarm = Math.sin(t * 1.2 + 2) * 1.6; osc.hand = Math.sin(t * 1.1 + 1.7) * 1.8;
  osc.tail = Math.sin(t * 1.4) * 3 + Math.sin(t * 0.7 + 2) * 2;
  const wave = (k: number) => { const f = 7.5; osc.fore += Math.sin(t * f) * 24 * k; osc.wrist += Math.sin(t * f - 1.3) * 16 * k; osc.arm += Math.sin(t * f - 0.5) * 3 * k; };   // the forearm swings, the hand follows a beat later
  const hold = emotion === "namaste" || emotion === "thanks" || emotion === "clap" || emotion === "welcome" || emotion === "shrug";
  if (state === "speaking" && !hold) {                                               // explaining: the two hands take turns
    osc.arm += Math.sin(t * 2.6) * (2 + 4 * talk); osc.fore += Math.sin(t * 2.6 - 0.7) * (3 + 8 * talk); osc.wrist += Math.sin(t * 2.6 - 1.4) * (2 + 6 * talk);
    pose.hand = 5; pose.rarm = 6; osc.rarm += Math.sin(t * 3.1 + 2) * (3 + 7 * talk); osc.hand += Math.sin(t * 3.1 + 2) * (5 + 9 * talk) + Math.sin(t * 5.3) * 3 * talk; osc.tail += Math.sin(t * 3) * 3;
  } else if (state === "thinking") Object.assign(pose, GESTURES.think);              // a hand toward her chin
  else if (state === "hearing") { osc.arm += Math.sin(t * 3.2) * 2; pose.hand = 2; }
  if (state === "calling" || state === "ended" || emotion === "wave" || emotion === "bye") { Object.assign(pose, GESTURES.bye); wave(1); }       // the phone rings, a greeting, or goodbye
  else if (party) { Object.assign(pose, GESTURES.bye); wave(0.75); pose.hand = 4; osc.hand += Math.sin(t * 7 + Math.PI) * 12; osc.rarm += Math.sin(t * 7 + Math.PI) * 6; osc.tail = Math.sin(t * 8) * 4; }
  if (warm && state !== "calling") Object.assign(pose, GESTURES.heart);              // a hand to her heart
  if (emotion === "namaste" || emotion === "thanks") Object.assign(pose, GESTURES[emotion]);
  else if (emotion === "clap") { Object.assign(pose, NAMASTE); osc.arm += Math.sin(t * 11) * 5; osc.rarm -= Math.sin(t * 11) * 4; }
  else if (emotion === "welcome" || emotion === "shrug") Object.assign(pose, GESTURES[emotion]);
  if (down) Object.assign(pose, { arm: 4, fore: 6, wrist: 8, rarm: -6, hand: -3, bow: 0.2 });   // everything droops
  return { pose, osc };
}
/** The pose and the quick motion together: where her limbs are at time `t`. */
export function limbPose(state: AvatarState, emotion: Emotion, t: number, talk = 0): Limbs {
  const { pose, osc } = limbParts(state, emotion, t, talk);
  return Object.fromEntries((Object.keys(pose) as (keyof Limbs)[]).map((k) => [k, pose[k] + osc[k]])) as Limbs;
}

/**
 * How she feels. Each emotion is a body motion (dancing, hopping, shaking with laughter, drooping, startling...), the eyes (open, shut with a
 * happy "^ ^", heavy, a wink), a mouth shape, a blush and a few little effects (hearts, confetti, notes, tears...). `neutral` is plain
 * listening or talking.
 */
export const EMOTIONS = ["neutral", "happy", "laugh", "excited", "dance", "celebrate", "love", "kiss", "caring", "proud", "wave", "wink", "silly", "shy", "surprised", "confused", "serious", "whistle", "sad", "sorry", "cry", "sleepy", "namaste", "bye", "thanks", "clap", "welcome", "shrug"] as const;
export type Emotion = (typeof EMOTIONS)[number];
export type Effect = "hearts" | "sparkles" | "confetti" | "notes" | "tear" | "tears" | "sweat" | "bang" | "question" | "zzz";
/** Her mouth: her own drawn smile, or one drawn over it. */
export const MOUTHS = ["smile", "grin", "open", "frown", "wobble", "oh", "kiss", "smirk", "tongue", "yawn", "flat", "whistle"] as const;
export type MouthShape = (typeof MOUTHS)[number];
export type Expr = {
  x: number; y: number; rot: number; sx: number; sy: number;     // body: px, px, degrees, scale
  shut: number;                                                    // both eyes closed 0..1 (1 = shut)
  wink: number;                                                    // her right eye alone, 0..1
  eyes: "open" | "happy" | "soft";                                 // shut + happy = a "^ ^" smile; soft = heavy-lidded
  shape: MouthShape; amt: number;                                  // the mouth and how much of it (0..1)
  open: number; wide: number;                                      // for "open" and "tongue": how far open, and wide ("ee") or round ("oo")
  blush: number;                                                   // 0..1
  effects: Effect[];
};
const NUMERIC = ["x", "y", "rot", "sx", "sy", "shut", "wink", "amt", "open", "wide", "blush"] as const;

/** Her expression for an emotion at time `t` seconds since it began. Pure. */
export function expressionFor(emotion: Emotion, t: number): Expr {
  const e: Expr = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, shut: 0, wink: 0, eyes: "open", shape: "smile", amt: 0, open: 0, wide: 1, blush: 0, effects: [] };
  const hop = (f: number, h: number) => -Math.abs(Math.sin(t * f)) * h;
  const joy = () => { e.shut = 1; e.eyes = "happy"; };
  switch (emotion) {
    case "happy": e.y = hop(5, 7); e.rot = Math.sin(t * 2.5) * 2; joy(); e.shape = "open"; e.open = 0.32; e.blush = 0.4; e.effects = ["sparkles"]; break;
    case "laugh": e.y = Math.sin(t * 22) * 3; e.rot = Math.sin(t * 11) * 2.5; joy(); e.shape = "open"; e.open = 0.6 + 0.4 * Math.abs(Math.sin(t * 9)); e.blush = 0.5; break;
    case "excited": e.y = hop(6, 30); e.sx = 1 - 0.02 * Math.cos(t * 12); e.sy = 1 + 0.03 * Math.cos(t * 12); e.shape = "open"; e.open = 0.55; e.blush = 0.3; e.effects = ["sparkles"]; break;
    case "dance": e.x = Math.sin(t * 3.2) * 40; e.rot = Math.sin(t * 3.2) * 9; e.y = hop(6.4, 16); e.sx = 1 + 0.03 * Math.cos(t * 6.4); joy(); e.shape = "open"; e.open = 0.4; e.blush = 0.4; e.effects = ["notes", "sparkles"]; break;
    case "celebrate": e.x = Math.sin(t * 2.6) * 26; e.rot = Math.sin(t * 5.2) * 8; e.y = hop(5.2, 26); joy(); e.shape = "open"; e.open = 0.55; e.blush = 0.5; e.effects = ["confetti", "sparkles"]; break;
    case "love": e.rot = Math.sin(t * 1.6) * 3.5; e.y = Math.sin(t * 2) * 3; joy(); e.shape = "grin"; e.amt = 0.6; e.blush = 0.8; e.effects = ["hearts"]; break;
    case "kiss": e.rot = Math.sin(t * 2) * 3; e.shut = 0.8; e.eyes = "happy"; e.shape = "kiss"; e.amt = 1; e.blush = 0.8; e.effects = ["hearts"]; break;
    case "caring": e.rot = -4 + Math.sin(t * 1.2); e.shut = 0.3; e.eyes = "soft"; e.shape = "grin"; e.amt = 0.35; e.blush = 0.3; e.effects = ["hearts"]; break;
    case "proud": e.y = -6; e.sy = 1.03; joy(); e.shape = "grin"; e.amt = 0.5; e.blush = 0.3; e.effects = ["sparkles"]; break;
    case "wave": e.rot = Math.sin(t * 9) * 5; e.y = hop(4.5, 8); joy(); e.shape = "open"; e.open = 0.3; e.blush = 0.3; break;
    case "wink": e.rot = 3 + Math.sin(t * 2); e.wink = t < 0.15 ? t / 0.15 : 1; e.shape = "smirk"; e.amt = 0.8; e.blush = 0.3; e.effects = ["sparkles"]; break;
    case "silly": e.rot = Math.sin(t * 4) * 5; e.y = hop(4, 6); e.shut = 0; e.wink = 1; e.shape = "tongue"; e.open = 0.35; e.blush = 0.4; break;
    case "shy": e.rot = -5 + Math.sin(t * 3) * 1.5; e.x = -8; e.shut = 0.25; e.eyes = "soft"; e.shape = "smirk"; e.amt = 0.6; e.blush = 1; break;
    case "surprised": { const k = Math.max(0, 1 - t / 0.5); e.y = -22 * k; e.sx = 1 + 0.07 * k; e.sy = 1 + 0.07 * k; e.shape = "oh"; e.amt = 0.8; e.effects = ["bang"]; break; }
    case "confused": e.rot = Math.sin(t * 2.4) * 6; e.x = Math.sin(t * 2.4) * 8; e.shape = "flat"; e.amt = 1; e.effects = ["question"]; break;
    case "serious": e.shape = "flat"; e.amt = 1; e.shut = 0.15; e.eyes = "soft"; break;
    case "whistle": e.rot = Math.sin(t * 3) * 3; e.y = hop(3, 5); e.shape = "whistle"; e.amt = 1; e.effects = ["notes"]; break;
    case "sad": e.y = 12; e.sy = 0.97; e.rot = -2 + Math.sin(t * 1.4); e.shut = 0.45; e.eyes = "soft"; e.shape = "frown"; e.amt = 0.8; e.effects = ["tear"]; break;
    case "sorry": e.y = 8 + Math.sin(t * 2) * 2; e.x = Math.sin(t * 8) * 2.5; e.rot = Math.sin(t * 2) * 2; e.shut = 0.35; e.eyes = "soft"; e.shape = "wobble"; e.amt = 0.5; e.effects = ["sweat"]; break;
    case "cry": e.y = 10 + Math.sin(t * 18) * 1.5; e.rot = Math.sin(t * 1.6) * 2; e.shut = 0.55; e.eyes = "soft"; e.shape = "wobble"; e.amt = 1; e.effects = ["tears"]; break;
    case "sleepy": e.y = 8 + Math.sin(t * 1.1) * 5; e.rot = 3 + Math.sin(t * 1.1) * 2; e.shut = 0.65; e.eyes = "soft"; e.shape = "yawn"; e.amt = 0.3 + 0.7 * Math.max(0, Math.sin(t * 0.9)); e.effects = ["zzz"]; break;
    case "namaste": e.rot = 1.5 * Math.sin(t * 1.2); e.shut = 0.4; e.eyes = "soft"; e.shape = "grin"; e.amt = 0.5; e.blush = 0.45; break;
    case "thanks": e.rot = 0; joy(); e.shape = "grin"; e.amt = 0.6; e.blush = 0.55; e.effects = ["hearts"]; break;
    case "bye": e.rot = Math.sin(t * 3) * 3; e.y = hop(3.5, 5); joy(); e.shape = "open"; e.open = 0.3; e.blush = 0.35; break;
    case "clap": e.y = hop(10, 4); joy(); e.shape = "open"; e.open = 0.5; e.blush = 0.4; e.effects = ["sparkles"]; break;
    case "welcome": e.rot = Math.sin(t * 1.6) * 2; e.shape = "grin"; e.amt = 0.65; e.blush = 0.35; break;
    case "shrug": e.rot = Math.sin(t * 2) * 4; e.y = 4; e.shape = "smirk"; e.amt = 0.5; e.effects = ["question"]; break;
    default: break;
  }
  return e;
}

/** Eases from one expression to the next over a short time, so a change of feeling is never a jump. */
export function blendExpr(from: Expr, to: Expr, k: number): Expr {
  const c = clamp(k, 0, 1), out: Expr = { ...to };
  for (const f of NUMERIC) out[f] = from[f] + (to[f] - from[f]) * c;
  return out;
}

/** What to draw for a mouth, in the artwork's coordinates. `fill` is the dark inside of an open mouth, `line` a curve for a closed one; `cover` hides her drawn smile first. */
export type MouthArt = { fill: string; line: string; cover: boolean; tongue: boolean; tongueOut: boolean };
const ellipsePath = (cx: number, cy: number, rx: number, ry: number) => `M ${(cx - rx).toFixed(1)} ${cy.toFixed(1)} A ${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(cx + rx).toFixed(1)} ${cy.toFixed(1)} A ${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(cx - rx).toFixed(1)} ${cy.toFixed(1)} Z`;
export function mouthArt(shape: MouthShape, amt: number, open: number, wide: number, t = 0): MouthArt {
  const k = clamp(amt, 0, 1), c = MOUTH.cx, f = (n: number) => n.toFixed(1), none: MouthArt = { fill: "", line: "", cover: false, tongue: false, tongueOut: false };
  switch (shape) {
    case "open": { const d = mouthPath(open, wide); return d ? { ...none, fill: d, tongue: open > 0.3 } : none; }
    case "tongue": { const d = mouthPath(open, wide); return { ...none, fill: d, tongueOut: true }; }
    case "grin": return k < 0.04 ? none : { ...none, cover: true, line: `M ${c - 82} 436 Q ${c} ${f(466 + 40 * k)} ${c + 82} 436` };
    case "frown": return { ...none, cover: true, line: `M ${c - 66} 486 Q ${c} ${f(470 - 36 * k)} ${c + 66} 486` };
    case "wobble": { const w = 3 + 4 * k * Math.sin(t * 16); return { ...none, cover: true, line: `M ${c - 72} 482 Q ${c - 54} ${f(462 + w)} ${c - 36} 482 T ${c} 482 T ${c + 36} 482 T ${c + 72} 482` }; }
    case "oh": return { ...none, cover: true, fill: ellipsePath(c, 472, 22 + 6 * k, 12 + 30 * k) };
    case "kiss": return { ...none, cover: true, fill: ellipsePath(c, 470, 14 + 3 * k, 12 + 3 * k) };
    case "smirk": return { ...none, cover: true, line: `M ${c - 56} ${f(468 - 2 * k)} Q ${c + 8} ${f(482 + 4 * k)} ${c + 76} ${f(440 - 6 * k)}` };
    case "yawn": return { ...none, cover: true, fill: ellipsePath(c, 480, 28 + 18 * k, 14 + 44 * k), tongue: k > 0.5 };
    case "flat": return { ...none, cover: true, line: `M ${c - 52} 464 L ${c + 52} 464` };
    case "whistle": return { ...none, cover: true, fill: ellipsePath(c, 468, 11, 11) };
    default: return none;
  }
}

const HEART = "M 0 -6 C -10 -22 -34 -4 0 24 C 34 -4 10 -22 0 -6 Z", STAR = "M 0 -18 L 4 -5 L 18 0 L 4 5 L 0 18 L -4 5 L -18 0 L -4 -5 Z", DROP = "M 0 -16 C 11 2 13 13 0 17 C -13 13 -11 2 0 -16 Z";
const CONFETTI = ["#FF6B8B", "#FFC83D", "#4ADE80", "#60A5FA", "#A78BFA", "#FB923C"];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const FX_NAMES = ["hearts", "sparkles", "confetti", "notes", "tear", "tears", "sweat", "bang", "question", "zzz"] as const;

export function NainaAvatar({ state, emotion = "neutral", getLevel, getBright, getMic, previewPose, previewTime, className }: {
  state: AvatarState;
  /** How she feels right now: dancing, laughing, sad, kissing... It blends in over a quarter of a second and out again when it changes. */
  emotion?: Emotion;
  /** Loudness of her voice right now, 0..1. Without it, speaking uses a gentle stand-in so she still looks like she is talking. */
  getLevel?: () => number;
  /** How bright her voice sounds right now, 0..1 (hissy "ee"/"s" sounds high, round "oo" low): it shapes the mouth wide or round. */
  getBright?: () => number;
  /** Loudness of the caller's voice right now, 0..1. */
  getMic?: () => number;
  /** Draws one fixed moment (tests and screenshots) instead of animating: this pose, `previewTime` seconds into the emotion. */
  previewPose?: Pose;
  previewTime?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const wrap = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null);
  const stateRef = useRef(state), emotionRef = useRef(emotion), levelFn = useRef(getLevel), brightFn = useRef(getBright), micFn = useRef(getMic);
  useEffect(() => { stateRef.current = state; emotionRef.current = emotion; levelFn.current = getLevel; brightFn.current = getBright; micFn.current = getMic; });   // read by the loop, which never restarts

  const still = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    const sv = svg.current;
    if (!sv) return;
    const one = (id: string) => sv.querySelector<SVGElement>(`[data-p="${id}"]`);
    const all = (k: string) => Array.from(sv.querySelectorAll<SVGElement>(`[data-fx="${k}"]`));
    const shadow = wrap.current?.querySelector<HTMLElement>('[data-p="shadow"]');
    const armEl = wrap.current?.querySelector<HTMLElement>('[data-p="arm"]'), handEl = wrap.current?.querySelector<HTMLElement>('[data-p="hand"]'), foreEl = wrap.current?.querySelector<HTMLElement>('[data-p="fore"]'), rarmEl = wrap.current?.querySelector<HTMLElement>('[data-p="rarm"]'), wristEl = wrap.current?.querySelector<HTMLElement>('[data-p="wrist"]'), tailEl = wrap.current?.querySelector<HTMLElement>('[data-p="tail"]');
    const mouth = one("mouth"), line = one("line"), cover = one("cover"), tongue = one("tongue"), tongueOut = one("tongueout"), clip = one("clip"), dots = one("dots");
    const lids = [one("lidL"), one("lidR")], lashes = [one("lashL"), one("lashR")], blush = [one("blushL"), one("blushR")];
    const F: { [k: string]: SVGElement[] } = Object.fromEntries(FX_NAMES.map((k) => [k, all(k)]));
    const put = (el: SVGElement | undefined, x: number, y: number, sc: number, op: number, rot = 0) => {
      if (!el) return;
      el.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${sc.toFixed(3)})`);
      el.setAttribute("opacity", clamp(op, 0, 1).toFixed(2));
    };
    const drawFx = (ex: Expr, t: number) => {
      const on = (k: Effect) => ex.effects.includes(k), ph = (i: number, n: number, sp: number) => (t * sp + i / n) % 1, hide = (k: string) => F[k].forEach((el) => el.setAttribute("opacity", "0"));
      if (on("hearts")) F.hearts.forEach((el, i) => { const q = ph(i, 5, 0.32); put(el, 560 + i * 70 + Math.sin(q * 8 + i) * 26, 400 - q * 330, 0.6 + 0.5 * Math.sin(q * Math.PI), Math.sin(q * Math.PI)); }); else hide("hearts");
      if (on("sparkles")) F.sparkles.forEach((el, i) => { const pos = [[330, 150], [1080, 170], [260, 430], [1130, 400], [700, 40], [480, 70]][i]; const k = Math.abs(Math.sin(t * 3 + i * 1.3)); put(el, pos[0], pos[1], 0.4 + 0.7 * k, k, t * 40 + i * 30); }); else hide("sparkles");
      if (on("confetti")) F.confetti.forEach((el, i) => { const q = (t * 0.55 + i * 0.173) % 1; put(el, 150 + ((i * 83) % 1100) + Math.sin(q * 9 + i) * 24, -40 + q * 1040, 1, q > 0.9 ? (1 - q) * 10 : 1, t * 200 + i * 40); }); else hide("confetti");
      if (on("notes")) F.notes.forEach((el, i) => { const q = ph(i, 3, 0.35); put(el, 1120 + i * 28 + Math.sin(q * 6 + i) * 14, 330 - q * 280, 1, Math.sin(q * Math.PI), Math.sin(q * 6) * 14); }); else hide("notes");
      const cry = on("tears");
      if (on("tear") || cry) F.tear.forEach((el, i) => { const q = (t * (cry ? 1.1 : 0.7) + i * 0.4) % 1; put(el, 520, 365 + q * 150, 1, q < 0.85 ? 1 : (1 - q) * 6); }); else hide("tear");
      if (cry) F.tears.forEach((el, i) => { const q = (t * 1.1 + 0.2 + i * 0.4) % 1; put(el, 895, 365 + q * 150, 1, q < 0.85 ? 1 : (1 - q) * 6); }); else hide("tears");
      if (on("sweat")) put(F.sweat[0], 1030, 190 + Math.sin(t * 3) * 6, 1.1, 1); else hide("sweat");
      if (on("bang")) { const k = Math.min(1, t / 0.25); put(F.bang[0], 1080, 150, 0.4 + 0.6 * k, k); } else hide("bang");
      if (on("question")) put(F.question[0], 1090, 130 + Math.sin(t * 3) * 6, 1, 1, Math.sin(t * 2.4) * 10); else hide("question");
      if (on("zzz")) F.zzz.forEach((el, i) => { const q = ph(i, 3, 0.3); put(el, 1000 + i * 30 + q * 40, 250 - q * 200, 0.7 + i * 0.25, Math.sin(q * Math.PI)); }); else hide("zzz");
    };
    type Body = { x: number; y: number; rot: number; sx: number; sy: number };
    // Where her body should be for a pose and an expression: sideways, up, tilt and squash-and-stretch (the mouth opening stretches her a little).
    const bodyFor = (p: Pose, ex: Expr, extraY = 0): Body => { const breath = 1 + Math.sin(p.lift) * 0.003, squash = 1 + 0.03 * p.open; return { x: ex.x, y: p.lift * 2.2 + ex.y + extraY, rot: p.tilt * 1.15 + ex.rot, sx: breath * (2 - squash) * ex.sx, sy: breath * squash * ex.sy }; };
    const draw = (p: Pose, ex: Expr, b: Body, thinking: boolean, t: number, limbs: Limbs = REST) => {
      // She stands on the floor: her feet never leave it. A hop becomes a stretch up from the feet, a sink becomes a knee-bend squash, a slide becomes a lean.
      const sy = b.sy * (1 - clamp(b.y, -45, 45) * 0.0034) * (1 - 0.06 * limbs.bow), lean = -clamp(b.x, -14, 14) * 0.2;
      body.current?.style.setProperty("transform", `rotate(${b.rot.toFixed(2)}deg) skewX(${lean.toFixed(2)}deg) scale(${b.sx.toFixed(4)}, ${sy.toFixed(4)})`);
      // each arm: turn at the shoulder, after stretching along its own length (so it can reach across her chest); the elbow and wrist turn inside that
      armEl?.style.setProperty("transform", `rotate(${limbs.arm.toFixed(2)}deg) rotate(${AX_L}deg) scale(${limbs.armK.toFixed(3)}, 1) rotate(${-AX_L}deg)`);
      foreEl?.style.setProperty("transform", `rotate(${limbs.fore.toFixed(2)}deg)`); wristEl?.style.setProperty("transform", `rotate(${limbs.wrist.toFixed(2)}deg)`);
      rarmEl?.style.setProperty("transform", `rotate(${limbs.rarm.toFixed(2)}deg) rotate(${AX_R}deg) scale(${limbs.rk.toFixed(3)}, 1) rotate(${-AX_R}deg)`);
      handEl?.style.setProperty("transform", `rotate(${limbs.hand.toFixed(2)}deg)`);
      tailEl?.style.setProperty("transform", `rotate(${limbs.tail.toFixed(2)}deg)`);
      shadow?.style.setProperty("transform", `scaleX(${clamp(0.96 + (b.sx - 1) * 1.5 + (sy - 1) * -0.5, 0.85, 1.12).toFixed(3)})`);
      // The mouth: her voice moves it when she talks; otherwise the emotion's own mouth is drawn over her smile (a grin, a frown, a kiss...).
      const talking = stateRef.current === "speaking" || (previewPose !== undefined && p.open > 0);
      const art = talking ? mouthArt("open", 1, Math.max(p.open, ex.shape === "open" ? ex.open * 0.35 : 0), ex.shape === "open" ? ex.wide : p.wide, t) : mouthArt(ex.shape, ex.amt, ex.open, ex.wide, t);
      mouth?.setAttribute("d", art.fill); clip?.setAttribute("d", art.fill);
      mouth?.setAttribute("opacity", art.fill ? "1" : "0");
      line?.setAttribute("d", art.line || "M 0 0"); line?.setAttribute("opacity", art.line ? "1" : "0");
      cover?.setAttribute("opacity", art.cover ? "1" : "0");
      tongue?.setAttribute("opacity", art.tongue ? "1" : "0");
      tongue?.setAttribute("cy", String(MOUTH.bottomY + 14 + 24 * (talking ? p.open : ex.open)));
      tongueOut?.setAttribute("opacity", art.tongueOut && !talking ? "1" : "0");
      // The eyes: a blink, or the emotion's own (shut with a "^ ^" arc for joy, heavy-lidded for sadness and sleep, one eye for a wink).
      const base = Math.max(1 - clamp(p.lid, 0, 1), ex.shut);
      [0, 1].forEach((i) => {
        const e = EYES[i], shut = i === 1 ? Math.max(base, ex.wink) : base, h = shut * 150, y = e.cy - 70 + h, happyArc = (ex.eyes === "happy" && ex.shut > 0.6) || (i === 1 && ex.wink > 0.6);
        lids[i]?.setAttribute("height", h.toFixed(1)); lashes[i]?.setAttribute("opacity", shut > 0.25 ? "1" : "0");
        lashes[i]?.setAttribute("d", happyArc ? `M ${e.cx - 60} ${e.cy + 14} Q ${e.cx} ${e.cy - 52} ${e.cx + 60} ${e.cy + 14}` : `M ${e.cx - 62} ${y.toFixed(1)} Q ${e.cx} ${(y + 16).toFixed(1)} ${e.cx + 62} ${y.toFixed(1)}`);
        blush[i]?.setAttribute("opacity", (0.55 * ex.blush).toFixed(2));
      });
      dots?.setAttribute("opacity", thinking ? "1" : "0");
      drawFx(ex, t);
    };
    if (previewPose) { const ex = expressionFor(emotion, previewTime ?? 1); draw(previewPose, ex, bodyFor(previewPose, ex), state === "thinking", previewTime ?? 1, limbPose(state, emotion, previewTime ?? 1, previewPose.open)); return; }
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { const p0 = computePose(state, 0, 0, 0), ex = expressionFor(emotion, 0.6); draw(p0, ex, bodyFor(p0, ex), state === "thinking", 0.6, REST); return; }
    // Her body is a set of springs: it follows what she is doing with a little overshoot and settles, like a real body, instead of snapping.
    type Spring = { v: number; d: number };
    const sp = { x: { v: 0, d: 0 }, y: { v: 0, d: 0 }, rot: { v: 0, d: 0 }, sx: { v: 1, d: 0 }, sy: { v: 1, d: 0 }, arm: { v: 0, d: 0 }, armK: { v: 1, d: 0 }, fore: { v: 0, d: 0 }, wrist: { v: 0, d: 0 }, rarm: { v: 0, d: 0 }, rk: { v: 1, d: 0 }, hand: { v: 0, d: 0 }, tail: { v: 0, d: 0 }, bow: { v: 0, d: 0 } };
    const step = (s: Spring, target: number, dt: number) => {
      const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
      for (let i = 0; i < n; i++) { s.d += (170 * (target - s.v) - 15.5 * s.d) * h; s.v += s.d * h; }
      return s.v;
    };
    const limbStep = (sg: Spring, target: number, dt: number) => { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { sg.d += (95 * (target - sg.v) - 17 * sg.d) * h; sg.v += sg.d * h; } return sg.v; };
    const now0 = performance.now();
    let raf = 0, level = 0, mic = 0, bright = 0.5, prevRaw = 0, lastBeat = 0, last = stateRef.current, bounceFrom = -1, prev = now0;
    let blinkAt = now0 + 2200, blinkFrom = -1, blinkMs = 150, again = false;
    let wiggleFrom = -1, wiggleAt = now0 + 3500, lookAt = now0 + 3500, lookFrom = -1, lookDir = 1, nodAt = now0 + 3500, nodFrom = -1;
    let emo: Emotion = emotionRef.current, emoAt = now0, from = expressionFor("neutral", 0), shown = from;
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000)); prev = now;
      const t = (now - now0) / 1000, st = stateRef.current;
      if (last === "calling" && st !== "calling" && st !== "ended") bounceFrom = now;            // she picks up: a happy little bounce
      last = st;
      if (emotionRef.current !== emo) { from = shown; emo = emotionRef.current; emoAt = now; }    // a new feeling: ease into it
      const te = (now - emoAt) / 1000, ex = blendExpr(from, expressionFor(emo, te), te / 0.25);
      shown = ex;
      // Her voice: the real loudness when we have it, otherwise a soft stand-in so she still looks like she is talking.
      const raw = st === "speaking" ? (levelFn.current ? levelFn.current() : 0.12 + 0.1 * Math.sin(t * 7) * Math.sin(t * 2.3)) : 0;
      level += (raw - level) * (1 - Math.exp(-dt * (raw > level ? 45 : 20)));   // opens fast, closes a little slower: like lips
      mic += ((micFn.current ? micFn.current() : 0) - mic) * (1 - Math.exp(-dt * 18));
      const bRaw = st === "speaking" ? (brightFn.current ? brightFn.current() : 0.5 + 0.5 * Math.sin(t * 9.3)) : 0.5;
      bright += (bRaw - bright) * (1 - Math.exp(-dt * 25));
      // Syllable beats: when her voice swells, her head and body give a small push, the way people nod along with their own words.
      if (st === "speaking") { if (raw - prevRaw > 0.03 && now - lastBeat > 170) { lastBeat = now; sp.y.d += 110; sp.rot.d += (Math.random() - 0.5) * 40; sp.x.d += (Math.random() - 0.5) * 60; sp.sy.d += 0.5; sp.sx.d -= 0.22; sp.arm.d += (Math.random() - 0.4) * 40; sp.hand.d += (Math.random() - 0.3) * 60; sp.rarm.d += (Math.random() - 0.4) * 40; sp.tail.d += (Math.random() - 0.5) * 90; } }
      prevRaw = raw;
      // A blink every 2.5 to 5.5 seconds, sometimes two in a row.
      let lid = 1;
      if (blinkFrom < 0 && now >= blinkAt) { blinkFrom = now; blinkMs = 130 + Math.random() * 50; }
      if (blinkFrom >= 0) { const k = (now - blinkFrom) / blinkMs; if (k >= 1) { blinkFrom = -1; if (!again && Math.random() < 0.18) { again = true; blinkAt = now + 190; } else { again = false; blinkAt = now + 2500 + Math.random() * 3000; } } else lid = Math.abs(k - 0.5) * 2; }
      // Idle life: a slow wander, now and then a glance to one side, little nods while she listens.
      const calm = emo === "neutral" ? 1 : 0.35, attentive = st === "listening" || st === "hearing" || st === "calling";
      const wx = (Math.sin(t * 0.5) * 6 + Math.sin(t * 1.1 + 1.3) * 2.6) * (0.4 + 0.6 * calm), wr = (Math.sin(t * 0.55 + 2) * 1.8 + Math.sin(t * 1.3) * 0.9) * (0.4 + 0.6 * calm);
      let lx = 0, lr = 0, ny = 0;
      if (lookFrom < 0 && now >= lookAt && attentive && emo === "neutral") { lookFrom = now; lookDir = Math.random() < 0.5 ? -1 : 1; }
      if (lookFrom >= 0) { const q = (now - lookFrom) / 1600; if (q >= 1) { lookFrom = -1; lookAt = now + 4000 + Math.random() * 3000; } else { const g = Math.sin(q * Math.PI); lx = lookDir * 12 * g; lr = lookDir * 3.4 * g; } }
      if (nodFrom < 0 && now >= nodAt && (st === "listening" || st === "hearing")) nodFrom = now;
      if (nodFrom >= 0) { const q = (now - nodFrom) / 520; if (q >= 1) { nodFrom = -1; nodAt = now + 2200 + Math.random() * 1800; } else ny = Math.sin(q * Math.PI) * 9; }
      let bounce = 0;
      // Every so often, when nothing is happening, she does a little happy wiggle so she never looks frozen.
      if (wiggleFrom < 0 && now >= wiggleAt && (st === "listening" || st === "calling" || st === "speaking")) wiggleFrom = now;
      if (wiggleFrom >= 0) { const q = (now - wiggleFrom) / 1100; if (q >= 1) { wiggleFrom = -1; wiggleAt = now + 4000 + Math.random() * 3500; } else { const g = Math.sin(q * Math.PI); lr += Math.sin(q * Math.PI * 4) * 4.5 * g; ny -= Math.abs(Math.sin(q * Math.PI * 3)) * 9 * g; } }
      if (bounceFrom >= 0) { const k = (now - bounceFrom) / 900; if (k >= 1) bounceFrom = -1; else bounce = Math.abs(Math.sin(k * Math.PI * 2)) * 24 * (1 - k); }
      const pose = computePose(st, t, level, mic, lid);
      pose.wide = 0.2 + 0.8 * bright;                       // bright sounds ("ee", "s") draw the mouth wide, dark ones ("oo") round
      const tg = bodyFor(pose, ex, ny - bounce);
      const b: Body = { x: step(sp.x, tg.x + wx + lx, dt), y: step(sp.y, tg.y, dt), rot: step(sp.rot, tg.rot + wr + lr, dt), sx: step(sp.sx, tg.sx, dt), sy: step(sp.sy, tg.sy, dt) };
      const lp = limbParts(st, emo, t, level * 5 > 1 ? 1 : level * 5), P = lp.pose, O = lp.osc;
      const L: Limbs = { arm: limbStep(sp.arm, P.arm, dt) + O.arm, armK: limbStep(sp.armK, P.armK, dt), fore: limbStep(sp.fore, P.fore, dt) + O.fore, wrist: limbStep(sp.wrist, P.wrist, dt) + O.wrist, rarm: limbStep(sp.rarm, P.rarm, dt) + O.rarm, rk: limbStep(sp.rk, P.rk, dt), hand: limbStep(sp.hand, P.hand, dt) + O.hand, tail: limbStep(sp.tail, P.tail, dt) + O.tail, bow: limbStep(sp.bow, P.bow, dt) };
      draw(pose, ex, b, st === "thinking", te, L);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // The live loop reads the current state and emotion every frame, so it never restarts; a still picture (a preview, or reduced motion) redraws when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewPose, previewTime, previewPose || still ? `${state}|${emotion}` : "live"]);

  const eyeY = EYES[0].cy - 70;
  return (
    <div ref={wrap} className={`relative ${className ?? ""}`} style={{ aspectRatio: `${ART.w} / ${ART.h}` }} role="img" aria-label="Naina">
      <div data-p="shadow" aria-hidden className="absolute left-[22%] right-[26%] -bottom-[1.8%] h-[4.6%] rounded-[50%] bg-[#0B141A]/25 blur-[3px]" />
      <div ref={body} className="relative size-full" style={{ transformOrigin: "50% 100%", willChange: "transform" }}>
        {/* Her artwork is cut into parts so they can move on their own: the tail (behind her), her body, and her tummy hand and the waving arm (in front), which turns at the shoulder. */}
        {/* eslint-disable @next/next/no-img-element -- small static pictures, drawn at the size of their box */}
        <img data-p="tail" src={NAINA_TAIL} alt="" width={ART.w} height={ART.h} draggable={false} className="absolute inset-0 size-full select-none" style={{ transformOrigin: "67.8% 63.1%" }} />
        <img src={NAINA_BODY} alt="" width={ART.w} height={ART.h} draggable={false} className="absolute inset-0 size-full select-none" />
        <div data-p="rarm" className="absolute inset-0" style={{ transformOrigin: "64.4% 55.2%" }}>
          <img src={NAINA_SLEEVE} alt="" width={ART.w} height={ART.h} draggable={false} className="absolute inset-0 size-full select-none" />
          <div data-p="hand" className="absolute inset-0" style={{ transformOrigin: "61.8% 67%" }}>
            <img src={NAINA_HAND} alt="" width={ART.w} height={ART.h} draggable={false} className="absolute inset-0 size-full select-none" />
          </div>
        </div>
        <div data-p="arm" className="absolute inset-0" style={{ transformOrigin: "25.8% 56.9%" }}>
          <img src={NAINA_ARM} alt="" width={ART.w} height={ART.h} draggable={false} className="absolute inset-0 size-full select-none" />
          <div data-p="fore" className="absolute inset-0" style={{ transformOrigin: "19.3% 53.5%" }}>
            <img src={NAINA_FORE} alt="" width={ART.w} height={ART.h} draggable={false} className="absolute inset-0 size-full select-none" />
            <div data-p="wrist" className="absolute inset-0" style={{ transformOrigin: "13.3% 50.1%" }}>
              <img src={NAINA_WAVE} alt="" width={ART.w} height={ART.h} draggable={false} className="absolute inset-0 size-full select-none" />
            </div>
          </div>
        </div>
        {/* eslint-enable @next/next/no-img-element */}
        <svg ref={svg} viewBox={`${ART.x} ${ART.y} ${ART.w} ${ART.h}`} className="absolute inset-0 size-full" style={{ overflow: "visible" }} aria-hidden>
          <defs>
            {EYES.map((e, i) => (
              <linearGradient key={i} id={`lid${uid}${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={e.top} /><stop offset="1" stopColor={e.bottom} /></linearGradient>
            ))}
            <radialGradient id={`lsoft${uid}`}><stop offset="0.78" stopColor="#fff" /><stop offset="1" stopColor="#000" /></radialGradient>
            {EYES.map((e, i) => (<mask key={i} id={`eye${uid}${i}`} maskUnits="userSpaceOnUse" x={ART.x} y={ART.y} width={ART.w} height={ART.h}><ellipse cx={e.cx} cy={e.cy} rx={94} ry={92} fill={`url(#lsoft${uid})`} /></mask>))}
            <clipPath id={`mouth${uid}`}><path data-p="clip" d="" /></clipPath>
            <radialGradient id={`soft${uid}`}><stop offset="0.7" stopColor="#fff" /><stop offset="1" stopColor="#000" /></radialGradient>
            <mask id={`cover${uid}`} maskUnits="userSpaceOnUse" x={ART.x} y={ART.y} width={ART.w} height={ART.h}><ellipse cx={MOUTH.cx} cy={462} rx={106} ry={40} fill={`url(#soft${uid})`} /></mask>
          </defs>
          <ellipse data-p="blushL" cx={452} cy={432} rx={64} ry={40} fill="#FF7A90" opacity={0} />
          <ellipse data-p="blushR" cx={962} cy={432} rx={64} ry={40} fill="#FF7A90" opacity={0} />
          {/* eyelids: slide down over each eye to blink, or stay shut for joy; the right one alone for a wink */}
          <g mask={`url(#eye${uid}0)`}><rect data-p="lidL" x={EYES[0].cx - 96} y={eyeY} width={192} height={0} fill={`url(#lid${uid}0)`} /></g>
          <g mask={`url(#eye${uid}1)`}><rect data-p="lidR" x={EYES[1].cx - 96} y={eyeY} width={192} height={0} fill={`url(#lid${uid}1)`} /></g>
          <path data-p="lashL" d="" fill="none" stroke="#3A2320" strokeWidth={8} strokeLinecap="round" opacity={0} />
          <path data-p="lashR" d="" fill="none" stroke="#3A2320" strokeWidth={8} strokeLinecap="round" opacity={0} />
          {/* her mouth: smooth fur from just below hides her drawn smile when another mouth is drawn */}
          <g data-p="cover" mask={`url(#cover${uid})`} opacity={0}>
            <image href={NAINA_IMAGE} x={ART.x} y={ART.y - 56} width={ART.w} height={ART.h} />
          </g>
          <path data-p="line" d="M 0 0" fill="none" stroke="#6E362B" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" opacity={0} />
          <path data-p="mouth" d="" fill="#4A211C" stroke="#4A211C" strokeWidth={5} strokeLinejoin="round" opacity={0} />
          <ellipse data-p="tongue" cx={MOUTH.cx} cy={MOUTH.bottomY + 20} rx={38} ry={15} fill="#D9707A" clipPath={`url(#mouth${uid})`} opacity={0} />
          <g data-p="tongueout" opacity={0}><path d={`M ${MOUTH.cx - 26} 478 L ${MOUTH.cx - 26} 506 A 26 26 0 0 0 ${MOUTH.cx + 26} 506 L ${MOUTH.cx + 26} 478 Z`} fill="#E8687A" /><path d={`M ${MOUTH.cx} 490 L ${MOUTH.cx} 516`} stroke="#C84C60" strokeWidth={4} strokeLinecap="round" /></g>
          <g data-p="dots" opacity={0} fill="#6B7C85"><circle cx={840} cy={92} r={11}><animate attributeName="opacity" values=".25;1;.25" dur="1.2s" repeatCount="indefinite" /></circle><circle cx={880} cy={62} r={11}><animate attributeName="opacity" values=".25;1;.25" dur="1.2s" begin=".2s" repeatCount="indefinite" /></circle><circle cx={922} cy={90} r={11}><animate attributeName="opacity" values=".25;1;.25" dur="1.2s" begin=".4s" repeatCount="indefinite" /></circle></g>
          {/* the little effects around her: hearts, sparkles, confetti, notes, tears, a sweat drop, "!", "?" and "Zz" */}
          {range(5).map((i) => <path key={`h${i}`} data-fx="hearts" d={HEART} fill="#FF5C7C" opacity={0} />)}
          {range(6).map((i) => <path key={`s${i}`} data-fx="sparkles" d={STAR} fill="#FFC83D" opacity={0} />)}
          {range(16).map((i) => <rect key={`c${i}`} data-fx="confetti" x={-8} y={-5} width={16} height={10} rx={2} fill={CONFETTI[i % CONFETTI.length]} opacity={0} />)}
          {range(3).map((i) => <text key={`n${i}`} data-fx="notes" fontSize={64} fontWeight={700} fill="#7C6CF0" opacity={0}>{i % 2 ? "♫" : "♪"}</text>)}
          {range(2).map((i) => <path key={`t${i}`} data-fx="tear" d={DROP} fill="#6EC6FF" opacity={0} />)}
          {range(2).map((i) => <path key={`u${i}`} data-fx="tears" d={DROP} fill="#6EC6FF" opacity={0} />)}
          <path data-fx="sweat" d={DROP} fill="#7FD1FF" opacity={0} />
          <text data-fx="bang" fontSize={130} fontWeight={800} fill="#FF5A5F" opacity={0}>!</text>
          <text data-fx="question" fontSize={130} fontWeight={800} fill="#7C6CF0" opacity={0}>?</text>
          {range(3).map((i) => <text key={`z${i}`} data-fx="zzz" fontSize={60} fontWeight={800} fill="#8B9AAE" opacity={0}>z</text>)}
        </svg>
      </div>
    </div>
  );
}
