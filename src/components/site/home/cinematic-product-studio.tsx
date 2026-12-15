"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft, ArrowRight, CheckCircle2, Eye, Hospital, Maximize2, MessageCircle,
  MousePointerClick, Pause, Pill, Play, RotateCcw, ScanBarcode, Search, ShieldCheck,
  Tablet, Warehouse,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { Device3DShowcase, type DeviceCameraAngle } from "./device-3d-showcase";
import type { MedoroProductId } from "./ui-canvas-textures";

type HotspotStep = {
  id: string;
  label: string;
  title: string;
  detail: string;
  x: number;
  y: number;
  sampleCode: string;
  sampleStatus: string;
};

type StudioProduct = {
  id: MedoroProductId;
  name: string;
  positioning: string;
  href: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  Icon: LucideIcon;
  tabletTag: string;
  sampleFormPrompt: string;
  sampleOptions: string[];
  sampleResultPrefix: string;
  steps: HotspotStep[];
};

const STUDIO_PRODUCTS: StudioProduct[] = [
  {
    id: "hms",
    name: "Medoro HMS",
    positioning: "Complete Hospital Management System",
    href: "/hospital",
    secondaryHref: "/signin?next=/hms",
    secondaryLabel: "Sign in to HMS",
    Icon: Hospital,
    tabletTag: "OPD & Ward Tablet Sync",
    sampleFormPrompt: "Test isolated HMS OPD workflow:",
    sampleOptions: ["Cardiology OPD · Dr. Ananya Sharma", "Pathology LIS · CBC Order", "Hospital Pharmacy e-Rx"],
    sampleResultPrefix: "Sample HMS Record Updated",
    steps: [
      {
        id: "hms-opd",
        label: "OPD & Queue Control",
        title: "Hospital Overview & Active OPD Queues",
        detail: "Track today's OPD consultations, active IPD wards and department patient load from a unified overview screen.",
        x: 28,
        y: 42,
        sampleCode: "OPD-MAIN-01",
        sampleStatus: "Active Queue Desk",
      },
      {
        id: "hms-lis",
        label: "Diagnostics & Lab (LIS)",
        title: "Barcoded Lab Pending & Urgent Tracking",
        detail: "Monitor pending pathology orders, urgent sample alerts and connected radiology schedules in real time.",
        x: 56,
        y: 38,
        sampleCode: "LIS-PATH-08",
        sampleStatus: "Sample Tracking Ready",
      },
      {
        id: "hms-rx",
        label: "e-Rx & Hospital Pharmacy",
        title: "Direct Digital Prescription Transfer",
        detail: "Doctor signatures route eligible prescriptions directly toward the connected hospital pharmacy queue.",
        x: 78,
        y: 44,
        sampleCode: "ERX-FLOW-03",
        sampleStatus: "Pharmacy Queue Linked",
      },
    ],
  },
  {
    id: "automation",
    name: "Medoro Hospital Automation",
    positioning: "Intelligent Hospital & Patient Workflow Automation",
    href: "/hospital/automation",
    Icon: MessageCircle,
    tabletTag: "WhatsApp Intake Flow",
    sampleFormPrompt: "Try isolated WhatsApp booking sample:",
    sampleOptions: ["Dr. Ananya Sharma · 10:30 AM", "MRI Brain · 09:30 AM", "CBC Blood Test · 09:00 AM"],
    sampleResultPrefix: "Sample WhatsApp Confirmation Sent",
    steps: [
      {
        id: "auto-appt",
        label: "Doctor Slot Booking",
        title: "WhatsApp Department & Time-Slot Selection",
        detail: "Patients choose specialty, doctor and available appointment slots without calling hospital reception.",
        x: 36,
        y: 46,
        sampleCode: "WA-SLOT-CARD",
        sampleStatus: "Appointment Slot Reserved",
      },
      {
        id: "auto-mri",
        label: "Diagnostic Bookings",
        title: "Blood Tests, X-Ray, CT & MRI Scheduling",
        detail: "Diagnostic bookings show available lab and imaging slots with hospital-approved arrival guidance.",
        x: 64,
        y: 44,
        sampleCode: "RIS-MRI-104",
        sampleStatus: "Imaging Slot Confirmed",
      },
    ],
  },
  {
    id: "pharmaflow",
    name: "Medoro PharmaFlow",
    positioning: "Smart Hospital Pharmacy & Patient Flow Management",
    href: "/pharmaflow",
    Icon: Pill,
    tabletTag: "Dispensary Queue Board",
    sampleFormPrompt: "Simulate dispensary verification:",
    sampleOptions: ["Immediate Pickup · Token P-09", "Scheduled Pickup · 05:30 PM", "FEFO Batch B-2027 Check"],
    sampleResultPrefix: "Sample Dispensary Token Updated",
    steps: [
      {
        id: "pf-queue",
        label: "e-Rx to Preparation",
        title: "Automated Pharmacy Queue & Verification",
        detail: "Signed prescriptions enter pharmacist verification and preparation before the patient reaches the counter.",
        x: 42,
        y: 48,
        sampleCode: "RX-QUEUE-A09",
        sampleStatus: "Pharmacist Verified",
      },
      {
        id: "pf-pickup",
        label: "Scheduled Pickup",
        title: "Immediate or Scheduled Collection Alerts",
        detail: "Patients select immediate pickup or convenient collection slots and receive WhatsApp ready notifications.",
        x: 72,
        y: 40,
        sampleCode: "PICKUP-NOW",
        sampleStatus: "Dispensing Token Ready",
      },
    ],
  },
  {
    id: "pharmacy",
    name: "Medoro Pharmacy",
    positioning: "Pharmacy Management Software",
    href: "/pharmacy",
    secondaryHref: "/trial",
    secondaryLabel: "Start 7-day free trial",
    Icon: ScanBarcode,
    tabletTag: "Counter POS & Inventory",
    sampleFormPrompt: "Preview pharmacy counter lookup:",
    sampleOptions: ["FEFO Earliest Batch Pick", "90-Day Expiry Risk Audit", "GST Summary & Invoice"],
    sampleResultPrefix: "Sample Pharmacy View Synced",
    steps: [
      {
        id: "ph-pos",
        label: "Counter Billing & FEFO",
        title: "Rapid GST Billing & Earliest-Batch Picking",
        detail: "Scan salts or barcodes to auto-select the earliest-expiring stock batch with automated CGST/SGST splits.",
        x: 32,
        y: 44,
        sampleCode: "INV-FEFO-14",
        sampleStatus: "GST Tax Invoice Ready",
      },
      {
        id: "ph-exp",
        label: "Expiry & Dead Stock",
        title: "Near-Expiry & Low-Stock Intelligence",
        detail: "Surface batches expiring within 90 days before capital locks into slow-moving shelf inventory.",
        x: 68,
        y: 46,
        sampleCode: "EXP-WATCH-90",
        sampleStatus: "Batch Risk Computed",
      },
    ],
  },
  {
    id: "distribution",
    name: "Medoro Distribution",
    positioning: "Pharmaceutical Distribution Management Software",
    href: "/distribution",
    Icon: Warehouse,
    tabletTag: "Warehouse & Salesman App",
    sampleFormPrompt: "Test distribution dispatch sample:",
    sampleOptions: ["Chemist Order · Allocate Batch", "Credit Limit Aging Check", "Route Dispatch Manifest"],
    sampleResultPrefix: "Sample Wholesale Dispatch Queued",
    steps: [
      {
        id: "dist-order",
        label: "Wholesale Orders",
        title: "Batch Allocation & Credit Control",
        detail: "Capture chemist orders, check party credit exposure automatically and lock lot quantities across godowns.",
        x: 38,
        y: 45,
        sampleCode: "DIST-ORD-22",
        sampleStatus: "Credit Checked",
      },
      {
        id: "dist-dispatch",
        label: "Warehouse Dispatch",
        title: "Rack Picking & Route Collections",
        detail: "Generate rack picking slips cleanly by batch and track salesman route collections per chemist account.",
        x: 66,
        y: 42,
        sampleCode: "DISP-RT-07",
        sampleStatus: "Dispatch Manifest Ready",
      },
    ],
  },
];

