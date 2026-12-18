"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight, Pause, Play, Volume2, VolumeX,
} from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { speakNarration, stopNarration, warmProductVoices } from "@/components/site/three/voice-narrator";
import Image from "next/image";


type DepartmentSpec = {
  id: string;
  label: string;
  tag: string;
  title: string;
  description: string;
  equipment: string;
  softwareNote: string;
  productLabel: string;
  href: string;
  image: string;
  voiceText: string;

};

const DEPARTMENTS: DepartmentSpec[] = [
  {
    id: "reception",
    label: "Reception",
    tag: "01 · Arrival & Intake",
    title: "Hospital Atrium & Reception",
    description:
      "Patients confirm their bookings via WhatsApp pre-registration or walk up to front-desk counters without manual paper registers.",
    equipment: "Dual registration terminals, patient queue monitors",
    softwareNote: "Synchronises OPD slot allocation and digital token issuance with Medoro HMS.",
    productLabel: "Medoro Hospital Automation",
    href: "/hospital/automation",
    image: "/home-media/photos/reception.webp",
    voiceText:
      "At hospital reception, patients check in via WhatsApp booking confirmation or counter registration without paper queues.",
  },
  {
    id: "nursing",
    label: "Nursing Station",
    tag: "02 · Ward & OPD Coordination",
    title: "Nursing Counter & Inpatient Wards",
    description:
      "Nurses and attending doctors review digital patient charts, ward bed availability and vital records right along the corridor station.",
    equipment: "Bedside EHR workstations, ICU monitors, mobile nursing tablets",
    softwareNote: "Coordinates ward bed turns and physician orders inside Medoro HMS.",
    productLabel: "Medoro HMS",
    href: "/hospital",
    image: "/home-media/photos/clinician.webp",
    voiceText:
      "Nursing stations keep clinical staff updated on ward bed occupancy, patient vitals and scheduled rounds.",
  },
  {
    id: "lab",
    label: "Diagnostic Lab",
    tag: "03 · Pathology & Bio-Chemistry",
    title: "Automated Diagnostic Laboratory",
    description:
      "Barcoded blood vials move cleanly through haematology and biochemistry analysers, routing completed results straight to doctors and patients.",
    equipment: "Haematology analysers, biochemistry carousels, centrifuges, barcode racks",
    softwareNote: "Schedules diagnostic appointments and delivers verified reports digitally.",
    productLabel: "Medoro Hospital Automation",
    href: "/hospital/automation",
    image: "/home-media/photos/lab.webp",
    voiceText:
      "In the diagnostic laboratory, automated analysers process barcoded patient samples and deliver digital reports securely.",
  },
  {
    id: "radiology-ct",
    label: "CT & Digital X-Ray",
    tag: "04 · Radiology Modality",
    title: "Helical CT & Ceiling X-Ray Suite",
    description:
      "High-throughput CT scanning and ceiling-mounted digital X-ray suites coordinate slot timing and patient preparation reminders automatically.",
    equipment: "Helical CT gantry, suspended digital X-ray tube crane, lead-glass operator desk",
    softwareNote: "Coordinates diagnostic slot scheduling and report retrieval.",
    productLabel: "Medoro Hospital Automation",
    href: "/hospital/automation",
    image: "/home-media/photos/xray.webp",
    voiceText:
      "CT and digital X-ray rooms stay aligned with outpatient slot schedules and automated prep reminders.",
  },
  {
    id: "mri",
    label: "3T MRI Imaging",
    tag: "05 · Neuro & Body Imaging",
    title: "MRI Suite & Control Room",
    description:
      "Modern MRI suites pair quiet acoustic interiors with structured exam preparation guidance before patients arrive for imaging.",
    equipment: "Wide-bore MRI magnet system, RF coil cradle, shielded control workstation",
    softwareNote: "Pre-scan instruction delivery and expiring digital report access.",
    productLabel: "Medoro Hospital Automation",
    href: "/hospital/automation",
    image: "/home-media/photos/neurology.webp",
    voiceText:
      "MRI suites receive structured appointment coordination so imaging queues remain predictable.",
  },
  {
    id: "icu",
    label: "ICU Ward",
    tag: "06 · Critical Care",
    title: "Intensive Care Unit Bays",
    description:
      "Monitored critical care bays track bed occupancy, ICU consumables and shift handovers across multidisciplinary teams.",
    equipment: "Multi-parameter vitals monitors, mechanical ventilators, volumetric infusion pumps",
    softwareNote: "Supports ICU bed management and inpatient pharmacy billing in Medoro HMS.",
    productLabel: "Medoro HMS",
    href: "/hospital",
    image: "/home-media/photos/ward.webp",
    voiceText:
      "Intensive care units stay connected with inpatient bed management and pharmacy supply workflows.",
  },
  {
    id: "ot",
    label: "Operation Theatre",
    tag: "07 · Surgical Wing",
    title: "Laminar-Airflow Operation Theatre",
    description:
      "Surgical suites schedule procedures cleanly alongside sterile supply preparation and post-operative pharmacy requirements.",
    equipment: "Dual LED surgical dome lights, anaesthesia workstation, articulated boom arms",
    softwareNote: "Tracks OT scheduling, surgical inventory and IPD billing.",
    productLabel: "Medoro HMS",
    href: "/hospital",
    image: "/home-media/photos/theatre.webp",
    voiceText:
      "Operation theatres coordinate procedure scheduling and surgical pharmacy inventory inside Medoro HMS.",
  },
  {
    id: "pharmacy",
    label: "Hospital Pharmacy",
    tag: "08 · Dispensary Queue",
    title: "Hospital Pharmacy & PharmaFlow Counter",
    description:
      "Electronic prescriptions flow directly to verification pharmacists for batch selection, immediate packing and live token notifications.",
    equipment: "High-density dispensary shelving, dual verification stations, token display",
    softwareNote: "Powers e-Rx ingestion, verification and live pickup queues in PharmaFlow.",
    productLabel: "Medoro PharmaFlow",
    href: "/pharmaflow",
    image: "/home-media/photos/dispensing.webp",
    voiceText:
      "At the hospital pharmacy, PharmaFlow guides pharmacist verification, medicine packing and patient queue notifications.",
  },
  {
    id: "supply",
    label: "Retail & Warehouse",
    tag: "09 · Retail & Cold-Chain Supply",
    title: "Retail Pharmacy & Distribution Warehouse",
    description:
      "Independent medical stores and regional stockists manage barcode GST billing, batch-expiry FEFO stock and cold-chain dispatches.",
    equipment: "Thermal GST printers, barcode scanners, temperature-controlled vaccine chillers",
    softwareNote: "Managed daily with Medoro Pharmacy and Medoro Distribution.",
    productLabel: "Pharmacy & Distribution",
    href: "/pharmacy",
    image: "/home-media/photos/pharmacy.webp",
    voiceText:
      "Medoro Pharmacy and Medoro Distribution power counter GST billing, batch expiry tracking and wholesale supply chains.",
  },
];

