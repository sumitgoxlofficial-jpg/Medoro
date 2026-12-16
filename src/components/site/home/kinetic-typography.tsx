"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight } from "lucide-react";
import { useT } from "@/lib/i18n-client";

type StoryBeat = {
  id: string;
  tag: string;
  lead: string;
  emphasis: string;
  sub: string;
  image: string;
  caption: string;
  href: string;
  cta: string;
};

const STORY_BEATS: StoryBeat[] = [
  {
    id: "arrival",
    tag: "01 · Arrival & Reception",
    lead: "Care begins before",
    emphasis: "the front desk.",
    sub: "Patients confirm bookings via WhatsApp or register smoothly at reception—eliminating paper clipboards across busy lobbies.",
    image: "/three/reception.webp",
    caption: "Outpatient Reception & Queue Allocation",
    href: "/hospital/automation",
    cta: "Hospital Automation",
  },
  {
    id: "consultation",
    tag: "02 · Clinical Consultation",
    lead: "Every clinician sees",
    emphasis: "one clear chart.",
    sub: "Doctors and nursing desks track vitals, clinical schedules and e-Prescriptions without walking between fragmented counters.",
    image: "/three/consultation.webp",
    caption: "Outpatient Consultation & Digital Notes",
    href: "/hospital",
    cta: "Medoro HMS",
  },
  {
    id: "diagnostics",
    tag: "03 · Laboratory & Imaging",
    lead: "Diagnostics run",
    emphasis: "on schedule.",
    sub: "Automated haematology analysers, helical CT scanners and 3T MRI modalities coordinate bookings and validated report delivery.",
    image: "/home-media/radiology-ct.webp",
    caption: "CT, Digital X-Ray & Diagnostic Suites",
    href: "/hospital/automation",
    cta: "Diagnostic Booking",
  },
  {
    id: "critical-care",
    tag: "04 · Critical Care & OT",
    lead: "Ward & theatre",
    emphasis: "readiness unified.",
    sub: "Intensive care bays, laminar-airflow surgical theatres and inpatient billing keep bed turns and procedural consumables transparent.",
    image: "/home-media/operation-theatre.webp",
    caption: "Surgical Suite & Inpatient Coordination",
    href: "/hospital",
    cta: "Inpatient & OT Workflows",
  },
  {
    id: "dispensary",
    tag: "05 · Pharmacy & Supply",
    lead: "Prescriptions flow",
    emphasis: "to pickup calm.",
    sub: "Doctor e-Prescriptions move straight into hospital pharmacy verification counters, retail POS and batch-controlled wholesale supply.",
    image: "/three/hospital-pharmacy.webp",
    caption: "Central Dispensary & Batch Control",
    href: "/pharmaflow",
    cta: "Medoro PharmaFlow",
  },
];

/**
 * Architectural Documentary Hospital & Diagnostic Imaging Walkthrough (Section 8 + Section 13):
 * - Desktop: GSAP ScrollTrigger pins the stage and scrubs optical camera zoom + chapter transitions
 * - Mobile: clean ScrollTrigger reveals + smooth Framer Motion crossfades across all 5 clinical chapters
 */