/**
 * Interactive 3D Product Studio (Section 3E & 3F):
 * - Genuine WebGL 3D Laptop + 3D Smartphone responding to scroll, mouse orbit & zoom
 * - Interactive animated guided cursor + Auto-play + Next/Prev/Restart
 * - Live isolated sample workflow tester form + step filter
 */
export function CinematicProductStudio() {
  const t = useT();
  const lang = useLang();
  const [productIdx, setProductIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [angle, setAngle] = useState<DeviceCameraAngle>("perspective");
  const [filterQuery, setFilterQuery] = useState("");
  const [selectedSampleOpt, setSelectedSampleOpt] = useState(0);
  const [sampleConfirmation, setSampleConfirmation] = useState<string | null>(null);

  const product = STUDIO_PRODUCTS[productIdx] ?? STUDIO_PRODUCTS[0];
  const step = product.steps[stepIdx] ?? product.steps[0];

  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev + 1 < product.steps.length) return prev + 1;
        setProductIdx((p) => (p + 1) % STUDIO_PRODUCTS.length);
        return 0;
      });
    }, 5200);
    return () => window.clearInterval(id);
  }, [autoPlay, product.steps.length]);

  const filteredWorkflows = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const mapped = product.steps.map((s, idx) => ({ ...s, idx }));
    if (!q) return mapped;
    return mapped.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.detail.toLowerCase().includes(q) ||
        s.sampleCode.toLowerCase().includes(q),
    );
  }, [filterQuery, product.steps]);

  const selectProduct = (idx: number) => {
    setProductIdx(idx);
    setStepIdx(0);
    setFilterQuery("");
    setSelectedSampleOpt(0);
    setSampleConfirmation(null);
  };

  const prevStep = () => {
    setAutoPlay(false);
    if (stepIdx > 0) setStepIdx(stepIdx - 1);
    else {
      const nextP = (productIdx - 1 + STUDIO_PRODUCTS.length) % STUDIO_PRODUCTS.length;
      setProductIdx(nextP);
      setStepIdx(STUDIO_PRODUCTS[nextP].steps.length - 1);
    }
  };

  const nextStep = () => {
    setAutoPlay(false);
    if (stepIdx + 1 < product.steps.length) setStepIdx(stepIdx + 1);
    else {
      setProductIdx((productIdx + 1) % STUDIO_PRODUCTS.length);
      setStepIdx(0);
    }
  };

  const handleRestart = () => {
    setProductIdx(0);
    setStepIdx(0);
    setFilterQuery("");
    setAngle("perspective");
    setSampleConfirmation(null);
    setAutoPlay(true);
  };

  return (
    <section
      id="product-demo"
      aria-labelledby="product-demo-title"
      className="relative isolate border-y border-white/10 bg-[#07120E]/82 text-white overflow-hidden"
    >
      <div className="relative z-10 max-w-[1240px] min-[1360px]:max-w-[1360px] mx-auto px-6 max-[640px]:px-4 py-[clamp(72px,9vw,120px)] flex flex-col gap-9">
        {/* Header Row */}
        <div className="grid grid-cols-12 gap-x-6 gap-y-4 items-end">
          <div data-gsap-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-3">
            <span className="inline-flex items-center gap-2 self-start rounded-full border border-[#10B981]/40 bg-[#0B2119] px-3.5 py-1 text-[12.5px] font-semibold text-[#D1FAE5]">
              <MousePointerClick size={14} aria-hidden className="text-[#10B981]" />
              {t("Interactive 3D Product Studio")}
            </span>
            <h2 id="product-demo-title" className="site-display m-0 text-[clamp(32px,4.2vw,54px)] leading-[1.06] text-white">
              <span>{t("Inspect every product interface")} </span>
              <span className="home-editorial-italic text-[#D1FAE5]">{t("across screens.")}</span>
            </h2>
          </div>
          <p data-gsap-reveal className="col-span-12 min-[1000px]:col-span-5 m-0 text-[16.5px] leading-[1.6] text-[#D1FAE5]/80">
            {t("Switch across Medoro platforms, rotate device framing and step through authentic software screens with sample interface data.")}
          </p>
        </div>

        {/* Product Switcher Tabs + Tour Playback Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {STUDIO_PRODUCTS.map((p, idx) => {
              const active = idx === productIdx;
              const Icon = p.Icon;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectProduct(idx)}
                  className={`relative inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-semibold cursor-pointer border transition-all duration-200 ${
                    active
                      ? "border-[#10B981] bg-[#10B981] text-[#07120E] shadow-[0_8px_24px_-8px_rgba(16,185,129,0.7)]"
                      : "border-white/20 bg-[#0B2119]/85 text-[#D1FAE5] hover:border-[#10B981]/60 hover:text-white"
                  }`}
                >
                  <Icon size={15} aria-hidden className="relative z-10" />
                  <span className="relative z-10">{t(p.name)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold border cursor-pointer transition-colors ${
                autoPlay
                  ? "bg-[#10B981] border-[#10B981] text-[#07120E]"
                  : "bg-[#0B2119] border-white/20 text-white hover:border-[#10B981]"
              }`}
            >
              {autoPlay ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}
              <span>{autoPlay ? t("Auto-play On") : t("Manual Mode")}</span>
            </button>
            <button
              type="button"
              onClick={handleRestart}
              aria-label={t("Restart demonstration")}
              className="inline-flex items-center justify-center size-9 rounded-xl border border-white/20 bg-[#0B2119] text-[#D1FAE5] hover:border-[#10B981] cursor-pointer"
            >
              <RotateCcw size={14} aria-hidden />
            </button>
          </div>
        </div>

        {/* Coordinated Real 3D Device Canvas & Interactive Demo Controller */}
        <div className="grid grid-cols-12 gap-6 items-start">
          {/* Left 8 Cols: Genuine WebGL 3D Laptop + Phone + Guided Cursor HUD */}
          <div className="col-span-12 min-[1024px]:col-span-8 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#0B2119]/90 px-4 py-2.5">
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-white">
                <span className="size-2 rounded-full bg-[#10B981]" />
                <span className="font-semibold">{t(product.name)}</span>
                <span className="text-[#D1FAE5]/70 hidden min-[480px]:inline">· {t(product.positioning)}</span>
              </div>
              <div className="flex items-center gap-1 rounded-xl bg-[#07120E] p-1 border border-white/15">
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
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer transition-colors ${
                      angle === k ? "bg-[#10B981] text-[#07120E]" : "text-[#D1FAE5]/75 hover:text-white"
                    }`}
                  >
                    <Icon size={12} aria-hidden />
                    <span>{t(lbl)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Device3DShowcase productId={product.id} lang={lang} angle={angle} />

              {/* Animated Guided Cursor Tracking Active Hotspot Coordinates */}
              <motion.div
                aria-hidden
                animate={{ left: `${step.x}%`, top: `${step.y}%` }}
                transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20"
              >
                <span className="flex items-center gap-1.5 rounded-full bg-[#10B981] text-[#07120E] px-2.5 py-1 text-[11px] font-bold shadow-[0_0_24px_rgba(16,185,129,.85)]">
                  <MousePointerClick size={12} />
                  <span>{t(step.label)}</span>
                </span>
              </motion.div>

              {/* Active Tooltip Strip */}
              <div className="mt-3 rounded-2xl border border-white/15 bg-[#0B2119]/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[14px] font-bold text-white">{t(step.title)}</div>
                  <div className="text-[12.5px] text-[#D1FAE5]/80 mt-0.5">{t(step.detail)}</div>
                </div>
                <span className="site-num rounded-full bg-[#10B981]/20 border border-[#10B981]/45 px-3 py-1 text-[11.5px] font-semibold text-[#D1FAE5]">
                  {t(product.tabletTag)} · Drag 3D View
                </span>
              </div>
            </div>
          </div>

          {/* Right 4 Cols: Guided Feature Explorer + Isolated Sample Tester Form */}
          <div className="col-span-12 min-[1024px]:col-span-4 flex flex-col gap-4">
            <div className="rounded-2xl border border-white/15 bg-[#0B2119]/92 p-5 flex flex-col gap-4 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.6)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold uppercase tracking-wider text-[#10B981]">
                  {t("Guided Feature Explorer")}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={prevStep}
                    aria-label={t("Previous step")}
                    className="size-8 rounded-lg border border-white/15 bg-[#07120E] text-white flex items-center justify-center hover:border-[#10B981] cursor-pointer"
                  >
                    <ArrowLeft size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={nextStep}
                    aria-label={t("Next step")}
                    className="size-8 rounded-lg border border-white/15 bg-[#07120E] text-white flex items-center justify-center hover:border-[#10B981] cursor-pointer"
                  >
                    <ArrowRight size={14} aria-hidden />
                  </button>
                </div>
              </div>

              <label className="relative block">
                <span className="sr-only">{t("Filter product workflows")}</span>
                <Search size={14} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-[#D1FAE5]/60" />
                <input
                  type="search"
                  suppressHydrationWarning
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder={t("Filter workflow steps (sample)…")}
                  className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#07120E] border border-white/15 text-[13px] text-white placeholder:text-[#D1FAE5]/50 focus:border-[#10B981] focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-2">
                {filteredWorkflows.length === 0 ? (
                  <p className="m-0 text-[13px] text-[#D1FAE5]/70 py-2">{t("No matching workflow step in this sample view.")}</p>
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
                            ? "bg-[#10B981]/20 border-[#10B981]"
                            : "bg-[#07120E]/70 border-white/10 hover:border-[#10B981]/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13.5px] font-semibold text-white">{t(s.label)}</span>
                          <span className="site-num text-[11px] font-semibold text-[#10B981]">{s.sampleCode}</span>
                        </div>
                        <p className="m-0 mt-1 text-[12px] leading-snug text-[#D1FAE5]/75">{t(s.detail)}</p>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Isolated Interactive Sample Workflow Tester */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const opt = product.sampleOptions[selectedSampleOpt] ?? product.sampleOptions[0];
                  setSampleConfirmation(`${product.sampleResultPrefix}: ${opt}`);
                }}
                className="rounded-xl border border-[#10B981]/30 bg-[#07120E]/85 p-3 flex flex-col gap-2"
              >
                <span className="text-[11.5px] font-semibold text-[#D1FAE5]">{product.sampleFormPrompt}</span>
                <select
                  aria-label={product.sampleFormPrompt}
                  value={selectedSampleOpt}
                  onChange={(e) => {
                    setSelectedSampleOpt(Number(e.target.value));
                    setSampleConfirmation(null);
                  }}
                  className="h-9 rounded-lg bg-[#0B2119] border border-white/15 px-2.5 text-[12.5px] text-white focus:border-[#10B981] focus:outline-none"
                >
                  {product.sampleOptions.map((opt, idx) => (
                    <option key={opt} value={idx} className="bg-[#07120E] text-white">
                      {opt}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-[#10B981] text-[#07120E] text-[12.5px] font-bold hover:bg-[#D1FAE5] transition-colors cursor-pointer"
                >
                  Run Sample Workflow
                </button>
                {sampleConfirmation && (
                  <div className="flex items-center gap-1.5 text-[11.5px] text-[#6EE7B7] font-medium">
                    <CheckCircle2 size={13} className="flex-none" />
                    <span>{sampleConfirmation}</span>
                  </div>
                )}
              </form>

              <div className="pt-2 border-t border-white/10 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-[12px] text-[#D1FAE5]/75">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#10B981]">
                    <ShieldCheck size={14} aria-hidden />
                    {t(step.sampleStatus)}
                  </span>
                  <span>{t("Sample data only")}</span>
                </div>
                <Link
                  href={product.href}
                  className="home-magnetic site-link-arrow inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#10B981] text-[#07120E] text-[14.5px] font-bold hover:bg-[#D1FAE5] hover:text-[#07120E]"
                >
                  {t("Explore {name}", { name: product.name })}
                  <ArrowRight size={16} aria-hidden />
                </Link>
                {product.secondaryHref && product.secondaryLabel ? (
                  <Link
                    href={product.secondaryHref}
                    className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-white/20 text-[#D1FAE5] text-[13.5px] font-semibold hover:border-[#10B981] hover:text-white"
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
