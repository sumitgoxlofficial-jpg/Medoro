"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, ArrowRight, Eye, Hospital, Maximize2, MessageCircle, MousePointerClick, Pause, Pill, Play,
  RotateCcw, ScanBarcode, Search, ShieldCheck, Smartphone, Tablet, Warehouse,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { DottedPatternBackground, HalftonePattern } from "./background-engine";
import { LaptopPresentation, SmartphonePresentation, type ScreenSlide } from "./device-mockups";

type HotspotStep = {
  id: string;
  label: string;
  title: string;
  detail: string;
  x: number;
  y: number;
  image?: string;
  sampleCode: string;
  sampleStatus: string;
};

type StudioProduct = {
  id: string;
  name: string;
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
        image: "/hms/live-demo-overview.webp",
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
        image: "/hms/live-demo-overview.webp",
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
        image: "/hms/live-demo-overview.webp",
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
        image: "/three/hospital-pharmacy.webp",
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
        image: "/three/hospital-pharmacy.webp",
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
    id: "distribution",
    name: "Medoro Distribution",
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
        image: "/site/dist-dashboard.webp",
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
        image: "/site/dist-dashboard.webp",
        sampleCode: "GDN-ROUTE-04",
        sampleStatus: "Dispatch Manifest Ready",
      },
    ],
  },
];

type CameraAngle = "perspective" | "front" | "zoom";

/**
 * Homepage Part 9 & 10 — Interactive Product Ecosystem & Coordinated Tour:
 * Clean editorial ivory/soft-grey stage (Part 4.4) keeping authentic software screenshots crystal clear,
 * pairing LaptopPresentation & SmartphonePresentation across all 5 verified Medoro products.
 */