/** Department photography with optional guided playback and narration. */
export function Ecosystem3DStage() {
  const t = useT();
  const lang = useLang();
  const [activeIdx, setActiveIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const active = DEPARTMENTS[activeIdx] ?? DEPARTMENTS[0];

  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setZoomed(false);
      setActiveIdx((cur) => (cur + 1) % DEPARTMENTS.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, [autoPlay]);

  useEffect(() => {
    if (!voiceOn) {
      stopNarration();
      return;
    }
    warmProductVoices();
    speakNarration(active.voiceText, lang);
    return () => stopNarration();
  }, [activeIdx, voiceOn, lang, active.voiceText]);

  return (
    <div
      data-testid="ecosystem-architectural-stage"
      className="flex flex-col gap-5 rounded-3xl border border-[#C7CDD1] bg-[#FFFFFF] p-4 sm:p-6 shadow-[0_24px_60px_-34px_rgba(23,42,58,0.18)]"
    >
      {/* Department Navigation Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E4E1] pb-4">
        <div className="flex flex-wrap gap-1.5">
          {DEPARTMENTS.map((dept, idx) => {
            const isSel = idx === activeIdx;
            return (
              <button
                key={dept.id}
                type="button"
                aria-pressed={isSel}
                onClick={() => {
                  setAutoPlay(false);
                  setZoomed(false);
                  setActiveIdx(idx);
                }}
                className={`rounded-xl px-3 py-2 text-[12.5px] font-semibold border transition-colors cursor-pointer ${
                  isSel
                    ? "border-[#16836B] bg-[#16836B] text-white"
                    : "border-[#E2E4E1] bg-[#F8F7F4] text-[#3F4752] hover:border-[#C7CDD1] hover:text-[#171A1D]"
                }`}
              >
                0{idx + 1} · {t(dept.label)}
              </button>
            );
          })}
        </div>

        {/* Photo tour and voice guide */}
        <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-semibold border cursor-pointer transition-colors ${
                autoPlay
                  ? "bg-[#172A3A] text-white border-[#172A3A]"
                  : "bg-white border-[#C7CDD1] text-[#171A1D] hover:border-[#16836B]"
              }`}
            >
              {autoPlay ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}
              {autoPlay ? t("Pause Tour") : t("Photo tour")}
            </button>

          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-semibold border cursor-pointer transition-colors ${
              voiceOn
                ? "bg-[#16836B] text-white border-[#16836B]"
                : "bg-white border-[#C7CDD1] text-[#171A1D] hover:border-[#16836B]"
            }`}
          >
            {voiceOn ? <Volume2 size={13} aria-hidden /> : <VolumeX size={13} aria-hidden />}
            {voiceOn ? t("Voice On") : t("Voice Guide")}
          </button>
        </div>
      </div>

      {/* Main Photorealistic Architectural Frame */}
      <div className="grid grid-cols-1 min-[1024px]:grid-cols-12 gap-6 items-center">
        <div className="min-[1024px]:col-span-8" data-gsap-clip>
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-[#C7CDD1] bg-[#171A1D]">
            <button type="button" className="absolute inset-0 overflow-hidden"
              aria-label={t("Zoom photograph")} aria-pressed={zoomed}
              onClick={()=>setZoomed(v=>!v)}>
              <AnimatePresence initial={false}>
                <motion.div className="absolute inset-0" key={active.id}
                  initial={{opacity:0}} animate={{opacity:1,scale:zoomed?1.18:1}}
                  exit={{opacity:0}} transition={{duration:.6}}>
                  <Image src={active.image} fill unoptimized alt="" className="object-cover"/>
                </motion.div>
              </AnimatePresence>
            </button>

            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#171A1D]/75 via-[#171A1D]/20 to-transparent p-4 flex items-center justify-between text-[12px] text-white/90">
              <span>{t(active.tag)}</span>
              <span>{t("Illustrative photograph")}</span>
            </div>
          </div>
        </div>

        {/* Clean Department Capabilities & Equipment Readout */}
        <div className="min-[1024px]:col-span-4 rounded-2xl border border-[#E2E4E1] bg-[#F8F7F4] p-6 flex flex-col gap-4 self-stretch justify-between">
          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#172A3A] text-white px-3 py-1 text-[11.5px] font-semibold">
                  {t(active.tag)}
                </span>
                <span className="rounded-full bg-[#C9DDD7]/60 text-[#116653] px-3 py-1 text-[11.5px] font-semibold">
                  {t(active.productLabel)}
                </span>
              </div>

              <h3 className="m-0 text-[22px] font-semibold tracking-tight text-[#171A1D]">
                {t(active.title)}
              </h3>

              <p className="m-0 text-[15px] leading-[1.6] text-[#3F4752]">
                {t(active.description)}
              </p>

              <div className="border-t border-[#E2E4E1] pt-3 flex flex-col gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    {t("Clinical Environment & Equipment")}
                  </div>
                  <div className="text-[13.5px] font-medium text-[#171A1D] mt-0.5">
                    {t(active.equipment)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#16836B]">
                    {t("MEDORO Software Role")}
                  </div>
                  <div className="text-[13.5px] font-medium text-[#172A3A] mt-0.5">
                    {t(active.softwareNote)}
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          <Link
            href={active.href}
            className="home-magnetic inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#16836B] text-white text-[14px] font-semibold hover:bg-[#116653] hover:text-white transition-colors"
          >
            {t("Explore Product")}
            <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
