"use client";
import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n-client";
import { AmbientLighting, DottedPatternBackground, HalftonePattern } from "./background-engine";

/**
 * Reusable Editorial Animated Heading with optional italic serif emphasis and clean accessibility.
 */
export function AnimatedHeading({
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
}) {
  return (
    <Tag data-reveal className={`site-display m-0 text-[#111827] ${className}`}>
      <span>{lead}</span>
      {italicWord ? (
        <>
          {" "}
          <span className="home-editorial-italic text-[#123C2E]">{italicWord}</span>
        </>
      ) : null}
      {tail ? <> {tail}</> : null}
    </Tag>
  );
}

/**
 * Scroll-masked word reveal line for key narrative transitions.
 */
export function ScrollRevealText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span data-reveal className={`inline-block transition-transform duration-700 ${className}`}>
      {text}
    </span>
  );
}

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

/**
 * Scroll-driven oversized kinetic typography scene (Part 6):
 * Pinned editorial track on desktop that reveals and scales oversized phrases cleanly across scroll progress
 * while rendering an accessible stacked layout on smaller touch screens or when reduced motion is preferred.
 */
export function ScrollStoryScene() {
  const t = useT();
  const trackRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    let raf = 0;
    const update = () => {
      raf = 0;
      const el = trackRef.current;
      if (!el || window.innerWidth < 1024) return;
      const r = el.getBoundingClientRect();
      const span = Math.max(1, el.offsetHeight - window.innerHeight * 0.8);
      const passed = Math.max(0, 84 - r.top);
      const next = Math.max(0, Math.min(1, passed / span));
      setProgress((prev) => (Math.abs(prev - next) > 0.004 ? next : prev));
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const seg = progress * (STORY_FRAMES.length - 1);
  const activeIdx = Math.min(STORY_FRAMES.length - 1, Math.max(0, Math.round(seg)));
  const current = STORY_FRAMES[activeIdx] ?? STORY_FRAMES[0];

  return (
    <section
      id="story"
      aria-labelledby="kinetic-story-title"
      className="relative isolate border-y border-[#E2ECE8] bg-[#F8FAF9]"
    >
      <DottedPatternBackground variant="fine" fade="edges" />
      <HalftonePattern position="top-right" tone="mint" />
      <AmbientLighting variant="ivory" intensity="subtle" />

      {/* Desktop Pinned Kinetic Scroll Stage */}
      <div ref={trackRef} className="hidden min-[1024px]:block relative min-h-[2200px]">
        <div className="sticky top-[68px] min-h-[calc(100svh-76px)] flex flex-col justify-center max-w-[1200px] mx-auto px-6 py-12 overflow-hidden">
          <div className="relative flex flex-col gap-8">
            {/* Opposing Oversized Kinetic Word Watermark behind the narrative */}
            <div
              aria-hidden
              className="pointer-events-none select-none absolute inset-x-[-14vw] top-1/2 -translate-y-1/2 z-0 overflow-hidden"
            >
              <div
                className="whitespace-nowrap text-[clamp(64px,9.5vw,128px)] leading-none font-bold uppercase tracking-tight text-[#123C2E]/[0.05] site-display"
                style={{ transform: `translate3d(${((0.5 - progress) * 220).toFixed(1)}px, 0, 0)` }}
              >
                CONNECTED · HOSPITAL · DIAGNOSTICS · PHARMACY · MEDORO
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#B7DCD7] bg-white px-3.5 py-1 text-[13px] font-semibold text-[#123C2E] shadow-xs">
                <Sparkles size={14} aria-hidden className="text-[#10B981]" />
                {t("Healthcare Ecosystem Narrative")}
              </span>
              <span className="site-num text-[13px] font-semibold text-[#667085]">
                {current.index} / 0{STORY_FRAMES.length}
              </span>
            </div>

            {/* Focused Active Statement centered cleanly in viewport */}
            <div className="relative z-10 min-h-[250px] flex flex-col justify-center">
              <h2 id="kinetic-story-title" className="sr-only">
                {t("Healthcare is evolving. Connected technology changes everything. Meet MEDORO.")}
              </h2>
              <span className="text-[13.5px] font-semibold uppercase tracking-[0.14em] text-[#10B981] mb-3">
                {t(current.kicker)}
              </span>
              <div
                key={current.index}
                className="site-swap text-[clamp(44px,6vw,78px)] leading-[1.03] tracking-[-0.02em] font-bold text-[#111827] max-w-[980px] site-display"
              >
                <span>{t(current.line)} </span>
                <span className="home-editorial-italic text-[#123C2E]">{t(current.emphasis)}</span>
              </div>
              <p className="mt-5 max-w-[660px] text-[19px] leading-[1.6] text-[#667085]">
                {t(current.sub)}
              </p>
            </div>

            {/* Interactive Narrative Chapter Selector */}
            <div className="grid grid-cols-5 gap-3 pt-4 border-t border-[#DCE8E3]">
              {STORY_FRAMES.map((frame, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={frame.index}
                    type="button"
                    onClick={() => {
                      const el = trackRef.current;
                      if (!el) return;
                      const rect = el.getBoundingClientRect();
                      const span = Math.max(1, el.offsetHeight - window.innerHeight * 0.8);
                      const y = rect.top + window.scrollY - 70 + (idx / (STORY_FRAMES.length - 1)) * span;
                      window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
                    }}
                    className={`text-left rounded-xl p-3 border cursor-pointer transition-all ${
                      isActive
                        ? "bg-white border-[#10B981] shadow-sm"
                        : "bg-white/55 border-transparent hover:bg-white hover:border-[#D4E2DC]"
                    }`}
                  >
                    <span className={`site-num block text-[11.5px] font-semibold ${isActive ? "text-[#10B981]" : "text-[#667085]"}`}>
                      {frame.index}
                    </span>
                    <span className="block text-[13.5px] font-semibold text-[#111827] mt-0.5 truncate">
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
        <span className="inline-flex items-center gap-2 self-start rounded-full border border-[#B7DCD7] bg-white px-3 py-1 text-[12.5px] font-semibold text-[#123C2E]">
          <Sparkles size={13} aria-hidden className="text-[#10B981]" />
          {t("Healthcare Ecosystem Narrative")}
        </span>
        <ol className="m-0 p-0 list-none flex flex-col gap-4">
          {STORY_FRAMES.map((frame) => (
            <li key={frame.index} className="rounded-2xl border border-[#DCE8E3] bg-white p-5 flex flex-col gap-1.5 shadow-xs">
              <div className="flex items-center justify-between text-[12px] font-semibold text-[#10B981]">
                <span>{t(frame.kicker)}</span>
                <span className="site-num text-[#667085]">{frame.index}</span>
              </div>
              <div className="text-[26px] leading-[1.12] font-bold text-[#111827] site-display">
                {t(frame.line)} <span className="home-editorial-italic text-[#123C2E]">{t(frame.emphasis)}</span>
              </div>
              <p className="m-0 text-[15px] leading-[1.55] text-[#667085]">{t(frame.sub)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Alias matching Part 15 naming convention */
export const KineticText = ScrollStoryScene;
