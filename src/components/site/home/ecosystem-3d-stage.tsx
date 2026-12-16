"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight, Camera, Film, Pause, Play, Volume2, VolumeX,
} from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { speakNarration, stopNarration, warmProductVoices } from "@/components/site/three/voice-narrator";
import { DocumentaryVideo } from "./documentary-video";
import { WebGLDepthStage } from "./webgl-depth-stage";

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
  hotspot: { x: number; y: number; title: string };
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
    image: "/three/reception.webp",
    voiceText:
      "At hospital reception, patients check in via WhatsApp booking confirmation or counter registration without paper queues.",
    hotspot: { x: 46, y: 54, title: "Front-Desk HMS Terminals" },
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
    image: "/home-media/nursing-corridor.webp",
    voiceText:
      "Nursing stations keep clinical staff updated on ward bed occupancy, patient vitals and scheduled rounds.",
    hotspot: { x: 52, y: 45, title: "Mobile Charting & Ward Desk" },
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
    image: "/three/lab.webp",
    voiceText:
      "In the diagnostic laboratory, automated analysers process barcoded patient samples and deliver digital reports securely.",
    hotspot: { x: 38, y: 46, title: "Automated Biochemistry Analyser" },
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
    image: "/home-media/radiology-ct.webp",
    voiceText:
      "CT and digital X-ray rooms stay aligned with outpatient slot schedules and automated prep reminders.",
    hotspot: { x: 56, y: 50, title: "Helical CT Gantry & X-Ray Crane" },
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
    image: "/three/mri.webp",
    voiceText:
      "MRI suites receive structured appointment coordination so imaging queues remain predictable.",
    hotspot: { x: 58, y: 48, title: "Wide-Bore MRI Scanner & Table" },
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
    image: "/home-media/icu-ward.webp",
    voiceText:
      "Intensive care units stay connected with inpatient bed management and pharmacy supply workflows.",
    hotspot: { x: 68, y: 38, title: "Vitals Monitor & Infusion Pumps" },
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
    image: "/home-media/operation-theatre.webp",
    voiceText:
      "Operation theatres coordinate procedure scheduling and surgical pharmacy inventory inside Medoro HMS.",
    hotspot: { x: 52, y: 35, title: "Surgical Lighting & Anaesthesia System" },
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
    image: "/three/hospital-pharmacy.webp",
    voiceText:
      "At the hospital pharmacy, PharmaFlow guides pharmacist verification, medicine packing and patient queue notifications.",
    hotspot: { x: 48, y: 52, title: "Pharmacist Verification Terminals" },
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
    image: "/three/retail-pharmacy.webp",
    voiceText:
      "Medoro Pharmacy and Medoro Distribution power counter GST billing, batch expiry tracking and wholesale supply chains.",
    hotspot: { x: 56, y: 58, title: "Barcode POS & Inventory Counter" },
  },
];

/**
 * Connected Healthcare Clinical Environments & Operation Theatre Tour (Section 11):
 * - Smooth architectural curtain wipe (`data-gsap-clip`) + slow optical dolly zoom (`data-optical-dolly`)
 * - Coordinated Framer Motion image & panel crossfades on department switches
 * - Pulsing locator hotspot marker, Auto-Play tour, Documentary Film mode & Voice Guide
 */
export function Ecosystem3DStage() {
  const t = useT();
  const lang = useLang();
  const [activeIdx, setActiveIdx] = useState(0);
  const [viewMode, setViewMode] = useState<"photo" | "film">("photo");
  const [autoPlay, setAutoPlay] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [hotspotZoomed, setHotspotZoomed] = useState(false);

  const active = DEPARTMENTS[activeIdx] ?? DEPARTMENTS[0];

  useEffect(() => {
    if (!autoPlay || viewMode === "film") return;
    const id = window.setInterval(() => {
      setActiveIdx((cur) => (cur + 1) % DEPARTMENTS.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, [autoPlay, viewMode]);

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
            const isSel = idx === activeIdx && viewMode === "photo";
            return (
              <button
                key={dept.id}
                type="button"
                aria-pressed={isSel}
                onClick={() => {
                  setViewMode("photo");
                  setAutoPlay(false);
                  setHotspotZoomed(false);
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

        {/* Media Mode + Documentary Playback + Voice Guide */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E2E4E1] bg-[#F0F0EC] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("photo")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${
                viewMode === "photo" ? "bg-white text-[#171A1D] shadow-xs" : "text-[#64748B]"
              }`}
            >
              <Camera size={13} aria-hidden />
              {t("Environments")}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("film")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${
                viewMode === "film" ? "bg-white text-[#171A1D] shadow-xs" : "text-[#64748B]"
              }`}
            >
              <Film size={13} aria-hidden />
              {t("Documentary Reel")}
            </button>
          </div>

          {viewMode === "photo" && (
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
              {autoPlay ? t("Pause Tour") : t("Auto-Play Tour")}
            </button>
          )}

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
            {viewMode === "film" ? (
              <DocumentaryVideo
                webmSrc="/home-media/hospital-departments-reel.webm"
                posterSrc="/three/lab.webp"
                alt={t("Connected hospital departments documentary film")}
                className="w-full h-full object-cover"
              />
            ) : (
              <>
                <WebGLDepthStage
                  src={active.image}
                  alt={t(active.title)}
                  profile={active.id === "mri" || active.id === "ct" ? "equipment" : active.id === "ot" || active.id === "icu" ? "room" : "corridor"}
                  focus={{ x: active.hotspot.x / 100, y: active.hotspot.y / 100, radius: 0.34, strength: 0.9 }}
                  zoom={hotspotZoomed ? 1.2 : 1.03}
                  focusOrigin={{ x: active.hotspot.x / 100, y: active.hotspot.y / 100 }}
                  parallaxIntensity={1.15}
                  className="w-full h-full"
                />
                {/* Authentic Equipment Callout Tag with Pulsing Locator & Zoom-to-Subject Control */}
                <motion.button
                  key={`pin-${active.id}`}
                  type="button"
                  onClick={() => setHotspotZoomed((z) => !z)}
                  aria-pressed={hotspotZoomed}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35, delay: 0.12 }}
                  style={{ left: `${active.hotspot.x}%`, top: `${active.hotspot.y}%` }}
                  className={`hidden sm:flex -translate-x-1/2 -translate-y-1/2 absolute z-10 items-center gap-2 rounded-full backdrop-blur-md border px-3 py-1.5 shadow-lg text-[12px] font-semibold cursor-pointer transition-colors ${
                    hotspotZoomed
                      ? "bg-[#16836B] border-[#16836B] text-white"
                      : "bg-white/95 border-[#C7CDD1] text-[#171A1D] hover:border-[#16836B]"
                  }`}
                >
                  <span className="relative flex size-2.5">
                    <span className={`home-locator-ring absolute inline-flex h-full w-full rounded-full ${hotspotZoomed ? "bg-white" : "bg-[#16836B]"}`} />
                    <span className={`relative inline-flex rounded-full size-2.5 ${hotspotZoomed ? "bg-white" : "bg-[#16836B]"}`} />
                  </span>
                  <span>{t(active.hotspot.title)}</span>
                </motion.button>
              </>
            )}

            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#171A1D]/75 via-[#171A1D]/20 to-transparent p-4 flex items-center justify-between text-[12px] text-white/90">
              <span>{t(active.tag)}</span>
              <span>{viewMode === "film" ? t("Optical Clinical Sequence") : t("Architectural Reference")}</span>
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
