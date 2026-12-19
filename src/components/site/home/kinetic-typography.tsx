"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight } from "lucide-react";
import { useT } from "@/lib/i18n-client";
import { PatientPhone } from "./patient-phone";
import { CareRoute } from "./care-route";

type StoryBeat = {
  id: string;
  tag: string;
  lead: string;
  emphasis: string;
  sub: string;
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
    sub: "Patients confirm a booking on WhatsApp or check in at reception. Medoro assigns a queue token and links the visit to their hospital record.",
    caption: "Outpatient Reception & Queue Allocation",
    href: "/hospital/automation",
    cta: "Hospital Automation",
  },
  {
    id: "consultation",
    tag: "02 · Clinical Consultation",
    lead: "Every clinician sees",
    emphasis: "one clear chart.",
    sub: "The nurse records vital signs. The doctor reviews the same chart, adds clinical notes and orders a blood test.",
    caption: "Outpatient Consultation & Digital Notes",
    href: "/hospital",
    cta: "Medoro HMS",
  },
  {
    id: "diagnostics",
    tag: "03 · Laboratory & Imaging",
    lead: "Test results go",
    emphasis: "back to the chart.",
    sub: "The lab receives the order and verifies the results. The care team can review the report against the original visit.",
    caption: "Lab orders and verified reports",
    href: "/hospital/automation",
    cta: "Diagnostic Booking",
  },
  {
    id: "critical-care",
    tag: "04 · Critical Care & OT",
    lead: "From ward care",
    emphasis: "to discharge.",
    sub: "For patients admitted to a ward, staff track beds, procedures and charges. At discharge, the doctor signs the prescription for the pharmacy.",
    caption: "Ward care and discharge",
    href: "/hospital",
    cta: "Inpatient & OT Workflows",
  },
  {
    id: "dispensary",
    tag: "05 · Pharmacy & Supply",
    lead: "From prescription",
    emphasis: "to pickup.",
    sub: "The pharmacist verifies the prescription, prepares the medicines and alerts the patient when the order is ready for collection.",
    caption: "Central Dispensary & Batch Control",
    href: "/pharmaflow",
    cta: "Medoro PharmaFlow",
  },
];

/**
 * Scroll or use the chapter buttons to move through the five clinical rooms.
 */
export function ScrollStoryScene() {
  const t = useT();
  const sectionRef = useRef<HTMLElement>(null);
  const pinned = useRef<ScrollTrigger | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const root = sectionRef.current;
    if (!root) return;


    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px) and (min-height: 820px) and (prefers-reduced-motion: no-preference)", () => {
        const trigger = ScrollTrigger.create({
          trigger: root,
          start: "top 72px",
          end: "+=1900",
          pin: true,
          scrub: 0.6,
          anticipatePin: 1,
          refreshPriority: 1,
          onUpdate: (self) => {
            const p = self.progress;
            const nextIdx = Math.min(
              STORY_BEATS.length - 1,
              Math.floor(p * STORY_BEATS.length),
            );
            setActiveIndex(nextIdx);
          },
        });
        pinned.current = trigger;
        return () => { pinned.current = null; };
      });
    }, root);

    return () => ctx.revert();
  }, []);

  const current = STORY_BEATS[activeIndex] ?? STORY_BEATS[0];

  const phone=activeIndex===0?"automation":activeIndex===4?"pharmaflow":null;

  return (
    <section
      id="story"
      ref={sectionRef}
      aria-labelledby="story-title"
      className="relative scroll-mt-[72px] overflow-hidden bg-[#FFFFFF] border-b border-[#E2E4E1] text-[#171A1D]"
    >
      <div className="relative max-w-[1280px] mx-auto px-6 max-[640px]:px-4 py-[clamp(32px,5vh,56px)] min-[1024px]:min-h-[calc(100svh-72px)] flex flex-col justify-between gap-8">
        {/* Top Progress Hairline */}
        <div className="w-full h-[2px] rounded-full bg-[#E2E4E1] overflow-hidden">
          <div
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

          {/* Patient journey photography */}
          <div className="min-[1024px]:col-span-7" data-gsap-clip>
            <div className="relative h-[454px] w-full overflow-hidden rounded-2xl border border-[#C7CDD1] bg-[#0E161D] shadow-[0_28px_70px_-34px_rgba(23,42,58,0.28)]">
              {phone ? <PatientPhone key={phone} product={phone}/> : <CareRoute index={activeIndex} />}
            </div>
            <div className="flex justify-between gap-2 mt-4 text-sm text-[#41665f]">
              <span>{t(current.caption)}</span><span>{t("Illustrative visit")} · 0{activeIndex+1} / 05</span>
            </div>
          </div>
        </div>

        {/* Clean Chapter Strip (Interactive Direct Selection) */}
        <div data-gsap-stagger className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 lg:mr-36">
          {STORY_BEATS.map((beat, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={beat.id}
                type="button"
                aria-pressed={active}
                data-gsap-item
                onClick={() => {
                  setActiveIndex(idx);
                  const trigger = pinned.current;
                  if (trigger) {
                    const target = trigger.start + (trigger.end - trigger.start) * (idx + .5) / STORY_BEATS.length;
                    if (window.__MEDORO_LENIS__) window.__MEDORO_LENIS__.scrollTo(target, { immediate: true });
                    else window.scrollTo({ top: target, behavior: "instant" });
                  } else if (sectionRef.current && sectionRef.current.getBoundingClientRect().top < -120) {
                    sectionRef.current.scrollIntoView({ block: "start", behavior: "instant" });
                  }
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
                <div className="text-[13px] font-semibold mt-0.5">{t(beat.tag.split(" · ")[1])}</div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