export function ScrollStoryScene() {
  const t = useT();
  const sectionRef = useRef<HTMLElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomScale, setZoomScale] = useState(1.0);

  useEffect(() => {
    const root = sectionRef.current;
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px)", () => {
        ScrollTrigger.create({
          trigger: root,
          start: "top top",
          end: "+=1900",
          pin: true,
          scrub: 0.6,
          anticipatePin: 1,
          refreshPriority: 1,
          onUpdate: (self) => {
            const p = self.progress;
            if (progressBarRef.current) {
              progressBarRef.current.style.transform = `scaleX(${Math.max(0.05, p)})`;
            }
            const nextIdx = Math.min(
              STORY_BEATS.length - 1,
              Math.floor(p * STORY_BEATS.length),
            );
            setActiveIndex(nextIdx);
            // Smooth optical lens push-in inside each beat
            const localP = (p * STORY_BEATS.length) % 1;
            setZoomScale(1.0 + localP * 0.055);
          },
        });
      });
    }, root);

    return () => ctx.revert();
  }, []);

  const current = STORY_BEATS[activeIndex] ?? STORY_BEATS[0];

  return (
    <section
      id="story"
      ref={sectionRef}
      aria-labelledby="story-title"
      className="relative overflow-hidden bg-[#FFFFFF] border-b border-[#E2E4E1] text-[#171A1D]"
    >
      <div className="relative max-w-[1280px] mx-auto px-6 max-[640px]:px-4 py-[clamp(48px,7vw,88px)] min-[1024px]:min-h-screen flex flex-col justify-between gap-8">
        {/* Top Progress Hairline */}
        <div className="w-full h-[2px] rounded-full bg-[#E2E4E1] overflow-hidden">
          <div
            ref={progressBarRef}
            style={{ transform: `scaleX(${(activeIndex + 1) / STORY_BEATS.length})` }}
            className="h-full w-full origin-left bg-[#16836B] transition-transform duration-300"
          />
        </div>

        {/* Main Asymmetric Editorial & Photography Split */}
        <div className="grid grid-cols-1 min-[1024px]:grid-cols-12 gap-8 items-center my-auto">
          <div data-gsap-reveal className="min-[1024px]:col-span-5 flex flex-col gap-5 min-h-[260px] justify-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col gap-4"
              >
                <span className="text-[12.5px] font-semibold uppercase tracking-[0.2em] text-[#16836B]">
                  {t(current.tag)}
                </span>
                <h2
                  id="story-title"
                  className="site-display m-0 text-[clamp(36px,4.8vw,62px)] leading-[1.03] tracking-[-0.025em] text-[#171A1D]"
                >
                  <span className="block">{t(current.lead)}</span>
                  <span className="home-editorial-italic text-[#172A3A] block mt-1">
                    {t(current.emphasis)}
                  </span>
                </h2>
                <p className="m-0 text-[17px] leading-[1.6] text-[#64748B] max-w-[460px]">
                  {t(current.sub)}
                </p>
                <div>
                  <a
                    href={current.href}
                    className="home-magnetic inline-flex items-center gap-2 rounded-xl border border-[#C7CDD1] bg-[#F8F7F4] px-4 py-2.5 text-[14px] font-semibold text-[#171A1D] hover:border-[#16836B] hover:text-[#16836B] transition-colors"
                  >
                    {t(current.cta)}
                    <ArrowRight size={15} aria-hidden />
                  </a>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right Documentary Hospital Photography Viewport with Optical Camera Zoom */}
          <div className="min-[1024px]:col-span-7" data-gsap-clip>
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#C7CDD1] bg-[#F0F0EC] shadow-[0_28px_70px_-34px_rgba(23,42,58,0.28)]">
              {STORY_BEATS.map((beat, idx) => (
                // eslint-disable-next-line @next/next/no-img-element -- local photoreal architectural scenes crossfade seamlessly on scroll
                <img
                  key={beat.id}
                  src={beat.image}
                  alt={t(beat.caption)}
                  style={idx === activeIndex ? { transform: `scale(${zoomScale.toFixed(4)})` } : undefined}
                  className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
                    idx === activeIndex ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                />
              ))}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#171A1D]/80 via-[#171A1D]/30 to-transparent p-5 flex items-end justify-between text-white">
                <div>
                  <div className="text-[11px] uppercase tracking-widest text-[#C9DDD7] font-semibold">
                    {t(current.tag)}
                  </div>
                  <div className="text-[16px] font-semibold mt-0.5">{t(current.caption)}</div>
                </div>
                <span className="text-[12.5px] font-medium text-white/80 tabular-nums">
                  0{activeIndex + 1} / 0{STORY_BEATS.length}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Chapter Strip (Interactive Direct Selection) */}
        <div data-gsap-stagger className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {STORY_BEATS.map((beat, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={beat.id}
                type="button"
                data-gsap-item
                onClick={() => {
                  setActiveIndex(idx);
                  setZoomScale(1.02);
                }}
                className={`text-left rounded-xl px-3.5 py-2.5 border transition-all cursor-pointer ${
                  active
                    ? "border-[#16836B] bg-[#F8F7F4] text-[#171A1D] shadow-xs"
                    : "border-[#E2E4E1] bg-white text-[#64748B] hover:border-[#C7CDD1] hover:text-[#171A1D]"
                }`}
              >
                <div className={`text-[11px] font-bold ${active ? "text-[#16836B]" : "text-[#64748B]"}`}>
                  0{idx + 1}
                </div>
                <div className="text-[13px] font-semibold truncate mt-0.5">{t(beat.cta)}</div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
