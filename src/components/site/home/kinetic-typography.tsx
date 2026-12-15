"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { AnimatePresence, motion } from "framer-motion";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n-client";

export type StoryFrame = {
  index: string;
  kicker: string;
  line: string;
  emphasis: string;
  sub: string;
};

const STORY_FRAMES: StoryFrame[] = [
  {
    index: "01",
    kicker: "Today's reality",
    line: "Healthcare is",
    emphasis: "evolving.",
    sub: "Patients, clinicians and pharmacies expect instant clarity without manual coordination overhead.",
  },
  {
    index: "02",
    kicker: "The bottleneck",
    line: "Disconnected systems create",
    emphasis: "complexity.",
    sub: "Paper slips, isolated tools and re-entered prescriptions slow consultations, labs and counters.",
  },
  {
    index: "03",
    kicker: "The shift",
    line: "Connected technology changes",
    emphasis: "everything.",
    sub: "When hospitals, diagnostics and pharmacy desks exchange structured workflows cleanly, queues stay calm.",
  },
  {
    index: "04",
    kicker: "Built for teams",
    line: "Smarter operations start",
    emphasis: "here.",
    sub: "One coherent ecosystem covering hospital management, patient automation and pharmacy operations.",
  },
  {
    index: "05",
    kicker: "Connected Healthcare",
    line: "Meet",
    emphasis: "MEDORO.",
    sub: "Purpose-built healthcare software engineered in India for hospitals, diagnostic labs and pharmacies.",
  },
];

function ScrubbedPrism({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const grpRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const p = progressRef.current;
    if (grpRef.current) {
      const targetY = p * Math.PI * 3.2;
      const targetX = Math.sin(p * Math.PI) * 0.55;
      grpRef.current.rotation.y = THREE.MathUtils.lerp(grpRef.current.rotation.y, targetY, dt * 6);
      grpRef.current.rotation.x = THREE.MathUtils.lerp(grpRef.current.rotation.x, targetX, dt * 6);
      const s = 0.9 + Math.sin(p * Math.PI) * 0.35;
      grpRef.current.scale.setScalar(s);
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = state.clock.elapsedTime * 0.25 + p * 4.0;
    }
  });
  return (
    <group ref={grpRef}>
      <mesh>
        <octahedronGeometry args={[1.25, 1]} />
        <meshStandardMaterial color="#10B981" wireframe emissive="#10B981" emissiveIntensity={0.65} />
      </mesh>
      <mesh ref={ringRef} rotation={[0.9, 0.2, 0]}>
        <torusGeometry args={[1.65, 0.025, 16, 72]} />
        <meshStandardMaterial color="#D1FAE5" emissive="#10B981" emissiveIntensity={0.9} />
      </mesh>
    </group>
  );
}

/**
 * GSAP ScrollTrigger Pinned Kinetic Typography + Scroll-Scrubbed 3D Prism Stage (Section 3C):
 * Pins cleanly on desktop with GSAP ScrollTrigger, scrubs 3D object rotation + horizontal watermark + active chapter.
 */
