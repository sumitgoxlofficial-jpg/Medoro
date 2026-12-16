"use client";

import { useState } from "react";
import {
  ArrowRight, Compass, Hospital, MessageCircle, Pill, PlayCircle, ScanBarcode, Warehouse,
} from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { WA_DEMO } from "@/components/site/brand";
import { DocumentaryVideo } from "./documentary-video";
import { RealisticDeviceShowcase } from "./device-mockups";
import type { MedoroProductId } from "./ui-canvas-textures";

type HeroTab = {
  id: MedoroProductId;
  label: string;
  title: string;
  subtitle: string;
  href: string;
  Icon: typeof Hospital;
};

const HERO_TABS: HeroTab[] = [
  {
    id: "hms",
    label: "HMS",
    title: "Medoro HMS",
    subtitle: "OPD, wards, IPD billing & clinical schedules",
    href: "/hospital",
    Icon: Hospital,
  },
  {
    id: "automation",
    label: "Automation",
    title: "Medoro Hospital Automation",
    subtitle: "WhatsApp booking, queues & diagnostic report delivery",
    href: "/hospital/automation",
    Icon: MessageCircle,
  },
  {
    id: "pharmaflow",
    label: "PharmaFlow",
    title: "Medoro PharmaFlow",
    subtitle: "e-Rx dispensary queue & collection scheduling",
    href: "/pharmaflow",
    Icon: Pill,
  },
  {
    id: "pharmacy",
    label: "Pharmacy",
    title: "Medoro Pharmacy",
    subtitle: "POS counter billing, FEFO batches & GST returns",
    href: "/pharmacy",
    Icon: ScanBarcode,
  },
  {
    id: "distribution",
    label: "Distribution",
    title: "Medoro Distribution",
    subtitle: "Wholesale billing, credit limits & warehouse dispatch",
    href: "/distribution",
    Icon: Warehouse,
  },
];

/**
 * Architectural Full-Bleed Hospital Documentary Hero (Sections 4 & 6):
 * - Automatic GSAP timeline entrance on initial load, refresh, and direct visits (`data-hero-*`)
 * - Coordinated fine-pointer perspective parallax on desktop hardware showcase
 * - Framer Motion simultaneous Laptop + Smartphone interface transitions
 */
