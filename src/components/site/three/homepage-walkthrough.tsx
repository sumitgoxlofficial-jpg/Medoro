"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Compass, Lock, Navigation, Unlock } from "lucide-react";
import type * as ThreeTypes from "three";
import { useT } from "@/lib/i18n-client";
import {
  buildConsultationSuite,
  buildDiagnosticLabBench,
  buildHospitalPharmacyBay,
  buildHospitalShell,
  buildMriImagingRoom,
  buildReceptionDesk,
  buildRetailChemistStation,
  createSharedPBR,
  type SceneAnimHandles,
} from "./medical-models";
import { type CameraHotspot, ThreeStage } from "./three-stage";

type THREE = typeof ThreeTypes;

interface EcosystemStation extends CameraHotspot {
  productName: string;
  productHref: string;
  integrationNote: string;
}

const STATIONS: EcosystemStation[] = [
  {
    id: "reception",
    label: "Reception",
    tag: "01 · Front Desk",
    title: "Hospital Reception & Patient Intake",
    description: "Patients check in via WhatsApp self-registration or front-desk reception without waiting for manual paper entry.",
    productName: "Medoro Hospital Automation",
    productHref: "/hospital/automation",
    integrationNote: "Connects WhatsApp slot booking & queue tokens with hospital reception schedules.",
    camPos: [0.0, 1.88, 4.35],
    lookAt: [0.0, 1.82, 0.0],
    pinPos: [0.05, 1.52, 0.35],
  },
  {
    id: "doctor",
    label: "Doctor Room",
    tag: "02 · OPD Desk",
    title: "Consultation Room & Digital e-Rx",
    description: "Clinicians review unified UHID history, vitals, and examination findings before issuing structured e-Prescriptions.",
    productName: "Medoro HMS",
    productHref: "/hospital",
    integrationNote: "Real clinical workspaces for UHID, SOAP notes, OPD queues and IPD orders.",
    camPos: [7.6, 1.88, 4.25],
    lookAt: [7.4, 1.78, 0.0],
    pinPos: [6.75, 1.56, 0.38],
  },
  {
    id: "lab",
    label: "Diagnostic Lab",
    tag: "03 · Pathology LIS",
    title: "Clinical Laboratory & Auto-Analyzers",
    description: "Barcoded specimens route through LIS analyzers with structured sample tracking and verified report publishing.",
    productName: "Medoro HMS LIS",
    productHref: "/hospital",
    integrationNote: "Links doctor lab orders directly to sample verification and billing folios.",
    camPos: [15.2, 1.88, 4.25],
    lookAt: [15.1, 1.80, 0.0],
    pinPos: [14.2, 1.75, 0.38],
  },
  {
    id: "imaging",
    label: "MRI & Imaging",
    tag: "04 · Radiology RIS",
    title: "Radiology Suite & MRI / CT Diagnostics",
    description: "Imaging slots, modality prep instructions, and scan status stay synchronized across clinical and patient desks.",
    productName: "Medoro Hospital Automation",
    productHref: "/hospital/automation",
    integrationNote: "Schedules diagnostic slots and delivers expiring, verified report access.",
    camPos: [22.8, 1.92, 4.25],
    lookAt: [22.8, 1.85, 0.0],
    pinPos: [23.4, 2.08, 0.38],
  },
  {
    id: "pharmacy-rx",
    label: "Hospital Pharmacy",
    tag: "05 · PharmaFlow",
    title: "Hospital Dispensary & Queue Control",
    description: "Signed e-Prescriptions arrive on pharmacy terminals for verification, FEFO preparation, and live token calling.",
    productName: "Medoro PharmaFlow",
    productHref: "/pharmaflow",
    integrationNote: "Receives e-Prescriptions via supported integrations so preparation starts before arrival.",
    camPos: [30.4, 1.88, 4.25],
    lookAt: [30.4, 1.82, 0.0],
    pinPos: [30.15, 1.58, 0.38],
  },
  {
    id: "retail-supply",
    label: "Pharmacy & Supply",
    tag: "06 · Counter & Godown",
    title: "Retail Pharmacy & Wholesale Resupply",
    description: "Counter GST billing, batch expiry tracking, and pharmaceutical distribution godowns keep essential medicines stocked.",
    productName: "Medoro Pharmacy & Distribution",
    productHref: "/pharmacy",
    integrationNote: "Deployable standalone at retail stores or wholesale godowns with offline resilience.",
    camPos: [38.0, 1.88, 4.25],
    lookAt: [38.0, 1.82, 0.0],
    pinPos: [37.9, 1.55, 0.38],
  },
];

/**
 * Homepage Scroll-Driven & Interactive 3D Hospital Walkthrough:
 * One continuous architectural corridor with PBR reception, consultation suite, LIS lab bench,
 * MRI scanner suite, PharmaFlow dispensary, and Retail chemist station.
 */
