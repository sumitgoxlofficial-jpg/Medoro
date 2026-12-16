"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight, Compass, Crosshair, MessageCircle, Mouse, Pause, Play, Sparkles,
} from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { WA_DEMO } from "@/components/site/brand";
import { WebGLDepthStage, type DepthFocusZone } from "./webgl-depth-stage";

type HeroHotspot = {
  id: string;
  label: string;
  detail: string;
  x: number;
  y: number;
  module: string;
  href: string;
};

type HeroEnvironment = {
  id: string;
  code: string;
  label: string;
  caption: string;
  src: string;
  alt: string;
  profile: "exterior" | "corridor" | "equipment" | "room";
  focus: DepthFocusZone;
  screenThumb: string;
  softwareName: string;
  softwareHref: string;
  hotspots: HeroHotspot[];
};

const HERO_ENVIRONMENTS: HeroEnvironment[] = [
  {
    id: "hospital",
    code: "01",
    label: "Hospital Campus",
    caption: "Daylight glass clinical campus & unified operational architecture",
    src: "/home-media/hero-hospital-architecture.webp",
    alt: "Modern architectural glass hospital building with landscaped entrance canopy",
    profile: "exterior",
    focus: { x: 0.62, y: 0.56, radius: 0.42, strength: 0.85 },
    screenThumb: "/hms/live-demo-overview.webp",
    softwareName: "Medoro HMS",
    softwareHref: "/hospital",
    hotspots: [
      {
        id: "pavilion",
        label: "Multi-Department Clinical Wing",
        detail: "OPD queues, inpatient ward admissions & billing unified cleanly.",
        x: 64,
        y: 38,
        module: "Medoro HMS",
        href: "/hospital",
      },
      {
        id: "canopy",
        label: "Digital Patient Intake Canopy",
        detail: "WhatsApp pre-registration cuts front-desk queues before arrival.",
        x: 57,
        y: 63,
        module: "Hospital Automation",
        href: "/hospital/automation",
      },
    ],
  },
  {
    id: "mri",
    code: "02",
    label: "3T MRI Suite",
    caption: "3.0 Tesla wide-bore magnetic resonance suite with acoustic control bay",
    src: "/three/mri.webp",
    alt: "Photorealistic 3T MRI imaging suite with shielded control console window",
    profile: "equipment",
    focus: { x: 0.6, y: 0.48, radius: 0.34, strength: 0.94 },
    screenThumb: "/hms/live-demo-overview.webp",
    softwareName: "Diagnostic & RIS Scheduling",
    softwareHref: "/hospital/automation",
    hotspots: [
      {
        id: "mri-bore",
        label: "3.0 Tesla Wide-Bore Gantry",
        detail: "Time-slot coordination, modality prep & automated patient reminders.",
        x: 62,
        y: 44,
        module: "Diagnostic Automation",
        href: "/hospital/automation",
      },
      {
        id: "control-bay",
        label: "Motorised Scan Table & Coil",
        detail: "Structured RIS/PACS workflow routing and physician-ready imaging links.",
        x: 52,
        y: 72,
        module: "Medoro HMS",
        href: "/hospital",
      },
    ],
  },
  {
    id: "ct",
    code: "03",
    label: "CT & Radiology",
    caption: "Helical CT & digital radiography suite with workstation integration",
    src: "/home-media/radiology-ct.webp",
    alt: "Modern helical CT scanner and digital X-ray radiology room",
    profile: "equipment",
    focus: { x: 0.66, y: 0.54, radius: 0.34, strength: 0.92 },
    screenThumb: "/site/dashboard.webp",
    softwareName: "Radiology & Lab Dispatch",
    softwareHref: "/hospital/automation",
    hotspots: [
      {
        id: "ct-gantry",
        label: "Helical CT Acquisition Table",
        detail: "Automated order tickets and real-time queue status for waiting patients.",
        x: 72,
        y: 52,
        module: "Hospital Automation",
        href: "/hospital/automation",
      },
      {
        id: "diag-workstation",
        label: "Tech & Radiologist Station",
        detail: "Sample barcoding, scan completion alerts & digital report delivery.",
        x: 52,
        y: 44,
        module: "Medoro HMS",
        href: "/hospital",
      },
    ],
  },
  {
    id: "ot",
    code: "04",
    label: "Operation Theatre",
    caption: "Laminar-airflow surgical theatre integrated with IPD & central dispensary",
    src: "/home-media/operation-theatre.webp",
    alt: "Laminar-airflow surgical operating suite with anaesthesia workstation and dual boom lights",
    profile: "room",
    focus: { x: 0.5, y: 0.56, radius: 0.36, strength: 0.88 },
    screenThumb: "/site/dist-dashboard.webp",
    softwareName: "IPD, OT & PharmaFlow",
    softwareHref: "/pharmaflow",
    hotspots: [
      {
        id: "surgical-table",
        label: "Laminar-Flow Operating Zone",
        detail: "OT slot blocking, sterile kit readiness & inpatient charge capture.",
        x: 58,
        y: 62,
        module: "Medoro HMS",
        href: "/hospital",
      },
      {
        id: "anaesthesia",
        label: "Surgical Boom & Anaesthesia Sync",
        detail: "Immediate e-Rx requisition to hospital pharmacy via PharmaFlow.",
        x: 64,
        y: 36,
        module: "Medoro PharmaFlow",
        href: "/pharmaflow",
      },
    ],
  },
];