export function CinematicHeroStage() {
  const t = useT();
  const lang = useLang();
  const [activeId, setActiveId] = useState<MedoroProductId>("hms");
  const active = HERO_TABS.find((item) => item.id === activeId) ?? HERO_TABS[0];

  return (
    <section
      id="hero"
      aria-labelledby="hero-title"
      className="relative bg-[#F8F7F4] border-b border-[#E2E4E1] pt-5 pb-[clamp(40px,5vw,72px)]"
    >
      <div className="max-w-[1320px] mx-auto px-6 max-[640px]:px-4">
        <div className="relative overflow-hidden rounded-[28px] border border-[#C7CDD1] bg-[#171A1D] shadow-[0_32px_90px_-36px_rgba(23,42,58,0.34)]">
          {/* Authentic Daylight Architectural Hospital Video + Fallbacks */}
          <div data-hero-media className="absolute inset-0">
            <DocumentaryVideo
              webmSrc="/home-media/hero-arrival-reel.webm"
              mp4Src="/site/hospital-hero-loop.mp4"
              posterSrc="/home-media/hero-hospital-architecture.webp"
              alt={t("Modern hospital pavilion architecture and patient arrival hall")}
              className="w-full h-full object-cover object-center opacity-90"
            />
            <div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-r from-[#171A1D]/92 via-[#172A3A]/78 to-[#171A1D]/45"
            />
            <div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-t from-[#171A1D]/85 via-transparent to-[#171A1D]/30"
            />
          </div>

          {/* Editorial Split Composition */}
          <div className="relative z-10 grid grid-cols-1 min-[1040px]:grid-cols-12 gap-x-8 gap-y-8 items-center p-[clamp(24px,4.2vw,56px)] min-[1040px]:min-h-[600px]">
            {/* Left Line-Masked Typography & Magnetic CTAs */}
            <div className="min-[1040px]:col-span-6 flex flex-col items-start gap-5 text-white">
              <div
                data-hero-badge
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#171A1D]/65 backdrop-blur-md px-3.5 py-1.5 text-[12.5px] font-medium text-[#F0F0EC]"
              >
                <span className="size-2 rounded-full bg-[#16836B]" />
                <span>{t("Medoro Healthcare Technology")}</span>
              </div>

              <h1
                id="hero-title"
                className="site-display m-0 text-[clamp(36px,4.5vw,58px)] leading-[1.04] tracking-[-0.025em] text-white"
              >
                <span className="block overflow-hidden">
                  <span data-hero-line className="block">
                    {t("The Future of Healthcare")}
                  </span>
                </span>
                <span className="block overflow-hidden">
                  <span data-hero-line className="block">
                    {t("Is")}{" "}
                    <span className="home-editorial-italic text-[#C9DDD7]">{t("Connected.")}</span>
                  </span>
                </span>
              </h1>

              <p
                data-hero-sub
                className="m-0 text-[clamp(16px,1.35vw,18.5px)] leading-[1.6] text-white/85 max-w-[540px]"
              >
                {t("MEDORO connects hospital management, patient workflows and healthcare operations through intelligent technology.")}
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href="#products"
                  data-hero-cta
                  className="home-magnetic inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-[#16836B] text-white text-[15px] font-semibold transition-colors hover:bg-[#116653] hover:text-white shadow-[0_12px_28px_-10px_rgba(22,131,107,0.75)]"
                >
                  <Compass size={17} aria-hidden />
                  {t("Explore Our Solutions")}
                </a>
                <a
                  href="#product-demo"
                  data-hero-cta
                  className="home-magnetic inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-white text-[#171A1D] text-[15px] font-semibold transition-colors hover:bg-[#F0F0EC] hover:text-[#171A1D]"
                >
                  {t("Experience Our Products")}
                  <ArrowRight size={16} aria-hidden />
                </a>
                <a
                  href={WA_DEMO}
                  data-hero-cta
                  className="home-magnetic inline-flex items-center gap-2 h-12 px-4 rounded-xl border border-white/35 bg-[#171A1D]/55 backdrop-blur-sm text-white text-[14.5px] font-semibold transition-colors hover:bg-white/15 hover:text-white"
                >
                  <MessageCircle size={16} aria-hidden className="text-[#C9DDD7]" />
                  {t("Book a Demo")}
                </a>
              </div>

              <a
                href="#videos"
                data-hero-cta
                className="inline-flex items-center gap-2 text-[14px] font-medium text-[#C9DDD7] hover:text-white underline underline-offset-4 decoration-white/30"
              >
                <PlayCircle size={16} aria-hidden />
                {t("Watch product videos")}
              </a>
            </div>

            {/* Right Authentic MEDORO Software Hardware Frame */}
            <div data-hero-devices className="min-[1040px]:col-span-6 flex flex-col gap-3">
              {/* Architectural Switcher Bar */}
              <div className="rounded-2xl border border-white/20 bg-[#171A1D]/80 backdrop-blur-md p-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 px-2 min-w-0">
                  <span className="size-2 rounded-full bg-[#16836B] flex-none" />
                  <span className="text-[12.5px] font-semibold text-white truncate">
                    {t(active.title)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {HERO_TABS.map(({ id, label, Icon }) => {
                    const selected = id === activeId;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setActiveId(id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold cursor-pointer transition-colors ${
                          selected
                            ? "bg-white text-[#171A1D] shadow-xs"
                            : "text-white/80 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <Icon size={12.5} aria-hidden />
                        <span>{t(label)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Crisp Realistic Laptop + Mobile Software Frame */}
              <div className="rounded-2xl border border-white/20 bg-[#F8F7F4]/95 p-3 sm:p-4 shadow-2xl">
                <RealisticDeviceShowcase
                  productId={activeId}
                  lang={lang}
                  angle="perspective"
                  compact
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[12.5px] text-[#64748B]">
                  <span>{t(active.subtitle)}</span>
                  <a
                    href={active.href}
                    className="inline-flex items-center gap-1 font-semibold text-[#16836B] hover:text-[#116653]"
                  >
                    {t("Explore Product")}
                    <ArrowRight size={13} aria-hidden />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