export function Homepage3DWalkthrough() {
  const t = useT();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string>(STATIONS[0].id);
  const [scrollDriven, setScrollDriven] = useState(true);
  const [scrollProgress, setScrollProgress] = useState<number>(0);

  const buildScene = useCallback((THREE: THREE, scene: ThreeTypes.Scene): SceneAnimHandles => {
    const mats = createSharedPBR(THREE);
    const anim: SceneAnimHandles = {};

    scene.add(buildHospitalShell(THREE, mats, 56, 12, 19));
    scene.add(buildReceptionDesk(THREE, mats, 0, 0, anim));
    scene.add(buildConsultationSuite(THREE, mats, 7.6, 0, anim));
    scene.add(buildDiagnosticLabBench(THREE, mats, anim, 15.2, 0));
    scene.add(buildMriImagingRoom(THREE, mats, anim, 22.8, 0));
    scene.add(buildHospitalPharmacyBay(THREE, mats, 30.4, 0, anim));
    scene.add(buildRetailChemistStation(THREE, mats, anim, 38.0, 0));

    return anim;
  }, []);

  useEffect(() => {
    if (!scrollDriven) return;
    const onScroll = () => {
      const el = wrapperRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      // Start at 0 (Reception) when scrolled to section top, advance smoothly through all 6 bays along sticky track
      const span = Math.max(1, el.offsetHeight - window.innerHeight * 0.72);
      const passed = Math.max(0, 60 - r.top);
      const rawP = Math.max(0, Math.min(1, passed / span));
      // Gently dwell on each room center while scrolling so camera frames complete suites cleanly
      const segs = STATIONS.length - 1;
      const scaled = rawP * segs;
      const base = Math.floor(scaled);
      const local = scaled - base;
      const smoothLocal = local < 0.2 ? 0 : local > 0.8 ? 1 : (local - 0.2) / 0.6;
      const p = Math.min(1, (base + smoothLocal) / segs);
      setScrollProgress(p);
      const idx = Math.min(segs, Math.max(0, Math.round(p * segs)));
      setActiveId(STATIONS[idx].id);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [scrollDriven]);

  const selectStation = (id: string) => {
    setScrollDriven(false);
    setActiveId(id);
  };

  const active = STATIONS.find((s) => s.id === activeId) ?? STATIONS[0];

  return (
    <div ref={wrapperRef} className="min-[1024px]:min-h-[1180px]">
      <div className="min-[1024px]:sticky min-[1024px]:top-20 flex flex-col gap-5">
      {/* Top Department Ribbon & Scroll-Sync Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={t("Hospital walkthrough stations")}>
          {STATIONS.map((s) => {
            const on = s.id === activeId;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => selectStation(s.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13.5px] font-semibold transition-all cursor-pointer border ${
                  on
                    ? "bg-[var(--s-brand)] text-white border-[var(--s-brand)] shadow-sm"
                    : "bg-white text-[var(--s-ink-2)] border-[var(--s-line)] hover:border-[var(--s-brand)] hover:text-[var(--s-ink)]"
                }`}
              >
                <span className={`site-num text-[11.5px] ${on ? "text-[#8FF0DD]" : "text-[var(--s-brand)]"}`}>
                  {s.tag.slice(0, 2)}
                </span>
                <span>{t(s.label)}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setScrollDriven((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold border cursor-pointer transition-colors ${
            scrollDriven
              ? "bg-[#F2F9F8] text-[var(--s-brand)] border-[#B7DCD7]"
              : "bg-white text-[var(--s-ink-2)] border-[var(--s-line)] hover:border-[var(--s-brand)]"
          }`}
        >
          {scrollDriven ? <Unlock size={14} aria-hidden /> : <Lock size={14} aria-hidden />}
          {scrollDriven ? t("Scroll camera active") : t("Resume scroll tour")}
        </button>
      </div>

      {/* Main PBR Three.js Architectural Viewport */}
      <ThreeStage
        buildScene={buildScene}
        hotspots={STATIONS}
        activeId={activeId}
        onSelect={selectStation}
        scrollProgress={scrollDriven ? scrollProgress : null}
        fallbackImage="/three/reception.webp"
        fallbackAlt={t("Medoro 3D connected hospital and pharmacy architecture walkthrough")}
        ariaLabel={t("Interactive 3D healthcare facility corridor connecting reception, doctors, laboratory, MRI, hospital pharmacy and retail operations")}
      />

      {/* Synchronized Semantic HTML Info Deck for Current 3D Department */}
      <div className="rounded-2xl border border-[var(--s-line)] bg-white p-5 min-[760px]:p-6 grid gap-5 min-[900px]:grid-cols-12 items-center shadow-[0_10px_30px_-18px_rgba(14,22,20,.14)]">
        <div className="min-[900px]:col-span-8 flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--s-brand-tint)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--s-brand)]">
              <Compass size={13} aria-hidden />
              {t(active.tag)}
            </span>
            <span className="text-[13px] font-semibold text-[var(--s-muted)]">{t(active.productName)}</span>
          </div>
          <h3 className="m-0 text-[21px] font-semibold tracking-[-.01em] text-[var(--s-ink)]">{t(active.title)}</h3>
          <p className="m-0 text-[15px] leading-[1.55] text-[var(--s-ink-2)]">{t(active.description)}</p>
          <p className="m-0 pt-1 text-[13px] text-[var(--s-muted)] flex items-center gap-1.5">
            <Navigation size={13} aria-hidden className="text-[var(--s-brand)] flex-none" />
            <span>{t(active.integrationNote)}</span>
          </p>
        </div>
        <div className="min-[900px]:col-span-4 flex flex-wrap min-[900px]:justify-end gap-2.5">
          <Link
            href={active.productHref}
            className="site-link-arrow inline-flex items-center gap-2 h-11 px-4 rounded-lg bg-[var(--s-brand)] text-white text-[14.5px] font-semibold hover:bg-[var(--s-brand-ink)] hover:text-white transition-colors"
          >
            {t("Explore {name}", { name: active.productName })}
            <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
    </div>
  );
}
