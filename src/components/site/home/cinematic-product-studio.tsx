"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, ArrowRight, Eye, Hospital, Maximize2, MessageCircle, MousePointerClick, Pause, Pill, Play,
  RotateCcw, ScanBarcode, Search, ShieldCheck, Smartphone, Tablet, Warehouse,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { CinematicBackdrop } from "./cinematic-backdrop";

type HotspotStep = {
  id: string;
  label: string;
  title: string;
  detail: string;
  x: number;
  y: number;
  image?: string;
  mobileImage?: string;
  sampleCode: string;
  sampleStatus: string;
};

type StudioProduct = {
  id: string;
  name: string;
  shortLabel: string;
  positioning: string;
  href: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  Icon: LucideIcon;
  defaultImage: string;
  hiImage?: string;
  mobileImage: string;
  tabletTag: string;
  steps: HotspotStep[];
};

const STUDIO_PRODUCTS: StudioProduct[] = [
  {
    id: "hms",
    name: "Medoro HMS",
    shortLabel: "HMS",
    positioning: "Complete Hospital Management System",
    href: "/hospital",
    secondaryHref: "/signin?next=/hms",
    secondaryLabel: "Sign in to HMS",
    Icon: Hospital,
    defaultImage: "/hms/live-demo-overview.webp",
    mobileImage: "/site/mobile-dashboard.webp",
    tabletTag: "OPD & Ward Tablet Sync",
    steps: [
      {
        id: "hms-opd",
        label: "OPD & Queue Control",
        title: "Hospital Overview & Active OPD Queues",
        detail: "Track today's OPD consultations, active IPD wards and department patient load from a unified overview screen.",
        x: 24,
        y: 36,
        sampleCode: "OPD-MAIN-01",
        sampleStatus: "Active Queue Desk",
      },
      {
        id: "hms-lis",
        label: "Diagnostics & Lab (LIS)",
        title: "Barcoded Lab Pending & Urgent Tracking",
        detail: "Monitor pending pathology orders, urgent sample alerts and connected radiology schedules in real time.",
        x: 59,
        y: 36,
        sampleCode: "LIS-PATH-08",
        sampleStatus: "Sample Tracking Ready",
      },
      {
        id: "hms-rx",
        label: "e-Rx & Hospital Pharmacy",
        title: "Direct Digital Prescription Transfer",
        detail: "Doctor signatures route eligible prescriptions directly toward the connected hospital pharmacy queue.",
        x: 82,
        y: 36,
        sampleCode: "ERX-FLOW-03",
        sampleStatus: "Pharmacy Queue Linked",
      },
    ],
  },
  {
    id: "pharmacy",
    name: "Medoro Pharmacy",
    shortLabel: "Pharmacy",
    positioning: "Pharmacy Management Software",
    href: "/pharmacy",
    secondaryHref: "/trial",
    secondaryLabel: "Start 7-day free trial",
    Icon: ScanBarcode,
    defaultImage: "/site/dashboard.webp",
    hiImage: "/site/dashboard-hi.webp",
    mobileImage: "/site/mobile-dashboard.webp",
    tabletTag: "Owner Summary View",
    steps: [
      {
        id: "ph-pos",
        label: "3-Key Counter POS",
        title: "Keyboard-First Counter Billing & Split Pay",
        detail: "Search by brand, salt or barcode with F2, add items in one keystroke and finish GST bills cleanly.",
        x: 28,
        y: 44,
        image: "/site/pos.webp",
        sampleCode: "POS-FEFO-12",
        sampleStatus: "FEFO Auto-Picked",
      },
      {
        id: "ph-exp",
        label: "Batch & Expiry Shield",
        title: "FEFO Batch Selection & Near-Expiry Alerts",
        detail: "Earliest-expiring batches are prioritized first while expired batches are blocked from billing.",
        x: 72,
        y: 66,
        image: "/site/expiry.webp",
        sampleCode: "BAT-90D-ALERT",
        sampleStatus: "Expiry Safeguard Active",
      },
      {
        id: "ph-gst",
        label: "Purchases & GST",
        title: "Supplier Purchases & GST Return Summaries",
        detail: "Track supplier payables alongside GSTR-1 and GSTR-3B tax figures without end-of-month guesswork.",
        x: 64,
        y: 34,
        image: "/site/accounts.webp",
        sampleCode: "GST-R1-READY",
        sampleStatus: "Tax Books Reconciled",
      },
    ],
  },
  {
    id: "automation",
    name: "Medoro Hospital Automation",
    shortLabel: "Automation",
    positioning: "Intelligent Hospital & Patient Workflow Automation",
    href: "/hospital/automation",
    Icon: MessageCircle,
    defaultImage: "/three/reception.webp",
    mobileImage: "/site/mobile-dashboard.webp",
    tabletTag: "WhatsApp Intake Flow",
    steps: [
      {
        id: "auto-appt",
        label: "Doctor Slot Booking",
        title: "WhatsApp Department & Time-Slot Selection",
        detail: "Patients choose specialty, doctor and available appointment slots without calling hospital reception.",
        x: 34,
        y: 48,
        image: "/three/reception.webp",
        sampleCode: "WA-SLOT-CARD",
        sampleStatus: "Appointment Slot Reserved",
      },
      {
        id: "auto-mri",
        label: "Diagnostic Bookings",
        title: "Blood Tests, X-Ray, CT & MRI Scheduling",
        detail: "Diagnostic bookings show available lab and imaging slots with hospital-approved arrival guidance.",
        x: 62,
        y: 46,
        image: "/three/mri.webp",
        sampleCode: "RIS-MRI-104",
        sampleStatus: "Imaging Slot Confirmed",
      },
    ],
  },
  {
    id: "pharmaflow",
    name: "Medoro PharmaFlow",
    shortLabel: "PharmaFlow",
    positioning: "Smart Hospital Pharmacy & Patient Flow Management",
    href: "/pharmaflow",
    Icon: Pill,
    defaultImage: "/three/hospital-pharmacy.webp",
    mobileImage: "/site/mobile-dashboard.webp",
    tabletTag: "Dispensary Queue Board",
    steps: [
      {
        id: "pf-queue",
        label: "e-Rx to Preparation",
        title: "Automated Pharmacy Queue & Verification",
        detail: "Signed prescriptions enter pharmacist verification and preparation before the patient reaches the counter.",
        x: 42,
        y: 52,
        sampleCode: "RX-QUEUE-A09",
        sampleStatus: "Pharmacist Verified",
      },
      {
        id: "pf-pickup",
        label: "Scheduled Pickup",
        title: "Immediate or Scheduled Collection Alerts",
        detail: "Patients select immediate pickup or convenient collection slots and receive WhatsApp ready notifications.",
        x: 74,
        y: 42,
        sampleCode: "PICKUP-NOW",
        sampleStatus: "Dispensing Token Ready",
      },
    ],
  },
  {
    id: "distribution",
    name: "Medoro Distribution",
    shortLabel: "Distribution",
    positioning: "Pharmaceutical Distribution Management Software",
    href: "/distribution",
    Icon: Warehouse,
    defaultImage: "/site/dist-dashboard.webp",
    hiImage: "/site/dist-dashboard-hi.webp",
    mobileImage: "/site/dist-mobile-dashboard.webp",
    tabletTag: "Warehouse & Salesman App",
    steps: [
      {
        id: "dist-orders",
        label: "Orders & Credit Control",
        title: "Wholesale Order Pipeline & Chemist Credit Limits",
        detail: "Check credit rules automatically when stockist orders arrive and apply 10+2 promotional schemes cleanly.",
        x: 34,
        y: 42,
        sampleCode: "SO-WHOLESALE",
        sampleStatus: "Credit Checked",
      },
      {
        id: "dist-dispatch",
        label: "Godown Picking & Dispatch",
        title: "Rack Picking, Route Dispatch & Collections",
        detail: "Allocate warehouse stock cleanly by batch and track route collections across chemist accounts.",
        x: 72,
        y: 56,
        sampleCode: "GDN-ROUTE-04",
        sampleStatus: "Dispatch Manifest Ready",
      },
    ],
  },
];

