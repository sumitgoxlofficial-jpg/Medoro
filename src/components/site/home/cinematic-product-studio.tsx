"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft, ArrowRight, CheckCircle2, Eye, Hospital, Maximize2, MessageCircle,
  MousePointerClick, Pause, Pill, Play, RotateCcw, ScanBarcode, Search, ShieldCheck,
  Tablet, Warehouse,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { PatientPhone } from "./patient-phone";
import { RealisticDeviceShowcase, type DeviceCameraAngle } from "./device-mockups";
import type { MedoroProductId } from "./ui-canvas-textures";

type HotspotStep = {
  id: string;
  label: string;
  title: string;
  detail: string;
  x: number;
  y: number;
  badge: string;
};

type StudioProduct = {
  id: MedoroProductId;
  name: string;
  positioning: string;
  href: string;
  secondaryCta?: { label: string; href: string };
  Icon: LucideIcon;
  tabletTag: string;
  steps: HotspotStep[];
  sampleAction: {
    promptLabel: string;
    presetChoices: string[];
    confirmationTitle: string;
  };
};

const STUDIO_PRODUCTS: StudioProduct[] = [
  {
    id: "hms",
    name: "Medoro HMS",
    positioning: "Complete Hospital Management System",
    href: "/hospital",
    secondaryCta: { label: "Sign in to HMS", href: "/signin?next=/hms" },
    Icon: Hospital,
    tabletTag: "OPD & Ward Tablet Sync",
    steps: [
      {
        id: "hms-beds",
        label: "Ward Capacity",
        title: "Real-Time Bed & Nursing Occupancy",
        detail: "Track General, ICU and Emergency beds across wings with instant discharge clearance sync.",
        x: 52,
        y: 34,
        badge: "OPD & IPD Live",
      },
      {
        id: "hms-erx",
        label: "e-Rx Queue",
        title: "Doctor e-Rx to Central Pharmacy",
        detail: "Electronic prescriptions route directly to in-house pharmacy verification desks cleanly.",
        x: 74,
        y: 34,
        badge: "e-Rx Dispatch",
      },
      {
        id: "hms-lab",
        label: "Lab & OT Status",
        title: "Barcoded Lab Pending & Urgent Tracking",
        detail: "Monitor pending pathology orders, urgent sample alerts and connected radiology schedules in real time.",
        x: 68,
        y: 58,
        badge: "Diagnostic Desk",
      },
    ],
    sampleAction: {
      promptLabel: "Test isolated HMS OPD workflow:",
      presetChoices: [
        "Cardiology OPD · Dr. Ananya Sharma",
        "Pathology Order · CBC + Thyroid Panel",
        "Discharge Clearance · Ward 3B Bed 04",
      ],
      confirmationTitle: "Sample Tracking Ready",
    },
  },
  {
    id: "automation",
    name: "Medoro Hospital Automation",
    positioning: "Intelligent Hospital & Patient Workflow Automation",
    href: "/hospital/automation",
    Icon: MessageCircle,
    tabletTag: "WhatsApp Intake + Live Queue",
    steps: [
      {
        id: "auto-wa",
        label: "WhatsApp Intake",
        title: "Conversational Booking in English & Hindi",
        detail: "Patients book doctor consultations and upload diagnostic requisitions directly on WhatsApp.",
        x: 28,
        y: 52,
        badge: "WhatsApp Bot",
      },
      {
        id: "auto-slot",
        label: "Slot Confirmation",
        title: "Instant Queue Token & Floor Routing",
        detail: "Confirmed appointments issue live queue tokens and reminder notifications ahead of clinic arrival.",
        x: 66,
        y: 44,
        badge: "Queue A-012",
      },
      {
        id: "auto-rep",
        label: "Report Vault",
        title: "Expiring Patient Report Delivery",
        detail: "Validated lab and radiology reports deliver securely through patient-authenticated download links.",
        x: 70,
        y: 66,
        badge: "DPDP Access",
      },
    ],
    sampleAction: {
      promptLabel: "Test sample patient confirmation flow:",
      presetChoices: [
        "Book Slot · Orthopaedics 11:15 AM",
        "Send Appointment Reminder · Token A-012",
        "Dispatch Radiology Report Access Link",
      ],
      confirmationTitle: "Workflow Notification Ready",
    },
  },
  {
    id: "pharmaflow",
    name: "Medoro PharmaFlow",
    positioning: "Smart Hospital Pharmacy & Patient Flow Ecosystem",
    href: "/pharmaflow",
    Icon: Pill,
    tabletTag: "Dispensary Queue Board",
    steps: [
      {
        id: "pf-rx",
        label: "e-Rx Ingest",
        title: "Automatic Doctor Prescription Ingestion",
        detail: "Digital hospital prescriptions land directly on pharmacy verification terminals without handwritten slip confusion.",
        x: 36,
        y: 44,
        badge: "RX-4029",
      },
      {
        id: "pf-verify",
        label: "Pharmacist Check",
        title: "Dosage, Batch & Generic Verification",
        detail: "Qualified pharmacists review formulations, allocate FEFO batches and print dispensing labels accurately.",
        x: 54,
        y: 48,
        badge: "FEFO Verified",
      },
      {
        id: "pf-pickup",
        label: "Scheduled Pickup",
        title: "Immediate or Scheduled Collection Alerts",
        detail: "Patients select immediate pickup or convenient collection slots and receive WhatsApp ready notifications.",
        x: 72,
        y: 56,
        badge: "Counter 02 Ready",
      },
    ],
    sampleAction: {
      promptLabel: "Simulate dispensary verification:",
      presetChoices: [
        "Immediate Pickup · Token P-09",
        "Scheduled Ward Collection · 02:30 PM",
        "Verify Substitute Composition · RX-4030",
      ],
      confirmationTitle: "Dispensing Token Ready",
    },
  },
  {
    id: "pharmacy",
    name: "Medoro Pharmacy",
    positioning: "Pharmacy Management Software",
    href: "/pharmacy",
    secondaryCta: { label: "Start 7-day free trial", href: "/trial" },
    Icon: ScanBarcode,
    tabletTag: "POS + Mobile Counter",
    steps: [
      {
        id: "ph-pos",
        label: "POS & Barcode",
        title: "Fast Retail Counter GST Billing",
        detail: "Scan strips in milliseconds with automatic HSN, GST slab calculation and Schedule H/H1 register entries.",
        x: 52,
        y: 44,
        badge: "POS-GST",
      },
      {
        id: "ph-fefo",
        label: "FEFO Expiry",
        title: "Batch & Near-Expiry Alerts",
        detail: "First-Expiry-First-Out stock rotation prevents stale shelf losses and alerts staff on upcoming expiries.",
        x: 72,
        y: 52,
        badge: "FEFO Active",
      },
    ],
    sampleAction: {
      promptLabel: "Test retail billing sample:",
      presetChoices: [
        "Cash + UPI Split Bill · Counter 01",
        "FEFO Near-Expiry Check · 30 Days",
        "Schedule H1 Register Audit Entry",
      ],
      confirmationTitle: "POS Sample Validated",
    },
  },
  {
    id: "distribution",
    name: "Medoro Distribution",
    positioning: "Pharmaceutical Distribution Management Software",
    href: "/distribution",
    secondaryCta: { label: "Explore Distribution", href: "/distribution" },
    Icon: Warehouse,
    tabletTag: "Warehouse & Salesman App",
    steps: [
      {
        id: "dist-ord",
        label: "Wholesale Orders",
        title: "Batch Allocation & Credit Control",
        detail: "Capture chemist orders, check party credit exposure automatically and lock lot quantities across godowns.",
        x: 42,
        y: 54,
        badge: "DIST-ORD-22",
      },
      {
        id: "dist-disp",
        label: "Warehouse Dispatch",
        title: "Picking Slips & Route Dispatch",
        detail: "Generate rack picking slips cleanly by batch and track salesman route collections per chemist account.",
        x: 68,
        y: 46,
        badge: "DISP-RT-07",
      },
    ],
    sampleAction: {
      promptLabel: "Test distribution dispatch sample:",
      presetChoices: [
        "Chemist Order · Allocate Batch",
        "Credit Limit Validation · Route East",
        "Generate Rack Picking Slip",
      ],
      confirmationTitle: "Dispatch Manifest Ready",
    },
  },
];