function getTimeGreetingKey(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good Morning · Welcome to Medoro";
  if (hr < 17) return "Good Afternoon · Welcome to Medoro";
  return "Good Evening · Welcome to Medoro";
}

const emptySubscribe = () => () => {};

/**
 * Full-Bleed Architectural Flagship Hero ($10k+ Enterprise Craft):
 * - Edge-to-edge live Three.js WebGL 3D depth-displacement stage with pointer camera orbit
 * - Editorial time-aware Welcome Greeting + masked headline reveal on every visit
 * - Interactive spatial equipment hotspots that zoom & focus the 3D WebGL viewport
 * - Minimal frosted lower-edge scene director & live software dock (zero middle clutter)
 */
export function CinematicHeroStage() {
  const t = useT();
  const lang = useLang();

  const [envIdx, setEnvIdx] = useState(0);
  const [autoCycle, setAutoCycle] = useState(true);
  const [activeSpotId, setActiveSpotId] = useState<string | null>(null);
  const greetingKey = useSyncExternalStore(
    emptySubscribe,
    getTimeGreetingKey,
    () => "Welcome to Medoro · Healthcare Architecture",
  );

  useEffect(() => {
    if (!autoCycle) return;
    const id = window.setInterval(() => {
      setActiveSpotId(null);
      setEnvIdx((cur) => (cur + 1) % HERO_ENVIRONMENTS.length);
    }, 6800);
    return () => window.clearInterval(id);
  }, [autoCycle]);

  const env = HERO_ENVIRONMENTS[envIdx] ?? HERO_ENVIRONMENTS[0];
  const focusedSpot = env.hotspots.find((h) => h.id === activeSpotId) ?? null;

  const zoom = focusedSpot ? 1.18 : 1.03;
  const focusOrigin = focusedSpot
    ? { x: focusedSpot.x / 100, y: focusedSpot.y / 100 }
    : { x: 0.56, y: 0.48 };

  const selectEnvironment = (idx: number) => {
    setAutoCycle(false);
    setActiveSpotId(null);
    setEnvIdx(idx);
  };

  return (
    <section
      id="hero"
      aria-labelledby="hero-title"
      className="relative w-full min-h-[calc(100svh-68px)] flex flex-col justify-between overflow-hidden bg-[#0E161D] text-white border-b border-[#E2E4E1]"
    >
      {/* Full-Bleed Three.js 3D Depth Stage + Optical Camera Control */}
      <div data-hero-media className="absolute inset-0">
        <WebGLDepthStage
          src={env.src}
          alt={t(env.alt)}
          profile={env.profile}
          focus={env.focus}
          zoom={zoom}
          focusOrigin={focusOrigin}
          parallaxIntensity={1.15}
          globalPointer
          priority
          className="w-full h-full"
        />
        {/* Clean Left & Bottom Scrim — keeps right 62% hospital/MRI architecture crystal sharp */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(100deg, rgba(11,17,22,0.9) 0%, rgba(11,17,22,0.68) 34%, rgba(11,17,22,0.2) 64%, rgba(11,17,22,0.04) 100%)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%]"
          style={{
            background:
              "linear-gradient(to top, rgba(11,17,22,0.88) 0%, rgba(11,17,22,0.36) 52%, transparent 100%)",
          }}
        />
      </div>

      {/* Interactive 3D Equipment Hotspots on the Live Stage (Desktop / Tablet) */}
      <div className="pointer-events-none absolute inset-0 z-20 hidden min-[960px]:block">
        {env.hotspots.map((spot) => {
          const isSelected = activeSpotId === spot.id;
          return (
            <div
              key={`${env.id}-${spot.id}`}
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2"
            >
              <button
                type="button"
                onClick={() => {
                  setAutoCycle(false);
                  setActiveSpotId(isSelected ? null : spot.id);
                }}
                aria-label={t(spot.label)}
                aria-expanded={isSelected}
                className="group relative flex items-center gap-2 rounded-full border border-white/35 bg-[#0E161D]/72 hover:bg-[#16836B] backdrop-blur-md pl-2 pr-3 py-1.5 text-[12px] font-semibold text-white shadow-[0_12px_28px_rgba(0,0,0,0.4)] transition-all cursor-pointer"
              >
                <span className="relative flex size-3.5 items-center justify-center">
                  <span className="home-locator-ring absolute inset-0 rounded-full bg-[#34D399]" />
                  <span className="relative size-2 rounded-full bg-[#34D399] group-hover:bg-white" />
                </span>
                <span>{t(spot.label)}</span>
              </button>

              <AnimatePresence>
                {isSelected && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="mt-2.5 w-[270px] rounded-2xl border border-white/20 bg-[#0E161D]/92 backdrop-blur-xl p-3.5 text-left shadow-2xl"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6EE7B7]">
                      <span>{t(spot.module)}</span>
                      <Crosshair size={12} aria-hidden />
                    </div>
                    <p className="mt-1.5 mb-2 text-[12.5px] leading-[1.5] text-white/85">
                      {t(spot.detail)}
                    </p>
                    <a
                      href={spot.href}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-white hover:text-[#6EE7B7] no-underline"
                    >
                      <span>{t("Explore Product")}</span>
                      <ArrowRight size={12} aria-hidden />
                    </a>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {/* Main Content Grid — Clean Left Editorial Focus + Unobstructed Right 3D Stage */}
      <div className="pointer-events-none relative z-10 w-full max-w-[1320px] mx-auto px-6 max-[640px]:px-4 pt-[clamp(32px,6vh,72px)] pb-6 flex-1 flex flex-col justify-center">
        <div className="pointer-events-auto max-w-[600px] flex flex-col items-start gap-5">
          {/* Dynamic Editorial Welcome Greeting Ribbon */}
          <div
            data-hero-badge
            className="inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-[#0E161D]/70 backdrop-blur-md px-4 py-1.5 text-[12.5px] font-medium text-[#E8ECEF] shadow-[0_8px_24px_rgba(0,0,0,0.28)]"
          >
            <span className="size-2 rounded-full bg-[#34D399] animate-pulse" />
            <span>{t(greetingKey)}</span>
            <Sparkles size={13} className="text-[#6EE7B7]" aria-hidden />
          </div>

          <h1
            id="hero-title"
            className="site-display m-0 text-[clamp(38px,5.2vw,66px)] leading-[1.02] tracking-[-0.028em] text-white"
          >
            <span className="block overflow-hidden">
              <span data-hero-line className="block">
                {t("The Future of Healthcare")}
              </span>
            </span>
            <span className="block overflow-hidden">
              <span data-hero-line className="block">
                {t("Is")}{" "}
                <span className="home-editorial-italic text-[#A7F3D0]">{t("Connected.")}</span>
              </span>
            </span>
          </h1>

          <p
            data-hero-sub
            className="m-0 text-[clamp(16px,1.35vw,19px)] leading-[1.6] text-white/86 max-w-[530px]"
          >
            {t("MEDORO connects hospital management, patient workflows and healthcare operations through intelligent technology.")}
          </p>

          {/* Two Executive Primary CTAs */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              data-hero-cta
              href="#products"
              className="home-magnetic inline-flex items-center gap-2 rounded-full bg-[#16836B] hover:bg-[#126D59] px-6 py-3.5 text-[14.5px] font-semibold text-white no-underline shadow-[0_14px_34px_rgba(22,131,107,0.42)] transition-colors"
            >
              <Compass size={17} aria-hidden />
              <span>{t("Explore Our Solutions")}</span>
            </a>

            <a
              data-hero-cta
              href={`${WA_DEMO}?text=${encodeURIComponent(
                lang === "hi"
                  ? "नमस्ते Medoro टीम, मुझे Medoro HMS / Pharmacy / Distribution का डेमो देखना है।"
                  : "Hi Medoro team, I would like to book a demo for our healthcare operations.",
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="home-magnetic inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/12 hover:bg-white hover:text-[#171A1D] backdrop-blur-md px-6 py-3.5 text-[14.5px] font-semibold text-white no-underline transition-colors"
            >
              <MessageCircle size={17} aria-hidden />
              <span>{t("Book a Demo")}</span>
            </a>
          </div>

          <div
            data-hero-sub
            className="hidden min-[960px]:inline-flex items-center gap-2 pt-1 text-[12px] font-medium text-white/70"
          >
            <Mouse size={14} className="text-[#6EE7B7]" aria-hidden />
            <span>{t("Move pointer to orbit 3D camera · Click beacons to zoom into equipment")}</span>
          </div>
        </div>
      </div>

      {/* Bottom Architectural Scene Bar + Minimal Frosted UI Dock */}
      <div className="relative z-20 w-full max-w-[1320px] mx-auto px-6 max-[640px]:px-4 pb-6">
        <div className="flex flex-col min-[1040px]:flex-row min-[1040px]:items-end justify-between gap-4 min-[1040px]:pr-[132px]">
          {/* Scene Switcher Pills + Auto-Director Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            {HERO_ENVIRONMENTS.map((item, idx) => {
              const active = idx === envIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectEnvironment(idx)}
                  aria-pressed={active}
                  className={`group inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-[12.5px] font-semibold backdrop-blur-md transition-all cursor-pointer ${
                    active
                      ? "border-[#34D399]/60 bg-white text-[#171A1D] shadow-lg"
                      : "border-white/22 bg-[#0E161D]/65 text-white/85 hover:border-white/50 hover:bg-[#0E161D]/85"
                  }`}
                >
                  <span className={`font-mono text-[11px] ${active ? "text-[#16836B]" : "text-white/55"}`}>
                    {item.code}
                  </span>
                  <span>{t(item.label)}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setAutoCycle((v) => !v)}
              aria-label={autoCycle ? t("Pause environment tour") : t("Play environment tour")}
              className="inline-flex items-center justify-center size-9 rounded-full border border-white/25 bg-[#0E161D]/70 hover:bg-[#0E161D] backdrop-blur-md text-white cursor-pointer transition-colors"
            >
              {autoCycle ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}
            </button>
          </div>

          {/* Low-Profile Interactive Software Preview Dock (Zero Stage Clutter) */}
          <div
            data-hero-devices
            className="flex items-center gap-3.5 rounded-2xl border border-white/20 bg-[#0E161D]/78 backdrop-blur-xl p-2.5 pr-4 shadow-[0_20px_50px_rgba(0,0,0,0.45)] max-w-[390px]"
          >
            <div className="relative w-[96px] h-[60px] shrink-0 overflow-hidden rounded-lg border border-white/20 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={env.screenThumb}
                alt={t(env.softwareName)}
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="min-w-0 flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6EE7B7]">
                {t(env.softwareName)}
              </span>
              <p className="m-0 text-[12px] leading-[1.35] text-white/80 line-clamp-2">
                {t(env.caption)}
              </p>
              <a
                href="#product-demo"
                className="inline-flex items-center gap-1 mt-0.5 text-[12px] font-semibold text-white hover:text-[#6EE7B7] no-underline"
              >
                <span>{t("Experience Our Products")}</span>
                <ArrowRight size={12} aria-hidden />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
