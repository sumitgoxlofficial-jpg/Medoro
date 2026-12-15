"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight, Compass, Flag, Hospital, MessageCircle, Pill, PlayCircle, ScanBarcode, Sparkles, Warehouse,
} from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { WA_DEMO } from "@/components/site/brand";
import { Hero3DCanvas, type HeroStageTab } from "./hero-3d-canvas";

/**
 * Full-Screen Obsidian & Emerald 3D Hero Stage (Section 3A + Section 4):
 * - Color system: #07120E obsidian, #0B2119 deep green, #10B981 emerald, #D1FAE5 mint, #FFFFFF crisp text
 * - Genuine WebGL 3D scene rendering floating Laptop + Smartphone + Healthcare Orbital Core with volumetric light
 * - Live switching between all 5 Medoro software platforms
 */
export function CinematicHeroStage() {
  const t = useT();
  const lang = useLang();
  const [tab, setTab] = useState<HeroStageTab>("hms");

  const meta =
    tab === "hms"
      ? { title: t("Medoro HMS Overview"), note: t("Real-time ward beds, OPD & e-Rx") }
      : tab === "automation"
        ? { title: t("Medoro Hospital Automation"), note: t("WhatsApp booking, queues & report delivery") }
        : tab === "pharmaflow"
          ? { title: t("Medoro PharmaFlow"), note: t("e-Rx to pharmacy verification & pickup queues") }
          : tab === "pharmacy"
            ? { title: t("Medoro Pharmacy"), note: t("FEFO batches, POS & GST accounts") }
            : { title: t("Medoro Distribution"), note: t("Wholesale billing, godowns & dispatch") };

  return (
    <section
      id="hero"
      aria-labelledby="hero-title"
      className="relative overflow-hidden text-white border-b border-white/10 min-[1000px]:min-h-[calc(100svh-65px)] min-[1000px]:flex min-[1000px]:items-center"
    >
      {/* Subtle radial volumetric highlight behind 3D stage */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 top-1/2 -translate-y-1/2 size-[640px] rounded-full bg-[#10B981]/18 blur-[130px]"
      />

      <div className="relative z-10 w-full max-w-[1240px] min-[1360px]:max-w-[1360px] mx-auto px-6 max-[640px]:px-4 pt-[clamp(36px,5vw,64px)] pb-[clamp(52px,7vw,88px)] grid grid-cols-1 min-[1024px]:grid-cols-12 gap-x-8 gap-y-10 items-center">
        {/* Left Editorial Typography & Magnetic CTAs */}
        <div className="min-[1024px]:col-span-5 flex flex-col items-start text-left max-[1023px]:items-center max-[1023px]:text-center gap-5">
          <div className="flex flex-wrap items-center max-[1023px]:justify-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#0B2119] border border-[#10B981]/45 px-3 py-1 shadow-[0_0_24px_rgba(16,185,129,0.28)]">
              <span className="size-5 rounded-full bg-white flex items-center justify-center p-0.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- local static brand mark */}
                <img src="/medoro-mark.png" alt="" className="w-full h-full object-contain site-breathe" />
              </span>
              <span className="text-[12px] font-bold tracking-widest text-[#D1FAE5]">MEDORO</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/15 px-3 py-1 text-[12.5px] font-medium text-[#D1FAE5]">
              <Flag size={13} aria-hidden className="text-[#10B981]" />
              {t("Made in India · Medical Software & Healthcare Technology")}
            </span>
          </div>

          <h1 id="hero-title" className="m-0 flex flex-col gap-3 items-start max-[1023px]:items-center">
            <span className="text-[14px] font-medium text-[#D1FAE5]/80">
              {t("Connected software for hospitals, healthcare professionals, pharmacies and patients")}
            </span>
            <span className="site-display block text-[clamp(38px,4.9vw,64px)] leading-[1.02] tracking-[-0.025em] text-white">
              <span className="block">{t("One Technology Ecosystem.")}</span>
              <span className="block">
                <span className="home-editorial-italic text-[#D1FAE5]">{t("Transforming")}</span>{" "}
                <span className="text-[#10B981]">{t("Healthcare.")}</span>
              </span>
            </span>
          </h1>

          <p className="m-0 text-[clamp(16.5px,1.35vw,19px)] leading-[1.6] text-[#D1FAE5]/80 max-w-[520px]">
            {t("Intelligent software. Connected operations. A smarter future for healthcare.")}
          </p>

          <div className="flex gap-3 flex-wrap justify-start max-[1023px]:justify-center pt-1">
            <a
              href="#ecosystem"
              className="home-magnetic site-link-arrow inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-[#10B981] text-[#07120E] text-[15.5px] font-bold transition-colors hover:bg-[#D1FAE5] hover:text-[#07120E] shadow-[0_14px_34px_-10px_rgba(16,185,129,.65)]"
            >
              <Compass size={17} aria-hidden />
              {t("Explore MEDORO")}
            </a>
            <a
              href="#product-demo"
              className="home-magnetic inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-[#0B2119] border border-[#10B981]/50 text-[#D1FAE5] text-[15.5px] font-semibold transition-colors hover:bg-[#10B981]/20 hover:text-white"
            >
              {t("Experience Our Products")}
              <ArrowRight size={17} aria-hidden />
            </a>
            <a
              href={WA_DEMO}
              className="home-magnetic inline-flex items-center gap-2 h-12 px-4 rounded-xl border border-white/25 bg-white/[0.05] text-white text-[15px] font-semibold transition-colors hover:border-[#10B981] hover:text-[#D1FAE5]"
            >
              <MessageCircle size={16} aria-hidden className="text-[#10B981]" />
              {t("Book a Demo")}
            </a>
          </div>

          <a
            href="#videos"
            className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#D1FAE5] hover:text-[#10B981] underline underline-offset-4 decoration-[#10B981]/55"
          >
            <PlayCircle size={16} aria-hidden className="text-[#10B981]" />
            {t("Watch product videos")}
          </a>
        </div>

        {/* Right Live 3D Hardware & Orbital Core Stage */}
        <div className="min-[1024px]:col-span-7 relative flex flex-col gap-3">
          {/* Floating Product Switcher HUD above 3D Canvas */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#0B2119]/85 backdrop-blur-md px-3.5 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles size={14} className="text-[#10B981] flex-none" />
              <span className="text-[12.5px] font-semibold text-white truncate">{meta.title}</span>
              <span className="text-[11.5px] text-[#D1FAE5]/70 hidden sm:inline truncate">· {meta.note}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ["hms", Hospital, "HMS"],
                  ["automation", MessageCircle, "Automation"],
                  ["pharmaflow", Pill, "PharmaFlow"],
                  ["pharmacy", ScanBarcode, "Pharmacy"],
                  ["distribution", Warehouse, "Distribution"],
                ] as const
              ).map(([k, Icon, lbl]) => {
                const selected = tab === k;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setTab(k)}
                    className={`relative inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer transition-colors ${
                      selected ? "text-[#07120E]" : "text-[#D1FAE5]/80 hover:text-white"
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="hero-tab-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-[#10B981]"
                      />
                    )}
                    <Icon size={12} aria-hidden className="relative z-10" />
                    <span className="relative z-10">{t(lbl)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Genuine Interactive 3D WebGL Viewport (3D Laptop + 3D Phone + 3D Orbital Core) */}
          <div className="relative h-[380px] sm:h-[460px] lg:h-[510px] w-full rounded-3xl border border-[#10B981]/30 bg-[radial-gradient(ellipse_75%_65%_at_50%_42%,rgba(16,185,129,0.16),#0B2119_58%,#07120E_100%)] overflow-hidden shadow-[0_32px_90px_-28px_rgba(16,185,129,0.32)]">
            <Hero3DCanvas activeTab={tab} lang={lang} />

            {/* Subtle Bottom Live Caption Bar */}
            <div className="pointer-events-none absolute inset-x-4 bottom-3 flex items-center justify-between gap-2 text-[11.5px] text-[#D1FAE5]/80">
              <span className="rounded-full bg-[#07120E]/80 border border-white/10 px-3 py-1">
                {t("Interactive 3D · Move cursor to inspect devices")}
              </span>
              <a
                href="#product-demo"
                className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-[#0B2119]/90 border border-[#10B981]/45 px-3 py-1 font-semibold text-[#D1FAE5] hover:bg-[#10B981] hover:text-[#07120E] transition-colors"
              >
                {t("Open interactive tour")}
                <ArrowRight size={12} aria-hidden />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