export function CinematicProductStudio() {
  const t = useT();
  const lang = useLang();

  const [productIdx, setProductIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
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
    }, 4200);
    return () => window.clearInterval(timer);
  }, [autoPlay, product.steps.length]);

  // Auto-Play interval triggered cleanly only when user enables Auto-Play Mode
  const allSlides = useMemo<ScreenSlide[]>(() => {
    const map = new Map<string, ScreenSlide>();
    for (const p of STUDIO_PRODUCTS) {
      for (const s of p.steps) {
        const src = s.image ?? (lang === "hi" && p.hiImage ? p.hiImage : p.defaultImage);
        map.set(s.id, { id: s.id, src, alt: `${p.name} — ${s.title}` });
      }
    }
    return [...map.values()];
  }, [lang]);

  const phoneSlides = useMemo<ScreenSlide[]>(
    () =>
      STUDIO_PRODUCTS.map((p) => ({
        id: p.id,
        src: p.mobileImage,
        alt: t("Mobile preview"),
      })),
    [t],
  );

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
    setAutoPlay(false);
  };

  const toggleAutoPlay = () => {
    setAutoPlay((cur) => {
      const next = !cur;
      if (next) {
        window.setTimeout(() => {
          setStepIdx((i) => (i + 1) % product.steps.length);
        }, 650);
      }
      return next;
    });
  };

  const hotspotsOverlay = (
    <>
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
                ? "bg-[#10B981] text-[#07120E] border-white scale-110 shadow-[0_0_24px_rgba(16,185,129,.85)]"
                : "bg-[#123C2E]/90 text-[#D1FAE5] border-[#10B981]/60 hover:scale-110"
            }`}
          >
            {idx + 1}
          </button>
        );
      })}

      {/* Animated Cursor Beacon */}
      <div
        aria-hidden
        style={{ left: `${step.x}%`, top: `${step.y}%` }}
        className="pointer-events-none absolute z-20 transition-all duration-700 ease-out"
      >
        <span className="home-cursor-ring absolute left-0 top-0 size-11 rounded-full border-2 border-[#10B981]" />
      </div>

      {/* Tooltip Overlay */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 min-[640px]:inset-x-5 min-[640px]:bottom-4 z-20">
        <div className="rounded-xl bg-[#0B2119]/92 backdrop-blur-md border border-[#10B981]/40 p-3 min-[640px]:px-4 min-[640px]:py-3 shadow-xl flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6EE7B7]">{t(step.label)}</div>
            <div className="text-[13.5px] font-semibold text-white truncate">{t(step.title)}</div>
          </div>
          <span className="site-num rounded-md bg-white/10 px-2 py-0.5 text-[11.5px] text-[#D1FAE5]">
            {String(stepIdx + 1).padStart(2, "0")}/{String(product.steps.length).padStart(2, "0")}
          </span>
        </div>
      </div>
    </>
  );

  return (
    <section
      id="product-demo"
      aria-labelledby="studio-title"
      className="relative overflow-hidden bg-[#FCFDFC] text-[#111827] border-y border-[#E2ECE8] scroll-mt-20"
    >
      <DottedPatternBackground variant="fine" fade="edges" />
      <HalftonePattern position="bottom-left" tone="mint" className="opacity-50" />

      <div className="relative max-w-[1200px] min-[1360px]:max-w-[1320px] mx-auto px-6 max-[640px]:px-4 py-[clamp(72px,9vw,120px)] flex flex-col gap-10">
        {/* Heading */}
        <div className="grid grid-cols-12 gap-x-6 gap-y-5 items-end">
          <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-4">
            <span className="inline-flex items-center gap-2 self-start rounded-full border border-[#B7DCD7] bg-[#F8FAF9] px-3.5 py-1 text-[13px] font-semibold text-[#123C2E]">
              <MousePointerClick size={14} aria-hidden className="text-[#10B981]" />
              {t("Interactive Product Studio")}
            </span>
            <h2 id="studio-title" className="site-display m-0 text-[clamp(34px,4.4vw,54px)] text-[#111827]">
              {t("Inspect every product interface")} <span className="home-editorial-italic text-[#123C2E]">{t("across screens.")}</span>
            </h2>
          </div>
          <p data-reveal className="col-span-12 min-[1000px]:col-span-5 m-0 text-[17px] leading-[1.6] text-[#667085]">
            {t("Switch across Medoro platforms, rotate device framing and step through authentic software screens with sample interface data.")}
          </p>
        </div>

        {/* Product Switcher Tabs & Mode Toggle */}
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
                      ? "bg-[#123C2E] text-white border-[#123C2E] shadow-sm"
                      : "bg-white text-[#667085] border-[#DCE8E3] hover:border-[#123C2E] hover:text-[#111827]"
                  }`}
                >
                  <p.Icon size={15} aria-hidden className={on ? "text-[#10B981]" : ""} />
                  <span>{t(p.name)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleAutoPlay}
              className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-[13px] font-semibold border cursor-pointer transition-colors ${
                autoPlay
                  ? "bg-[#D1FAE5] text-[#123C2E] border-[#10B981]"
                  : "bg-white text-[#667085] border-[#DCE8E3] hover:border-[#123C2E] hover:text-[#111827]"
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
              className="inline-flex items-center justify-center size-9 rounded-lg border border-[#DCE8E3] bg-white text-[#667085] hover:border-[#123C2E] hover:text-[#111827] cursor-pointer"
            >
              <RotateCcw size={14} aria-hidden />
            </button>
          </div>
        </div>

        {/* Coordinated Laptop + Smartphone Stage & Explorer */}
        <div className="grid grid-cols-12 gap-6 items-center">
          <div className="col-span-12 min-[1024px]:col-span-8 home-device-stage flex flex-col gap-3">
            {/* Stationary flat header & 3D Camera Angle bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE8E3] bg-[#F8FAF9] px-4 py-2.5">
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#111827]">
                <span className="size-2 rounded-full bg-[#10B981]" />
                <span className="font-semibold">{t(product.name)}</span>
                <span className="text-[#667085] hidden min-[480px]:inline">· {t(product.positioning)}</span>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-white p-1 border border-[#DCE8E3]">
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
                      angle === k ? "bg-[#123C2E] text-white" : "text-[#667085] hover:text-[#111827]"
                    }`}
                  >
                    <Icon size={12} aria-hidden />
                    <span>{t(lbl)}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Tilted Laptop & Coordinated Mobile Device Frame */}
            <div className="home-device-tilt relative rounded-3xl border border-[#DCE8E3] bg-[#F8FAF9] p-4 min-[640px]:p-6 shadow-[0_32px_75px_-34px_rgba(18,60,46,.22)]" data-angle={angle}>
              <LaptopPresentation
                title={`medoro.in · ${t(step.title)}`}
                badge={t("Sample Interface Preview")}
                slides={allSlides}
                activeId={step.id}
                overlay={hotspotsOverlay}
                sizes="(min-width: 1024px) 760px, calc(100vw - 48px)"
              />

              <div className="hidden min-[760px]:flex items-end justify-between gap-4 mt-4 px-1">
                <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#667085]">
                  <Smartphone size={14} aria-hidden className="text-[#10B981]" />
                  <span>{t(product.tabletTag)}</span>
                </div>
                <div className="w-[104px] -mt-20 mr-2 relative z-30">
                  <SmartphonePresentation slides={phoneSlides} activeId={product.id} />
                </div>
              </div>
            </div>
          </div>

          {/* Right Explorer Panel */}
          <div className="col-span-12 min-[1024px]:col-span-4 flex flex-col gap-4">
            <div className="rounded-2xl border border-[#DCE8E3] bg-white p-5 flex flex-col gap-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold uppercase tracking-wider text-[#123C2E]">
                  {t("Guided Feature Explorer")}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={prevStep}
                    aria-label={t("Previous step")}
                    className="size-8 rounded-lg border border-[#DCE8E3] bg-[#F8FAF9] text-[#111827] flex items-center justify-center hover:border-[#123C2E] cursor-pointer"
                  >
                    <ArrowLeft size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={nextStep}
                    aria-label={t("Next step")}
                    className="size-8 rounded-lg border border-[#DCE8E3] bg-[#F8FAF9] text-[#111827] flex items-center justify-center hover:border-[#123C2E] cursor-pointer"
                  >
                    <ArrowRight size={14} aria-hidden />
                  </button>
                </div>
              </div>

              <label className="relative block">
                <span className="sr-only">{t("Filter product workflows")}</span>
                <Search size={14} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
                <input
                  type="search"
                  suppressHydrationWarning
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder={t("Filter workflow steps (sample)…")}
                  className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#F8FAF9] border border-[#DCE8E3] text-[13px] text-[#111827] placeholder:text-[#667085] focus:border-[#123C2E] focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-2">
                {filteredWorkflows.length === 0 ? (
                  <p className="m-0 text-[13px] text-[#667085] py-2">{t("No matching workflow step in this sample view.")}</p>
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
                            ? "bg-[#D1FAE5]/45 border-[#10B981] shadow-xs"
                            : "bg-[#F8FAF9] border-[#E2ECE8] hover:border-[#123C2E]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13.5px] font-semibold text-[#111827]">{t(s.label)}</span>
                          <span className="site-num text-[11px] font-semibold text-[#123C2E]">{s.sampleCode}</span>
                        </div>
                        <p className="m-0 mt-1 text-[12.5px] leading-snug text-[#667085]">{t(s.detail)}</p>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="pt-2 border-t border-[#E2ECE8] flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-[12px] text-[#667085]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#123C2E]">
                    <ShieldCheck size={14} aria-hidden className="text-[#10B981]" />
                    {t(step.sampleStatus)}
                  </span>
                  <span>{t("Sample data only")}</span>
                </div>
                <Link
                  href={product.href}
                  className="home-magnetic site-link-arrow inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#123C2E] text-white text-[14.5px] font-semibold hover:bg-[#0B2119] hover:text-white"
                >
                  {t("Explore {name}", { name: product.name })}
                  <ArrowRight size={16} aria-hidden />
                </Link>
                {product.secondaryHref && product.secondaryLabel ? (
                  <Link
                    href={product.secondaryHref}
                    className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-[#DCE8E3] text-[#111827] text-[13.5px] font-semibold hover:border-[#123C2E] hover:text-[#123C2E]"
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
