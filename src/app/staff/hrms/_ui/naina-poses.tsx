"use client";
/* Naina on the video call, drawn from 25 real, hand-finished poses (public/naina/poses/pNN.webp).
   She changes pose with the conversation (hello, thanks, heart, shrug, wave goodbye...), crossfading
   between them, breathes, sways while she listens, and bobs with the loudness of her own voice. */
import { useEffect, useRef, useState } from "react";
import type { AvatarState, Emotion } from "./naina-avatar";

/** Pose numbers: row by row on the pose sheet. */
export const POSE = {
  hello: 0, yay: 1, thumbsUp: 2, heart: 3, handToHeart: 4,
  welcome: 5, thinking: 6, eureka: 7, together: 8, peace: 9,
  showOff: 10, cheer: 11, hush: 12, hips: 13, okay: 14,
  celebrate: 15, stop: 16, checklist: 17, wave: 18, shrug: 19,
  offer: 20, salute: 21, fistPump: 22, point: 23, openArms: 24,
} as const;
const COUNT = 25;

const BY_EMOTION: { [k in Emotion]: number } = {
  neutral: POSE.hello, happy: POSE.hello, laugh: POSE.celebrate, excited: POSE.yay, dance: POSE.celebrate, celebrate: POSE.yay,
  love: POSE.heart, kiss: POSE.handToHeart, caring: POSE.handToHeart, proud: POSE.thumbsUp, wave: POSE.wave, wink: POSE.hello,
  silly: POSE.point, shy: POSE.handToHeart, surprised: POSE.eureka, confused: POSE.thinking, serious: POSE.hips, whistle: POSE.hello,
  sad: POSE.shrug, sorry: POSE.shrug, cry: POSE.shrug, sleepy: POSE.handToHeart, namaste: POSE.together, bye: POSE.wave,
  thanks: POSE.handToHeart, clap: POSE.together, welcome: POSE.welcome, shrug: POSE.shrug,
};
/** While she is explaining something she moves between these, so her hands go with her words. */
const TALKING = [POSE.showOff, POSE.hello, POSE.offer, POSE.eureka, POSE.openArms, POSE.hello, POSE.okay, POSE.point];

/** Which pose to show: a feeling wins, otherwise what she is doing (ringing, thinking, talking). */
export function poseFor(state: AvatarState, emotion: Emotion, talkStep: number): number {
  if (emotion !== "neutral") return BY_EMOTION[emotion];
  if (state === "calling") return POSE.wave;
  if (state === "ended") return POSE.wave;
  if (state === "thinking") return POSE.thinking;
  if (state === "hearing") return POSE.handToHeart;
  if (state === "speaking") return TALKING[talkStep % TALKING.length];
  return POSE.hello;
}
export const poseSrc = (i: number) => `/naina/poses/p${String(i).padStart(2, "0")}.webp`;

export function NainaPoseAvatar({ state, emotion = "neutral", getLevel, className }: {
  state: AvatarState; emotion?: Emotion; getLevel?: () => number; getBright?: () => number; getMic?: () => number; className?: string;
}) {
  const [step, setStep] = useState(0);
  const [shown, setShown] = useState(() => poseFor(state, emotion, 0));
  const [prev, setPrev] = useState(-1);
  const bob = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state), levelFn = useRef(getLevel);
  useEffect(() => { stateRef.current = state; levelFn.current = getLevel; });

  useEffect(() => {
    if (state !== "speaking") return;
    const id = setInterval(() => setStep((s) => s + 1), 3300);
    return () => clearInterval(id);
  }, [state]);

  const want = poseFor(state, emotion, step);
  if (want !== shown) { setPrev(shown); setShown(want); }   // the old pose stays underneath while the new one fades in
  useEffect(() => {
    if (prev < 0) return;
    const id = setTimeout(() => setPrev(-1), 420);
    return () => clearTimeout(id);
  }, [prev]);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const el = bob.current;
    if (!el) return;
    let raf = 0, lvl = 0;
    const loop = (ms: number) => {
      const t = ms / 1000, s = stateRef.current;
      const raw = s === "speaking" ? (levelFn.current ? levelFn.current() : 0.4 + 0.3 * Math.sin(t * 9)) : 0;
      lvl += (raw - lvl) * 0.25;
      const breathe = Math.sin(t * 1.9) * 0.006;
      const sway = s === "listening" || s === "hearing" ? Math.sin(t * 0.9) * 0.9 : Math.sin(t * 0.7) * 0.35;
      el.style.transform = `rotate(${sway.toFixed(2)}deg) scale(${(1 + breathe + lvl * 0.012).toFixed(4)}, ${(1 + breathe + lvl * 0.03).toFixed(4)})`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className={`relative aspect-square ${className ?? ""}`} data-testid="naina-avatar" data-pose={shown}>
      <div className="absolute bottom-[1%] left-[26%] right-[26%] h-[4%] rounded-[50%] bg-black/15 blur-md" />
      <div ref={bob} className="absolute inset-0 origin-bottom">
        <div className="absolute inset-0 origin-bottom scale-[1.34]">
          {Array.from({ length: COUNT }, (_, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={poseSrc(i)} alt={i === shown ? "Naina, the HR assistant" : ""} draggable={false}
              className="absolute inset-0 h-full w-full select-none object-contain"
              style={{ opacity: i === shown || i === prev ? 1 : 0, zIndex: i === shown ? 2 : 1, transition: i === shown ? "opacity 380ms ease-out" : "opacity 0ms linear 420ms" }} />
          ))}
        </div>
      </div>
    </div>
  );
}
