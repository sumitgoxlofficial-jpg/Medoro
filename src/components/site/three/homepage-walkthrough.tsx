"use client";
import { useCallback } from "react";
import Link from "next/link";
import { ArrowRight, Compass, Navigation, Volume2 } from "lucide-react";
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
import { TourBottomBar, useGuidedTourDirector } from "./tour-director";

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
 * Homepage Sticky Scroll-Hold, Auto-Play & Voice-Guided 3D Hospital Walkthrough:
 * Holds on desktop scroll while moving continuously across all 6 photorealistic rooms,
 * paired with Auto-Play workflow advancement and buyer voice narration.
 */
export function Homepage3DWalkthrough() {
  const t = useT();

  const buildNarration = useCallback(
    (s: EcosystemStation, idx: number, total: number, tr: (x: string) => string) =>
      `${tr("Step")} ${idx + 1} ${tr("of")} ${total}: ${tr(s.title)}. ${tr(s.description)} ${tr(s.integrationNote)}`,
    [],
  );

  const {
    wrapperRef,
    activeId,
    activeIdx,
    activeStep: active,
    autoPlay,
    scrollDriven,
    canPin,
    scrollProgress,
    voiceEnabled,
    isSpeaking,
    stepProgress,
    selectStep,
    toggleAutoPlay,
    toggleScrollHold,
    toggleVoiceGuide,
    replayCurrentVoice,
    restartTour,
  } = useGuidedTourDirector(STATIONS, buildNarration);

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

  return (
    <div ref={wrapperRef} className={scrollDriven ? "min-h-[2500px]" : ""}>
      <div className={`flex flex-col gap-3 ${scrollDriven ? "sticky top-[72px]" : ""}`}>
        {/* Top Department Ribbon */}
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={t("Hospital walkthrough stations")}>
          {STATIONS.map((s) => {
            const on = s.id === activeId;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => selectStep(s.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-[background-color,border-color] duration-150 cursor-pointer border ${
                  on
                    ? "bg-[var(--s-brand)] text-white border-[var(--s-brand)] shadow-sm"
                    : "bg-white text-[var(--s-ink-2)] border-[var(--s-line)] hover:border-[var(--s-brand)] hover:text-[var(--s-ink)]"
                }`}
              >
                <span className={`site-num text-[11px] ${on ? "text-[#8FF0DD]" : "text-[var(--s-brand)]"}`}>
                  {s.tag.slice(0, 2)}
                </span>
                <span>{t(s.label)}</span>
              </button>
            );
          })}
        </div>

        {/* Main Photorealistic Three.js Viewport */}
        <ThreeStage
          buildScene={buildScene}
          hotspots={STATIONS}
          activeId={activeId}
          onSelect={selectStep}
          scrollProgress={scrollDriven ? scrollProgress : null}
          spokenCaption={voiceEnabled ? `${t(active.title)} — ${t(active.description)}` : null}
          isSpeaking={isSpeaking}
          fallbackImage="/three/reception.webp"
          fallbackAlt={t("Medoro 3D connected hospital and pharmacy architecture walkthrough")}
          heightClass="h-[340px] min-[640px]:h-[400px] min-[1024px]:h-[420px]"
          ariaLabel={t("Interactive 3D healthcare facility corridor connecting reception, doctors, laboratory, MRI, hospital pharmacy and retail operations")}
        />

        {/* Bottom Play Button, Product Voice, Scrubber & Sticky Scroll-Hold Dock */}
        <TourBottomBar
          stepNumber={activeIdx + 1}
          totalSteps={STATIONS.length}
          stepLabel={active.title}
          steps={STATIONS}
          autoPlay={autoPlay}
          scrollDriven={scrollDriven}
          canPin={canPin}
          voiceEnabled={voiceEnabled}
          isSpeaking={isSpeaking}
          stepProgress={stepProgress}
          onToggleAutoPlay={toggleAutoPlay}
          onToggleScrollHold={toggleScrollHold}
          onToggleVoice={toggleVoiceGuide}
          onRestart={restartTour}
          onJumpStep={selectStep}
        />

        {/* Synchronized Buyer Outcome Card */}
        <div className="rounded-2xl border border-[var(--s-line)] bg-white p-4 min-[760px]:p-5 grid gap-4 min-[900px]:grid-cols-12 items-center shadow-[0_10px_30px_-18px_rgba(14,22,20,.14)]">
          <div className="min-[900px]:col-span-8 flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--s-brand-tint)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--s-brand)]">
                <Compass size={13} aria-hidden />
                {t(active.tag)}
              </span>
              <span className="text-[13px] font-semibold text-[var(--s-muted)]">{t(active.productName)}</span>
            </div>
            <h3 className="m-0 text-[19px] min-[760px]:text-[20px] font-semibold tracking-[-.01em] text-[var(--s-ink)]">
              {t(active.title)}
            </h3>
            <p className="m-0 text-[14.5px] leading-[1.5] text-[var(--s-ink-2)]">{t(active.description)}</p>
            <p className="m-0 pt-0.5 text-[12.5px] text-[var(--s-muted)] flex items-center gap-1.5">
              <Navigation size={13} aria-hidden className="text-[var(--s-brand)] flex-none" />
              <span>{t(active.integrationNote)}</span>
            </p>
          </div>
          <div className="min-[900px]:col-span-4 flex flex-wrap min-[900px]:justify-end gap-2">
            <button
              type="button"
              onClick={replayCurrentVoice}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[#9FCFC9] bg-[#F2F9F8] text-[#0B5E5B] text-[13px] font-semibold hover:bg-[#E1F1EF] transition-colors cursor-pointer"
            >
              <Volume2 size={15} aria-hidden />
              {t("Explain aloud")}
            </button>
            <Link
              href={active.productHref}
              className="site-link-arrow inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[var(--s-brand)] text-white text-[13.5px] font-semibold hover:bg-[var(--s-brand-ink)] hover:text-white transition-colors"
            >
              {t("Explore {name}", { name: active.productName })}
              <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