export function ScrollStoryScene() {
  const t = useT();
  const trackRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const watermarkRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const [activeIdx, setActiveIdx] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.innerWidth < 1024) return;
    const track = trackRef.current;
    const pin = pinRef.current;
    if (!track || !pin) return;

    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: track,
        start: "top 68px",
        end: () => `+=${Math.max(950, track.offsetHeight - window.innerHeight)}`,
        pin,
        pinSpacing: false,
        scrub: 0.65,
        onUpdate: (self) => {
          const p = self.progress;
          progressRef.current = p;
          setProgress(p);
          const idx = Math.min(STORY_FRAMES.length - 1, Math.max(0, Math.round(p * (STORY_FRAMES.length - 1))));
          setActiveIdx(idx);
        },
      });

      if (watermarkRef.current) {
        gsap.fromTo(
          watermarkRef.current,
          { xPercent: 8 },
          {
            xPercent: -24,
            ease: "none",
            scrollTrigger: {
              trigger: track,
              start: "top 68px",
              end: "bottom bottom",
              scrub: 0.7,
            },
          },
        );
      }
    }, trackRef);

    return () => ctx.revert();
  }, []);

  const current = STORY_FRAMES[activeIdx] ?? STORY_FRAMES[0];

  const jumpToFrame = (idx: number) => {
    setActiveIdx(idx);
    const p = idx / (STORY_FRAMES.length - 1);
    progressRef.current = p;
    setProgress(p);
    const track = trackRef.current;
    if (!track) return;
    const span = Math.max(1, track.offsetHeight - window.innerHeight);
    const rect = track.getBoundingClientRect();
    const targetY = rect.top + window.scrollY - 68 + p * span;
    window.scrollTo({ top: Math.max(0, targetY), behavior: "smooth" });
  };

  return (
    <section
      id="story"
      aria-labelledby="kinetic-story-title"
      className="relative isolate border-y border-white/10 bg-[#07120E]/75 backdrop-blur-xs text-white"
    >
      {/* Desktop GSAP ScrollTrigger Pinned Stage */}
      <div ref={trackRef} className="hidden min-[1024px]:block relative min-h-[2100px]">
        <div
          ref={pinRef}
          className="min-h-[calc(100svh-68px)] flex flex-col justify-center max-w-[1240px] mx-auto px-6 py-12 overflow-hidden"
        >
          <div className="relative flex flex-col gap-8">
            {/* Scroll-Scrubbed 3D Prism on Right */}
            <div aria-hidden className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 w-[340px] h-[340px] opacity-80">
              <Canvas camera={{ position: [0, 0, 5.2], fov: 40 }} gl={{ antialias: true, alpha: true }}>
                <ambientLight intensity={1} />
                <directionalLight position={[4, 4, 4]} intensity={1.8} color="#D1FAE5" />
                <ScrubbedPrism progressRef={progressRef} />
              </Canvas>
            </div>

            {/* Opposing GSAP Scrubbed Oversized Kinetic Watermark */}
            <div aria-hidden className="pointer-events-none select-none absolute inset-x-[-14vw] top-1/2 -translate-y-1/2 z-0 overflow-hidden">
              <div
                ref={watermarkRef}
                className="whitespace-nowrap text-[clamp(64px,9.5vw,128px)] leading-none font-bold uppercase tracking-tight text-white/[0.045] site-display"
              >
                CONNECTED · HOSPITAL · DIAGNOSTICS · PHARMACY · MEDORO
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/40 bg-[#0B2119]/90 px-3.5 py-1 text-[13px] font-semibold text-[#D1FAE5]">
                <Sparkles size={14} aria-hidden className="text-[#10B981]" />
                {t("Healthcare Ecosystem Narrative")}
              </span>
              <span className="site-num text-[13px] font-semibold text-[#D1FAE5]/80">
                {current.index} / 0{STORY_FRAMES.length}
              </span>
            </div>

            <div className="relative z-10 h-1 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#10B981] via-[#34D399] to-[#D1FAE5] transition-[width] duration-150"
                style={{ width: `${Math.max(8, progress * 100)}%` }}
              />
            </div>

            <div className="relative z-10 min-h-[240px] flex flex-col justify-center">
              <h2 id="kinetic-story-title" className="sr-only">
                {t("Healthcare is evolving. Connected technology changes everything. Meet MEDORO.")}
              </h2>
              <AnimatePresence mode="wait">
                <motion.div
                  key={current.index}
                  initial={{ opacity: 0, y: 20, filter: "blur(6px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -16, filter: "blur(6px)" }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                >
                  <span className="block text-[13.5px] font-semibold uppercase tracking-[0.16em] text-[#10B981] mb-3">
                    {t(current.kicker)}
                  </span>
                  <div className="text-[clamp(44px,6vw,76px)] leading-[1.03] tracking-[-0.02em] font-bold text-white max-w-[900px] site-display">
                    <span>{t(current.line)} </span>
                    <span className="home-editorial-italic text-[#D1FAE5]">{t(current.emphasis)}</span>
                  </div>
                  <p className="mt-5 max-w-[640px] text-[18.5px] leading-[1.6] text-[#D1FAE5]/80">
                    {t(current.sub)}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="relative z-10 grid grid-cols-5 gap-3 pt-4 border-t border-white/10">
              {STORY_FRAMES.map((frame, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={frame.index}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => jumpToFrame(idx)}
                    className={`text-left rounded-xl p-3 border cursor-pointer transition-all ${
                      isActive
                        ? "bg-[#0B2119] border-[#10B981] shadow-[0_10px_28px_-12px_rgba(16,185,129,.65)]"
                        : "bg-white/[0.04] border-white/10 hover:border-[#10B981]/50"
                    }`}
                  >
                    <span className={`site-num block text-[11.5px] font-semibold ${isActive ? "text-[#10B981]" : "text-[#D1FAE5]/60"}`}>
                      {frame.index}
                    </span>
                    <span className={`block text-[13.5px] font-semibold mt-0.5 truncate ${isActive ? "text-white" : "text-[#D1FAE5]/85"}`}>
                      {t(frame.kicker)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Responsive Tablet & Mobile Editorial Timeline */}
      <div className="min-[1024px]:hidden relative max-w-[780px] mx-auto px-4 py-14 flex flex-col gap-6">
        <span className="inline-flex items-center gap-2 self-start rounded-full border border-[#10B981]/40 bg-[#0B2119] px-3 py-1 text-[12.5px] font-semibold text-[#D1FAE5]">
          <Sparkles size={13} aria-hidden className="text-[#10B981]" />
          {t("Healthcare Ecosystem Narrative")}
        </span>
        <ol className="m-0 p-0 list-none flex flex-col gap-4">
          {STORY_FRAMES.map((frame) => (
            <li key={frame.index} className="rounded-2xl border border-white/15 bg-[#0B2119]/90 p-5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[12px] font-semibold text-[#10B981]">
                <span>{t(frame.kicker)}</span>
                <span className="site-num text-[#D1FAE5]/70">{frame.index}</span>
              </div>
              <div className="text-[26px] leading-[1.12] font-bold text-white site-display">
                {t(frame.line)} <span className="home-editorial-italic text-[#D1FAE5]">{t(frame.emphasis)}</span>
              </div>
              <p className="m-0 text-[15px] leading-[1.55] text-[#D1FAE5]/80">{t(frame.sub)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export const AnimatedHeading = ({
  lead,
  italicWord,
  tail,
  as: Tag = "h2",
  className = "",
}: {
  lead: string;
  italicWord?: string;
  tail?: string;
  as?: "h1" | "h2" | "h3";
  className?: string;
}) => (
  <Tag data-gsap-reveal className={`site-display m-0 text-white ${className}`}>
    <span>{lead}</span>
    {italicWord ? (
      <>
        {" "}
        <span className="home-editorial-italic text-[#D1FAE5]">{italicWord}</span>
      </>
    ) : null}
    {tail ? <> {tail}</> : null}
  </Tag>
);

export const KineticText = ScrollStoryScene;