type CameraAngle = "perspective" | "front" | "zoom";

/**
 * Homepage Section 05 & 06 — Embedded Interactive Product Demonstration & Realistic 3D Device Showcase:
 * Lets visitors inspect real Medoro interfaces across 3D perspective laptop, tablet and mobile mockups with both
 * guided Auto-Play cursor highlights and Manual interactive step/search controls on sample interface data.
 */
export function CinematicProductStudio() {
  const t = useT();
  const lang = useLang();

  const [productIdx, setProductIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [angle, setAngle] = useState<CameraAngle>("perspective");
  const [filterQuery, setFilterQuery] = useState("");

  const product = STUDIO_PRODUCTS[productIdx] ?? STUDIO_PRODUCTS[0];
  const step = product.steps[stepIdx] ?? product.steps[0];

  useEffect(() => {
    if (!autoPlay) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setStepIdx((cur) => {
        if (cur + 1 < product.steps.length) return cur + 1;
        setProductIdx((p) => (p + 1) % STUDIO_PRODUCTS.length);
        return 0;
      });
    }, 4600);
    return () => window.clearInterval(timer);
  }, [autoPlay, product.steps.length]);

  const activeScreenSrc = useMemo(() => {
    if (step?.image) return step.image;
    if (lang === "hi" && product.hiImage) return product.hiImage;
    return product.defaultImage;
  }, [lang, product, step]);

  const filteredWorkflows = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const all = product.steps.map((s, idx) => ({ ...s, idx }));
    if (!q) return all;
    return all.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.sampleCode.toLowerCase().includes(q),
    );
  }, [filterQuery, product.steps]);

  const switchProduct = (idx: number) => {
    setProductIdx(idx);
    setStepIdx(0);
    setFilterQuery("");
  };

  const prevStep = () => {
    setAutoPlay(false);
    setStepIdx((cur) => (cur - 1 + product.steps.length) % product.steps.length);
  };

  const nextStep = () => {
    setAutoPlay(false);
    setStepIdx((cur) => (cur + 1) % product.steps.length);
  };

  const restartDemo = () => {
    setProductIdx(0);
    setStepIdx(0);
    setAngle("perspective");
    setFilterQuery("");
    setAutoPlay(true);
  };

  return (
    <section
      id="product-demo"
      aria-labelledby="studio-title"
      className="site-dark relative overflow-hidden bg-[#07120E] text-white border-y border-[#10B981]/20 scroll-mt-20"
    >
      <CinematicBackdrop variant="dark" />
      <div className="relative max-w-[1200px] min-[1360px]:max-w-[1320px] mx-auto px-6 max-[640px]:px-4 py-[clamp(72px,9vw,120px)] flex flex-col gap-10">
        {/* Heading + Mode Controls */}
        <div className="grid grid-cols-12 gap-x-6 gap-y-6 items-end">
          <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-4">
            <span className="inline-flex items-center gap-2 self-start rounded-full border border-[#10B981]/35 bg-[#0B2119] px-3.5 py-1 text-[13px] font-semibold text-[#D1FAE5]">
              <MousePointerClick size={14} aria-hidden className="text-[#10B981]" />
              {t("Interactive Product Studio")}
            </span>
            <h2 id="studio-title" className="site-display m-0 text-[clamp(34px,4.4vw,54px)] text-white">
              {t("Inspect every product interface in 3D.")}
            </h2>
          </div>
          <p data-reveal className="col-span-12 min-[1000px]:col-span-5 m-0 text-[17px] leading-[1.6] text-[#C3D3D0]">
            {t("Switch across Medoro platforms, rotate device framing and step through authentic software screens with sample interface data.")}
          </p>
        </div>

        {/* Product Switcher Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label={t("Product switcher")} className="flex flex-wrap gap-2">
            {STUDIO_PRODUCTS.map((p, idx) => {
              const on = idx === productIdx;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => {
                    setAutoPlay(false);
                    switchProduct(idx);
                  }}
                  className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-[13.5px] font-semibold border cursor-pointer transition-all ${
                    on
                      ? "bg-[#10B981] text-[#07120E] border-[#10B981] shadow-[0_10px_28px_-10px_rgba(16,185,129,.7)]"
                      : "bg-[#0B2119]/80 text-[#D3E2DF] border-white/15 hover:border-[#10B981]/50 hover:text-white"
                  }`}
                >
                  <p.Icon size={15} aria-hidden />
                  <span>{t(p.name)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-[13px] font-semibold border cursor-pointer transition-colors ${
                autoPlay
                  ? "bg-[#10B981]/20 text-[#D1FAE5] border-[#10B981]/45"
                  : "bg-white/5 text-[#C3D3D0] border-white/15 hover:border-white/35"
              }`}
            >
              {autoPlay ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
              <span>{autoPlay ? t("Auto-Play Mode") : t("Manual Mode")}</span>
            </button>
            <button
              type="button"
              onClick={restartDemo}
              title={t("Restart demonstration")}
              aria-label={t("Restart demonstration")}
              className="inline-flex items-center justify-center size-9 rounded-lg border border-white/15 bg-white/5 text-[#D3E2DF] hover:bg-white/15 cursor-pointer"
            >
              <RotateCcw size={14} aria-hidden />
            </button>
          </div>
        </div>

        {/* Main 3D Device Showcase + Guided Sidebar Controls */}
        <div className="grid grid-cols-12 gap-6 items-center">
          {/* Realistic 3D Device Framing (Desktop/Laptop Monitor + Tablet badge + Smartphone) */}
          <div className="col-span-12 min-[1024px]:col-span-8 home-device-stage flex flex-col gap-3">
            {/* Stationary flat header & 3D Camera Angle controls bar (stays level and clickable) */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#10B981]/25 bg-[#0B2119]/90 px-4 py-2.5">
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#D1FAE5]">
                <span className="size-2 rounded-full bg-[#10B981]" />
                <span>{t(product.name)}</span>
                <span className="text-[#8FB5AD] hidden min-[480px]:inline">· {t(product.positioning)}</span>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-black/40 p-1 border border-white/10">
                {(
                  [
                    ["perspective", "3D Stage", Eye],
                    ["front", "Front", Tablet],
                    ["zoom", "Zoom", Maximize2],
                  ] as const
                ).map(([k, lbl, Icon]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={angle === k}
                    onClick={() => setAngle(k)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-semibold cursor-pointer transition-colors ${
                      angle === k ? "bg-[#10B981] text-[#07120E]" : "text-[#B5C7C3] hover:text-white"
                    }`}
                  >
                    <Icon size={12} aria-hidden />
                    <span>{t(lbl)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="home-device-tilt relative rounded-3xl border border-[#10B981]/25 bg-gradient-to-br from-[#0B2119] via-[#081A14] to-[#07120E] p-4 min-[640px]:p-6 shadow-[0_40px_90px_-30px_rgba(0,0,0,.9)]" data-angle={angle}>
              {/* Laptop / Desktop Monitor Bezel + Guided Cursor */}
              <div className="relative rounded-2xl border border-white/20 bg-[#040B08] shadow-2xl overflow-hidden">
                <div className="flex items-center gap-2 h-8 px-3 bg-[#0E1E18] border-b border-white/10">
                  <span className="flex gap-1.5" aria-hidden>
                    <span className="size-2.5 rounded-full bg-white/20" />
                    <span className="size-2.5 rounded-full bg-white/20" />
                    <span className="size-2.5 rounded-full bg-white/20" />
                  </span>
                  <span className="text-[11.5px] text-[#9FB5B1] truncate">medoro.in · {t(step.title)}</span>
                  <span className="ml-auto rounded-full bg-[#10B981]/20 px-2 py-0.5 text-[10.5px] font-semibold text-[#5EEAD4]">
                    {t("Sample Interface Preview")}
                  </span>
                </div>

                <div className="relative aspect-[16/10] bg-[#07120E] overflow-hidden">
                  <Image
                    src={activeScreenSrc}
                    alt={`${product.name} — ${step.title}`}
                    width={1600}
                    height={1000}
                    loading="eager"
                    sizes="(min-width: 1024px) 760px, calc(100vw - 48px)"
                    className="block w-full h-full object-cover object-top transition-opacity duration-300"
                  />

                  {/* Clickable UI hotspots + animated guided pointer cursor */}
                  {product.steps.map((s, idx) => {
                    const active = idx === stepIdx;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setAutoPlay(false);
                          setStepIdx(idx);
                        }}
                        aria-label={t(s.label)}
                        style={{ left: `${s.x}%`, top: `${s.y}%` }}
                        className={`-translate-x-1/2 -translate-y-1/2 absolute z-10 size-7 rounded-full border-2 flex items-center justify-center text-[11px] font-bold cursor-pointer transition-all ${
                          active
                            ? "bg-[#10B981] text-[#07120E] border-white scale-110 shadow-[0_0_24px_rgba(16,185,129,.9)]"
                            : "bg-[#07120E]/85 text-[#D1FAE5] border-[#10B981]/60 hover:scale-110"
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}

                  {/* Animated Cursor Beacon gliding smoothly to active hotspot */}
                  <div
                    aria-hidden
                    style={{ left: `${step.x}%`, top: `${step.y}%` }}
                    className="pointer-events-none absolute z-20 transition-all duration-700 ease-out"
                  >
                    <span className="home-cursor-ring absolute left-0 top-0 size-11 rounded-full border-2 border-[#5EEAD4]" />
                  </div>

                  {/* Explanatory Tooltip Overlay */}
                  <div className="pointer-events-none absolute inset-x-3 bottom-3 min-[640px]:inset-x-5 min-[640px]:bottom-4 z-20">
                    <div className="rounded-xl bg-[#07120E]/92 backdrop-blur-md border border-[#10B981]/35 p-3 min-[640px]:px-4 min-[640px]:py-3 shadow-xl flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#10B981]">{t(step.label)}</div>
                        <div className="text-[13.5px] font-semibold text-white truncate">{t(step.title)}</div>
                      </div>
                      <span className="site-num rounded-md bg-white/10 px-2 py-0.5 text-[11.5px] text-[#D1FAE5]">
                        {String(stepIdx + 1).padStart(2, "0")}/{String(product.steps.length).padStart(2, "0")}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Overlapping 3D Mobile Companion Device */}
              <div className="hidden min-[760px]:flex items-end justify-between gap-4 mt-4 px-1">
                <div className="flex items-center gap-2 text-[12px] text-[#B5C7C3]">
                  <Smartphone size={14} aria-hidden className="text-[#10B981]" />
                  <span>{t(product.tabletTag)}</span>
                </div>
                <div className="w-[104px] -mt-20 mr-2 relative z-30 site-phone border border-[#10B981]/40 shadow-[0_24px_50px_-14px_rgba(0,0,0,.9)]">
                  <div>
                    <Image
                      src={product.mobileImage}
                      alt={t("Mobile preview")}
                      width={400}
                      height={860}
                      loading="eager"
                      sizes="104px"
                      className="block w-full h-auto"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel: Guided Walkthrough Steps, Sample Search Filter & Explore Action */}
          <div className="col-span-12 min-[1024px]:col-span-4 flex flex-col gap-4">
            <div className="rounded-2xl border border-white/15 bg-[#0B2119]/90 p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold uppercase tracking-wider text-[#5EEAD4]">
                  {t("Guided Feature Explorer")}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={prevStep}
                    aria-label={t("Previous step")}
                    className="size-8 rounded-lg border border-white/15 bg-white/5 flex items-center justify-center hover:bg-white/15 cursor-pointer"
                  >
                    <ArrowLeft size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={nextStep}
                    aria-label={t("Next step")}
                    className="size-8 rounded-lg border border-white/15 bg-white/5 flex items-center justify-center hover:bg-white/15 cursor-pointer"
                  >
                    <ArrowRight size={14} aria-hidden />
                  </button>
                </div>
              </div>

              {/* Sample interactive workflow search input */}
              <label className="relative block">
                <span className="sr-only">{t("Filter product workflows")}</span>
                <Search size={14} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9FB5B1]" />
                <input
                  type="search"
                  suppressHydrationWarning
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder={t("Filter workflow steps (sample)…")}
                  className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#07120E] border border-white/15 text-[13px] text-white placeholder:text-[#849E99] focus:border-[#10B981] focus:outline-none"
                />
              </label>

              {/* Clickable step list */}
              <div className="flex flex-col gap-2">
                {filteredWorkflows.length === 0 ? (
                  <p className="m-0 text-[13px] text-[#9FB5B1] py-2">{t("No matching workflow step in this sample view.")}</p>
                ) : (
                  filteredWorkflows.map((s) => {
                    const active = s.idx === stepIdx;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setAutoPlay(false);
                          setStepIdx(s.idx);
                        }}
                        className={`text-left rounded-xl p-3 border cursor-pointer transition-all ${
                          active
                            ? "bg-[#10B981]/15 border-[#10B981]/60 shadow-sm"
                            : "bg-white/[.03] border-white/10 hover:border-white/25"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13.5px] font-semibold text-white">{t(s.label)}</span>
                          <span className="site-num text-[11px] text-[#5EEAD4]">{s.sampleCode}</span>
                        </div>
                        <p className="m-0 mt-1 text-[12.5px] leading-snug text-[#C3D3D0]">{t(s.detail)}</p>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Sample status indicator & Product navigation */}
              <div className="pt-2 border-t border-white/10 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-[12px] text-[#9FB5B1]">
                  <span className="inline-flex items-center gap-1.5 text-[#D1FAE5]">
                    <ShieldCheck size={14} aria-hidden className="text-[#10B981]" />
                    {t(step.sampleStatus)}
                  </span>
                  <span>{t("Sample data only")}</span>
                </div>
                <Link
                  href={product.href}
                  className="home-magnetic site-link-arrow inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#10B981] text-[#07120E] text-[14.5px] font-bold hover:bg-[#34D399] hover:text-[#07120E]"
                >
                  {t("Explore {name}", { name: product.name })}
                  <ArrowRight size={16} aria-hidden />
                </Link>
                {product.secondaryHref && product.secondaryLabel ? (
                  <Link
                    href={product.secondaryHref}
                    className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-white/20 text-white text-[13.5px] font-semibold hover:bg-white/10 hover:text-white"
                  >
                    {t(product.secondaryLabel)}
                  </Link>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