/**
 * Interactive Product Studio (Section 14 — Light Architectural Hardware Showcase):
 * Displays authentic MEDORO screenshots inside crisp metallic hardware with perspective controls,
 * animated guided cursor, Auto-play, Next/Prev, step filtering, and isolated sample form testing.
 */
export function CinematicProductStudio() {
  const t = useT();
  const lang = useLang();

  const stage = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [productIdx, setProductIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [angle, setAngle] = useState<DeviceCameraAngle>("perspective");
  const [filterQuery, setFilterQuery] = useState("");
  const [sampleInput, setSampleInput] = useState(STUDIO_PRODUCTS[0].sampleAction.presetChoices[0]);
  const [sampleConfirmation, setSampleConfirmation] = useState<string | null>(null);

  const product = STUDIO_PRODUCTS[productIdx] ?? STUDIO_PRODUCTS[0];
  const phone=product.id==="automation"||product.id==="pharmaflow"?product.id:null;
  const filteredSteps = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return product.steps;
    return product.steps.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.label.toLowerCase().includes(q) ||
        s.detail.toLowerCase().includes(q),
    );
  }, [product, filterQuery]);

  const step = filteredSteps[stepIdx] ?? product.steps[0];

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    function sync() {
      setInView(visible && !document.hidden);
      if (motion.matches) setAutoPlay(false);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .3;
      sync();
    }, { threshold: .3 });
    observer.observe(stage.current!);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    };
  }, []);

  const showProduct = (idx: number, position = 0) => {
    setProductIdx(idx);
    setStepIdx(position);
    setFilterQuery("");
    setSampleInput(STUDIO_PRODUCTS[idx].sampleAction.presetChoices[0]);
    setSampleConfirmation(null);
  };

  useEffect(() => {
    if (!autoPlay || !inView || !filteredSteps.length) return;
    const timer = window.setTimeout(() => {
      if (stepIdx + 1 < filteredSteps.length) setStepIdx(stepIdx + 1);
      else if (filterQuery.trim()) setStepIdx(0);
      else showProduct((productIdx + 1) % STUDIO_PRODUCTS.length);
    }, phone ? 4800 : 3400);
    return () => window.clearTimeout(timer);
  }, [autoPlay, inView, productIdx, stepIdx, filteredSteps.length, filterQuery, phone]);

  const selectProduct = (idx: number) => {
    setAutoPlay(false);
    showProduct(idx);
  };

  const moveStep = (direction: 1 | -1) => {
    setAutoPlay(false);
    const count = filteredSteps.length;
    if (!count) return;
    const next = stepIdx + direction;
    if (filterQuery.trim() || (next >= 0 && next < count)) {
      setStepIdx((next + count) % count);
      return;
    }
    const idx = (productIdx + direction + STUDIO_PRODUCTS.length) % STUDIO_PRODUCTS.length;
    showProduct(idx, direction === 1 ? 0 : STUDIO_PRODUCTS[idx].steps.length - 1);
  };

  const handleRestart = () => {
    setProductIdx(0);
    setStepIdx(0);
    setFilterQuery("");
    setAngle("perspective");
    setSampleInput(STUDIO_PRODUCTS[0].sampleAction.presetChoices[0]);
    setSampleConfirmation(null);
    setAutoPlay(true);
  };

  return (
    <section
      id="product-demo"
      aria-labelledby="product-demo-title"
      className="relative isolate border-y border-[#E2E4E1] bg-[#F8F7F4] text-[#171A1D]"
    >
      <div className="relative z-10 max-w-[1280px] mx-auto px-6 max-[640px]:px-4 py-[clamp(64px,8vw,112px)] flex flex-col gap-9">
        {/* Header Row */}
        <div className="grid grid-cols-12 gap-x-6 gap-y-4 items-end">
          <div data-gsap-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-3">
            <span className="text-[13px] font-semibold uppercase tracking-[0.18em] text-[#16836B]">
              {t("Interactive Product Studio")}
            </span>
            <h2
              id="product-demo-title"
              className="site-display m-0 text-[clamp(32px,4.2vw,52px)] leading-[1.06] text-[#171A1D]"
            >
              <span>{t("Inspect every product interface")} </span>
              <span className="home-editorial-italic text-[#172A3A]">{t("across screens.")}</span>
            </h2>
          </div>
          <p data-gsap-reveal className="col-span-12 min-[1000px]:col-span-5 m-0 text-[16.5px] leading-[1.6] text-[#64748B]">
            {t("Switch across Medoro platforms, adjust hardware viewing angles and step through authentic software screens with sample interface data.")}
          </p>
        </div>

        {/* Product Switcher Tabs + Playback Controls */}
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
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-semibold cursor-pointer border transition-colors ${
                    active
                      ? "border-[#16836B] bg-[#16836B] text-white shadow-xs"
                      : "border-[#C7CDD1] bg-white text-[#3F4752] hover:border-[#16836B] hover:text-[#171A1D]"
                  }`}
                >
                  <Icon size={15} aria-hidden />
                  <span>{t(p.name)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!autoPlay) { setFilterQuery(""); setStepIdx(product.steps.indexOf(step)); }
                setAutoPlay((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold border cursor-pointer transition-colors ${
                autoPlay
                  ? "bg-[#172A3A] border-[#172A3A] text-white"
                  : "bg-white border-[#C7CDD1] text-[#171A1D] hover:border-[#16836B]"
              }`}
            >
              {autoPlay ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}
              <span>{autoPlay ? t("Auto-play On") : t("Manual Mode")}</span>
            </button>
            <button
              type="button"
              onClick={handleRestart}
              aria-label={t("Restart demonstration")}
              className="inline-flex items-center justify-center size-9 rounded-xl border border-[#C7CDD1] bg-white text-[#171A1D] hover:border-[#16836B] cursor-pointer"
            >
              <RotateCcw size={14} aria-hidden />
            </button>
          </div>
        </div>

        {/* Architectural Hardware Canvas + Interactive Tour Controller */}
        <div className="grid grid-cols-12 gap-6 items-start">
          {/* Left 8 Cols: Realistic Metallic Devices & Animated Guided Cursor */}
          <div ref={stage} data-device-stage className="col-span-12 min-[1024px]:col-span-8 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E4E1] bg-white px-4 py-2.5">
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#171A1D]">
                <span className="size-2 rounded-full bg-[#16836B]" />
                <span className="font-semibold">{t(product.name)}</span>
                <span className="text-[#64748B] hidden min-[480px]:inline">· {t(product.positioning)}</span>
              </div>
              {!phone && <div className="flex items-center gap-1 rounded-xl bg-[#F0F0EC] p-1 border border-[#E2E4E1]">
                {(
                  [
                    ["perspective", "Studio Angle", Eye],
                    ["front", "Front", Tablet],
                    ["zoom", "Detail Zoom", Maximize2],
                  ] as const
                ).map(([k, lbl, Icon]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={angle === k}
                    onClick={() => setAngle(k)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer transition-colors ${
                      angle === k ? "bg-white text-[#171A1D] shadow-xs" : "text-[#64748B] hover:text-[#171A1D]"
                    }`}
                  >
                    <Icon size={12} aria-hidden />
                    <span>{t(lbl)}</span>
                  </button>
                ))}
              </div>}
            </div>

            {phone ? <div className="overflow-hidden rounded-2xl">
              <PatientPhone key={phone} product={phone} onInteract={()=>setAutoPlay(false)}/>
            </div> : (
            <div className="relative rounded-2xl border border-[#C7CDD1] bg-gradient-to-b from-[#FFFFFF] to-[#F0F0EC] p-4 sm:p-6 overflow-hidden">
              <RealisticDeviceShowcase
                productId={product.id}
                lang={lang}
                angle={angle}
                focusCoord={{ x: step.x, y: step.y }}
              />

              {/* Animated Guided Cursor Tracking Hotspot Coordinates */}
              <motion.div
                aria-hidden
                animate={{ left: `${step.x}%`, top: `${step.y}%` }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20 hidden sm:block"
              >
                <span className="flex items-center gap-1.5 rounded-full bg-[#172A3A] text-white px-2.5 py-1 text-[11px] font-semibold shadow-lg border border-white/25">
                  <MousePointerClick size={12} className="text-[#C9DDD7]" />
                  <span>{t(step.label)}</span>
                </span>
              </motion.div>
            </div>

            )}
            <div className="rounded-2xl border border-[#E2E4E1] bg-white px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${product.id}-${step.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="min-w-0"
                >
                  <div className="text-[14.5px] font-semibold text-[#171A1D]">{t(step.title)}</div>
                  <div className="text-[13px] text-[#64748B] mt-0.5">{t(step.detail)}</div>
                </motion.div>
              </AnimatePresence>
              <span className="rounded-full bg-[#F0F0EC] border border-[#E2E4E1] px-3 py-1 text-[11.5px] font-semibold text-[#172A3A]">
                {t(product.tabletTag)}
              </span>
            </div>
          </div>

          {/* Right 4 Cols: Guided Feature Explorer + Isolated Sample Tester Form */}
          <div className="col-span-12 min-[1024px]:col-span-4 flex flex-col gap-4">
            <div className="rounded-2xl border border-[#E2E4E1] bg-white p-5 flex flex-col gap-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold uppercase tracking-wider text-[#16836B]">
                  {t("Guided Feature Explorer")}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveStep(-1)} disabled={!filteredSteps.length}
                    aria-label={t("Previous step")}
                    className="size-8 rounded-lg border border-[#C7CDD1] bg-[#F8F7F4] text-[#171A1D] flex items-center justify-center hover:border-[#16836B] cursor-pointer"
                  >
                    <ArrowLeft size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveStep(1)} disabled={!filteredSteps.length}
                    aria-label={t("Next step")}
                    className="size-8 rounded-lg border border-[#C7CDD1] bg-[#F8F7F4] text-[#171A1D] flex items-center justify-center hover:border-[#16836B] cursor-pointer"
                  >
                    <ArrowRight size={14} aria-hidden />
                  </button>
                </div>
              </div>

              <label className="relative block">
                <span className="sr-only">{t("Filter product workflows")}</span>
                <Search size={14} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="search"
                  value={filterQuery}
                  onChange={(e) => {
                    setAutoPlay(false);
                    setFilterQuery(e.target.value);
                    setStepIdx(0);
                  }}
                  placeholder={t("Filter workflow steps (sample)...")}
                  className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#F8F7F4] border border-[#E2E4E1] text-[13px] text-[#171A1D] placeholder:text-[#64748B] focus:outline-none focus:border-[#16836B]"
                />
              </label>

              <div className="flex flex-col gap-2">
                {filteredSteps.map((s, idx) => {
                  const sel = s.id === step.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setAutoPlay(false);
                        setStepIdx(idx);
                      }}
                      className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                        sel
                          ? "bg-[#C9DDD7]/30 border-[#16836B] text-[#171A1D]"
                          : "bg-[#F8F7F4] border-[#E2E4E1] text-[#3F4752] hover:border-[#C7CDD1]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold">{t(s.label)}</span>
                        <span className="text-[11px] font-semibold text-[#16836B]">{s.badge}</span>
                      </div>
                      <p className="m-0 mt-1 text-[12px] text-[#64748B] line-clamp-2">{t(s.detail)}</p>
                    </button>
                  );
                })}
                {filteredSteps.length === 0 && (
                  <p className="m-0 py-3 text-center text-[12.5px] text-[#64748B]">
                    {t("No matching sample workflow step")}
                  </p>
                )}
              </div>

              {/* Isolated Interactive Sample Workflow Tester */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAutoPlay(false);
                  setSampleConfirmation(
                    `${product.sampleAction.confirmationTitle}: ${sampleInput} (isolated sample preview)`,
                  );
                }}
                className="rounded-xl border border-[#E2E4E1] bg-[#F8F7F4] p-3.5 flex flex-col gap-2.5"
              >
                <span className="text-[12px] font-semibold text-[#172A3A]">
                  {t(product.sampleAction.promptLabel)}
                </span>
                <select
                  aria-label={t(product.sampleAction.promptLabel)}
                  value={sampleInput}
                  onChange={(e) => {
                    setAutoPlay(false);
                    setSampleInput(e.target.value);
                    setSampleConfirmation(null);
                  }}
                  className="h-9 px-2.5 rounded-lg bg-white border border-[#C7CDD1] text-[12.5px] text-[#171A1D] focus:outline-none focus:border-[#16836B]"
                >
                  {product.sampleAction.presetChoices.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg bg-[#16836B] text-white text-[12.5px] font-semibold hover:bg-[#116653] cursor-pointer transition-colors"
                >
                  {t("Run Sample Workflow")}
                </button>
                {sampleConfirmation && (
                  <div className="flex items-start gap-1.5 text-[11.5px] text-[#116653] bg-[#C9DDD7]/35 border border-[#16836B]/30 rounded-lg px-2.5 py-2">
                    <CheckCircle2 size={14} className="mt-0.5 flex-none text-[#16836B]" />
                    <span>{sampleConfirmation}</span>
                  </div>
                )}
              </form>

              <div className="pt-1 flex items-center justify-between gap-2 text-[12.5px]">
                <span className="inline-flex items-center gap-1.5 text-[#16836B] font-medium">
                  <ShieldCheck size={14} aria-hidden />
                  {t(product.sampleAction.confirmationTitle)}
                </span>
                <span className="text-[#64748B]">{t("Sample data only")}</span>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <Link
                  href={product.href}
                  className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#172A3A] text-white text-[14px] font-semibold hover:bg-[#171A1D] hover:text-white transition-colors"
                >
                  {t("Explore {name}", { name: product.name })}
                  <ArrowRight size={15} aria-hidden />
                </Link>
                {product.secondaryCta && (
                  <Link
                    href={product.secondaryCta.href}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-[#C7CDD1] bg-white text-[#171A1D] text-[13.5px] font-semibold hover:border-[#16836B] transition-colors"
                  >
                    {t(product.secondaryCta.label)}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
