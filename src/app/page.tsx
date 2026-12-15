import type { Metadata } from "next";
import {
  Activity, ArrowRight, Boxes, BriefcaseBusiness, Building2, Check, Cloud, Database, FileCheck, Flag, FlaskConical,
  GitBranch, Handshake, HeartPulse, Hospital, Languages, Layers, LayoutGrid, Lock, LogIn, Mail, MessageCircle, Network, Pill,
  Plus, ReceiptIndianRupee, ScanBarcode, Server, ShieldCheck, SlidersHorizontal, Sparkles, Stethoscope, Store, UserCheck, Users,
  Warehouse, Workflow,
} from "lucide-react";
import { cookies } from "next/headers";
import { SiteHeader, SiteMotion, WhatsAppFab, WA_DEMO } from "@/components/site/chrome";
import { SiteLangCarryOver } from "@/components/site/header";
import { Marquee } from "@/components/site/interactive";
import { BRAND } from "@/data/brand";
import { JsonLd } from "@/components/seo/json-ld";
import { WEBSITE_ID, ORG_ID, absoluteUrl, faqSchema } from "@/lib/seo";
import { getLang } from "@/server/lang";
import { tFor } from "@/lib/tr";
import { HelpArt, SupplyChainArt } from "@/components/site/decor";
import { PersistentShaderBackground } from "@/components/site/home/shader-background";
import { HomepageMotionEngine } from "@/components/site/home/homepage-motion-engine";
import { CinematicHeroStage } from "@/components/site/home/cinematic-hero-stage";
import { CinematicProductStudio } from "@/components/site/home/cinematic-product-studio";
import { Ecosystem3DStage } from "@/components/site/home/ecosystem-3d-stage";
import { HomepageFooter } from "@/components/site/home/homepage-footer";
import { ScrollStoryScene } from "@/components/site/home/kinetic-typography";
import { ProductTours } from "@/components/site/product-tours";

/**
 * Medoro corporate homepage: positions Medoro as a Medical Software & Healthcare Technology Company connecting
 * hospitals, healthcare professionals, hospital pharmacies, retail pharmacies, distributors and patients, while
 * preserving the existing visual identity, hero composition and motion language.
 */
const TITLE = "Medoro | Healthcare Technology & Medical Software Solutions";
const DESC = "Medoro develops intelligent healthcare software solutions including Hospital Management Systems, Hospital Automation, PharmaFlow, Pharmacy Management and Pharmaceutical Distribution Software.";
const KEYWORDS = [
  "Medoro",
  "Medoro healthcare technology",
  "medical software solutions india",
  "hospital management system india",
  "hospital whatsapp automation",
  "Medoro HMS",
  "Medoro Hospital Automation",
  "Medoro PharmaFlow",
  "Medoro Pharmacy",
  "Medoro Distribution",
  "pharmacy management software",
  "pharmaceutical distribution software",
];

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const t = tFor(lang);
  const title = t(TITLE), description = t(DESC);
  return {
    title: { absolute: title },
    description,
    keywords: KEYWORDS,
    applicationName: "Medoro",
    alternates: { canonical: "/" },
    robots: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
    openGraph: { type: "website", url: "/", siteName: "Medoro", title, description, locale: lang === "hi" ? "hi_IN" : "en_IN" },
    twitter: { card: "summary_large_image", title, description },
  };
}

type ProductCard = {
  id: string;
  Icon: typeof Check;
  name: string;
  positioning: string;
  audience: string;
  href: string;
  line: string;
  points: string[];
  variant: "hms" | "dark" | "white";
  hasHmsAuth?: boolean;
};

/** Featured clinical, automation and hospital pharmacy platforms shown prominently at the top of Our Solutions. */
const FEATURED_SOLUTIONS: ProductCard[] = [
  {
    id: "hms",
    Icon: Hospital,
    name: "Medoro HMS",
    positioning: "Complete Hospital Management System",
    audience: "For government, private & multi-specialty hospitals, nursing homes, medical colleges and healthcare groups",
    href: "/hospital",
    line: "A comprehensive hospital management platform supporting clinical, administrative and operational workflows from UHID to IPD and TPA billing.",
    points: [
      "UHID & EHR, OPD queues, Doctor Desk and IPD/ICU ward management",
      "LIS barcoded laboratory, Radiology (RIS/PACS), OT and Blood Bank",
      "Hospital billing, TPA insurance, ABAC permissions and on-premise sync",
    ],
    variant: "hms",
    hasHmsAuth: true,
  },
  {
    id: "automation",
    Icon: MessageCircle,
    name: "Medoro Hospital Automation",
    positioning: "Intelligent Hospital & Patient Workflow Automation",
    audience: "For hospitals, multi-specialty clinics and diagnostic centres streamlining patient journeys",
    href: "/hospital/automation",
    line: "Transform WhatsApp into a structured patient-facing interface for doctor booking, diagnostic scheduling, live queue updates and report delivery.",
    points: [
      "WhatsApp doctor appointment booking and real-time slot visibility",
      "Diagnostic test scheduling for blood tests, X-ray, MRI and CT scans",
      "Live queue updates, automated reminders and secure medical report links",
    ],
    variant: "dark",
  },
  {
    id: "pharmaflow",
    Icon: Pill,
    name: "Medoro PharmaFlow",
    positioning: "Smart Hospital Pharmacy & Patient Flow Management",
    audience: "For hospital pharmacies, OPD dispensaries and clinic medical stores",
    href: "/pharmaflow",
    line: "Connect electronic prescriptions directly from the doctor’s desk to pharmacy verification, medicine preparation, live pickup queues and dispensing.",
    points: [
      "Automatic electronic prescription transfer to pharmacy dashboards",
      "Immediate or scheduled medicine collection with live pharmacy queues",
      "Pharmacist verification, preparation workflow, patient alerts and billing",
    ],
    variant: "white",
  },
];

/** Established pharmacy and pharmaceutical distribution platforms retained alongside the hospital suite. */
const CORE_PHARMA_SOLUTIONS: ProductCard[] = [
  {
    id: "pharmacy",
    Icon: ScanBarcode,
    name: "Medoro Pharmacy",
    positioning: "Pharmacy Management Software",
    audience: "For retail medical stores, pharmacy chains and clinic pharmacies",
    href: "/pharmacy",
    line: "Keyboard-first pharmacy billing, batch inventory management, GST compliance and accounting for retail pharmacy operations.",
    points: [
      "Fast counter billing, sales & purchase management",
      "Inventory management with FEFO batch and expiry tracking",
      "Indian GST returns (GSTR-1/3B), Schedule H1 registers and Tally export",
    ],
    variant: "white",
  },
  {
    id: "distribution",
    Icon: Warehouse,
    name: "Medoro Distribution",
    positioning: "Pharmaceutical Distribution Management Software",
    audience: "For pharma wholesalers, stockists, super stockists and C&F agents",
    href: "/distribution",
    line: "End-to-end wholesale order-to-cash platform covering billing, credit control, schemes, godowns and warehouse operations.",
    points: [
      "Wholesale billing, order management and GST e-invoicing",
      "Inventory management, credit control, schemes and expiry claims",
      "Warehouse operations, picking, dispatch and a chemist ordering portal",
    ],
    variant: "white",
  },
];

/** Immediate promises displayed right under the hero. */
const TRUST: [typeof Check, string][] = [
  [Flag, "Made in India"],
  [HeartPulse, "Hospitals & Pharma"],
  [Database, "Your data stays with you"],
  [Languages, "English and हिंदी"],
  [MessageCircle, "Real people on WhatsApp"],
];

/** Company overview facts grounded in the actual 5-product architecture. */
const FACTS: [string, string][] = [
  ["5", "software platforms spanning hospitals, patient automation, hospital pharmacies, retail chemists and distributors"],
  ["1", "shared focus: intelligent, reliable workflows for Indian healthcare and pharma"],
  ["0", "patient, diagnostic or invoice records kept on shared public servers for customer-hosted deployments"],
];

/** Connected Healthcare Ecosystem stages mapped left-to-right alongside the diagram. */
const ECOSYSTEM_STEPS: [typeof Check, string, string, string][] = [
  [MessageCircle, "Patient", "Books doctors, lab tests & receives updates on WhatsApp", "/hospital/automation"],
  [Stethoscope, "Doctor", "Reviews UHID history, OPD queue & signs e-Prescriptions", "/hospital"],
  [Hospital, "Hospital", "Coordinates OPD, IPD, ICU wards, OT & billing in Medoro HMS", "/hospital"],
  [FlaskConical, "Diagnostics", "Runs pathology (LIS) & radiology (RIS) bookings and reports", "/hospital/automation"],
  [Pill, "Hospital Pharmacy", "Prepares, verifies & dispenses e-Rx queues via PharmaFlow", "/pharmaflow"],
  [Store, "Pharmacy Operations", "Runs retail counter billing & wholesale distributor resupply", "/pharmacy"],
];

/** Industries served by Medoro's expanded portfolio. */
const SERVE: [typeof Check, string, string, string][] = [
  [Hospital, "Hospitals", "Medoro HMS", "/hospital"],
  [Building2, "Healthcare Groups", "Medoro HMS & Automation", "/hospital"],
  [Stethoscope, "Clinics", "Medoro HMS & Automation", "/hospital/automation"],
  [HeartPulse, "Nursing Homes", "Medoro HMS", "/hospital"],
  [FlaskConical, "Diagnostic Centres", "Automation & LIS", "/hospital/automation"],
  [Pill, "Hospital Pharmacies", "Medoro PharmaFlow", "/pharmaflow"],
  [Store, "Retail Pharmacies", "Medoro Pharmacy", "/pharmacy"],
  [Warehouse, "Pharmaceutical Distributors", "Medoro Distribution", "/distribution"],
];

/** Operational challenges Medoro addresses across clinical care and medicine supply. */
const CHALLENGES: [typeof Check, string, string][] = [
  [Network, "Disconnected healthcare systems", "Bridging clinical desks, laboratories, pharmacies and patient communication where standalone tools leave staff re-entering data."],
  [Workflow, "Manual hospital operations", "Replacing paper registers, phone booking logs and manual slip handoffs with structured digital records."],
  [Activity, "Patient waiting and inefficient queues", "Giving patients visibility into OPD tokens, diagnostic slots and pharmacy preparation status before they reach the counter."],
  [Stethoscope, "Fragmented clinical workflows", "Connecting patient UHID records across reception, doctor consultation, laboratory testing, ward care and billing."],
  [Pill, "Pharmacy operational difficulties", "Eliminating prescription transcription delays, counter bottlenecks and manual schedule register compilation."],
  [Layers, "Inventory management challenges", "Preventing expiry write-offs and stockouts with batch-level FEFO tracking, reorder alerts and purchase reconciliation."],
  [ReceiptIndianRupee, "Repetitive administrative work", "Automating appointment reminders, GST tax splits, e-invoicing and recurring operational reporting."],
  [LayoutGrid, "Limited operational visibility", "Giving administrators accurate, role-scoped views into department queues, dispensing throughput and business performance."],
];

/** Why healthcare organisations and pharmacies choose Medoro ("Technology Designed Around Healthcare."). */
const WHY: [typeof Check, string, string][] = [
  [HeartPulse, "Healthcare-focused software", "Purpose-built around medical records, drug schedules, batch/expiry rules and hospital queues—never generic ERP templates."],
  [Workflow, "Intelligent workflow automation", "Practical automation across WhatsApp booking, live queue tokens, e-Prescription routing and diagnostic report notifications."],
  [GitBranch, "Connected operational systems", "Products work independently where you start, and connect across hospital, lab and pharmacy desks through supported integrations."],
  [SlidersHorizontal, "Configurable solutions", "Role-based access controls, department schedules, tax rules and notification workflows tailored to each facility."],
  [Boxes, "Scalable architecture", "Designed for single-doctor clinics and neighbourhood chemists through to multi-unit hospitals and wholesale distributors."],
  [Lock, "Security-conscious design", "Two-step sign-in, attribute-based access controls, audit logs, encrypted backups and DPDP consent tracking."],
  [Server, "Flexible deployment", "Run on managed cloud, hospital-owned infrastructure or on-premise servers based on your clinical and data policies."],
  [Handshake, "Implementation and support", "Migration assistance, staff onboarding and responsive support from people who understand Indian healthcare operations."],
];

/** Deployment models and core engineering capabilities shown in the dark Technology & Deployment band. */
const TECH_DEPLOY: [typeof Check, string, string][] = [
  [Cloud, "Cloud-based deployment", "Launch quickly on managed infrastructure with HTTPS, automated backups and multi-branch browser access."],
  [Building2, "Hospital-owned infrastructure", "Host Medoro within your healthcare group’s own VPC or private cloud account so clinical data never leaves your boundary."],
  [Server, "On-premise deployment", "Run Medoro locally on hospital servers or clinic counters for low-latency LAN workflows and resilience during internet outages."],
  [Network, "Configurable APIs and integrations", "Connect supported modules using webhooks, REST endpoints, WhatsApp Business Platform APIs and diagnostic lab workflows."],
  [ReceiptIndianRupee, "Indian rules & GST built in", "MRP-inclusive GST computation, Schedule H/H1/X registers, FEFO batch controls and wholesale schemes are core defaults."],
  [Languages, "DPDP compliance & bilingual UI", "Audit trails, consent capture and per-user switching between English and हिंदी across supported interfaces."],
];

const WORKS_WITH = [
  "WhatsApp Business Platform",
  "GST and e-invoice",
  "REST APIs & Webhooks",
  "Tally",
  "UPI",
  "Google Drive",
  "Excel and CSV",
  "80 mm thermal printers",
  "Barcode scanners",
  "Windows",
  "macOS",
  "Linux",
  "Android",
];

/** Corporate links for visitors exploring Medoro as a company. */
const COMPANY: [typeof Check, string, string, string][] = [
  [Building2, "About Medoro", "Who we are, what we build and how we support Indian healthcare.", "/about-medoro"],
  [Handshake, "Partners", "Refer hospitals, pharmacies and distributors, and earn with Medoro.", "/partners"],
  [Users, "Operating partners", "Run a Medoro regional sales team and earn on the sales it brings in.", "/partner-with-medoro"],
  [BriefcaseBusiness, "Careers", "Help build intelligent software for India’s healthcare and pharma ecosystem.", "/careers"],
];

const eyebrow = "text-[13px] font-semibold uppercase tracking-[0.18em] text-[#10B981]";
const h2 = "site-display m-0 text-[clamp(34px,4.4vw,56px)] text-white";
const lead = "m-0 text-[clamp(17px,1.4vw,19px)] leading-[1.6] text-[#D1FAE5]/75";
const wrap = "max-w-[1200px] mx-auto px-6 max-[640px]:px-4";

const pageLd = {
  "@type": "WebPage",
  "@id": `${absoluteUrl("/")}/#webpage`,
  url: absoluteUrl("/"),
  name: TITLE,
  description: DESC,
  inLanguage: ["en-IN", "hi-IN"],
  isPartOf: { "@id": WEBSITE_ID },
  about: { "@id": ORG_ID },
};

const FAQ: [string, string][] = [
  [
    "What is Medoro?",
    "Medoro is an Indian healthcare technology and medical software company building connected software platforms: Medoro HMS for hospitals and clinics, Medoro Hospital Automation for WhatsApp patient workflows, Medoro PharmaFlow for hospital pharmacies, Medoro Pharmacy for retail chemists, and Medoro Distribution for pharma wholesalers.",
  ],
  [
    "Can we use individual Medoro products without deploying everything at once?",
    "Yes. Every Medoro product can be adopted independently—for example, starting with Medoro HMS, Medoro Pharmacy, Medoro PharmaFlow or Medoro Distribution—and connected through supported integrations as your operations grow.",
  ],
  [
    "How do Medoro HMS, Hospital Automation and PharmaFlow work together?",
    "Medoro HMS runs core hospital clinical and administrative workflows. Hospital Automation handles WhatsApp appointment booking, diagnostic scheduling, live queue alerts and secure report delivery alongside your HMS schedules. Medoro PharmaFlow streamlines e-Prescriptions into pharmacy verification, preparation and patient medicine collection queues.",
  ],
  [
    "Is Medoro still built for retail pharmacies and pharma distributors?",
    "Yes. Medoro Pharmacy (for retail medical stores and chains) and Medoro Distribution (for wholesalers, stockists and C&F agents) remain core products in our portfolio alongside our hospital and healthcare automation platforms.",
  ],
  [
    "What deployment options does Medoro support?",
    "Depending on the product and facility policy, Medoro supports cloud-based deployment, hospital-owned private cloud infrastructure, and on-premise server or LAN installations with offline resilience for counters.",
  ],
  [
    "How do we book a demo or get started?",
    "Explore any product page directly, start a 7-day free trial for pharmacy or open the HMS portal, or book a guided demo on WhatsApp tailored to your hospital, clinic or pharmacy workflow.",
  ],
];
const faqLd = faqSchema(FAQ);

function SolutionCard({ f, index }: { f: TranslatedSolutionCard; index: number }) {
  const dark = f.variant === "dark";
  const hms = f.variant === "hms";
  return (
    <article
      data-reveal
      style={{ ["--d" as string]: index }}
      className={`site-lift site-3d-card h-full relative overflow-hidden rounded-2xl p-[clamp(24px,3.2vw,36px)] flex flex-col gap-5 backdrop-blur-md transition-colors ${
        dark
          ? "bg-gradient-to-br from-[#0B2119]/95 via-[#07120E]/92 to-[#0B2119]/90 border border-[#10B981]/35 text-white shadow-[0_24px_60px_-28px_rgba(16,185,129,0.28)]"
          : hms
            ? "bg-gradient-to-br from-[#0E2C22]/90 via-[#0B2119]/88 to-[#07120E]/92 border border-[#10B981]/45 text-white shadow-[0_24px_60px_-28px_rgba(16,185,129,0.34)]"
            : "bg-[#0B2119]/72 border border-[#10B981]/20 text-white hover:border-[#10B981]/45"
      }`}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-16 size-44 rounded-full bg-[#10B981]/10 blur-2xl"
      />
      <div className="relative flex items-start justify-between gap-3">
        <span
          className={`size-14 rounded-xl flex items-center justify-center flex-none border ${
            hms
              ? "bg-[#10B981] text-[#07120E] border-[#10B981]"
              : dark
                ? "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/35"
                : "bg-white/[0.06] text-[#D1FAE5] border-white/15"
          }`}
        >
          <f.Icon size={28} aria-hidden />
        </span>
        <span
          className={`rounded-full px-3 py-1 text-[12px] font-semibold leading-tight border ${
            hms || dark
              ? "bg-[#10B981]/12 text-[#D1FAE5] border-[#10B981]/30"
              : "bg-white/[0.06] text-[#D1FAE5]/80 border-white/15"
          }`}
        >
          {f.positioning}
        </span>
      </div>
      <div className="relative flex flex-col gap-1.5">
        <h3 className="m-0 text-[25px] font-semibold tracking-[-.01em] text-white">{f.name}</h3>
        <span className="text-[14.5px] text-[#D1FAE5]/65">{f.audience}</span>
      </div>
      <p className="relative m-0 text-[16px] leading-[1.55] text-[#D1FAE5]/90">{f.line}</p>
      <ul className="relative m-0 p-0 list-none flex flex-col gap-2.5">
        {f.points.map((x) => (
          <li key={x} className="flex gap-2.5 items-start text-[14.5px] text-[#D1FAE5]/80">
            <Check size={17} aria-hidden className="text-[#10B981] mt-[3px] flex-none" />
            <span>{x}</span>
          </li>
        ))}
      </ul>
      <div className="relative mt-auto flex flex-col gap-2.5 pt-2">
        <a
          href={f.href}
          className={`self-start site-link-arrow inline-flex items-center gap-2 min-h-12 py-2.5 px-5 rounded-xl text-[15px] font-semibold transition-all ${
            dark || hms
              ? "bg-[#10B981] text-[#07120E] hover:bg-[#D1FAE5] hover:text-[#07120E]"
              : "bg-white/10 text-white border border-white/20 hover:bg-[#10B981] hover:text-[#07120E] hover:border-[#10B981]"
          }`}
        >
          {f.exploreLabel}
          <ArrowRight size={18} aria-hidden />
        </a>
        {f.hasHmsAuth ? (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/signin?next=/hms"
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[#10B981]/30 bg-white/[0.04] text-[#D1FAE5] text-[13.5px] font-semibold transition-colors hover:border-[#10B981] hover:text-white"
            >
              <LogIn size={15} aria-hidden className="text-[#10B981]" />
              {f.signInLabel}
            </a>
            <a
              href="/hospital-signup"
              className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg text-[13.5px] font-semibold text-[#10B981] hover:text-[#D1FAE5] hover:underline underline-offset-4"
            >
              {f.createWorkspaceLabel}
            </a>
          </div>
        ) : null}
      </div>
    </article>
  );
}

type TranslatedSolutionCard = ProductCard & {
  exploreLabel: string;
  signInLabel: string;
  createWorkspaceLabel: string;
};

export default async function Home() {
  const lang = await getLang();
  const t = tFor(lang);
  // Visitors who chose हिंदी on the old homepage toggle (kept in the browser) get the site-wide cookie once.
  const carryOver = !(await cookies()).has("medoro_lang");
  const translateCard = (c: ProductCard): TranslatedSolutionCard => ({
    ...c,
    name: t(c.name),
    positioning: t(c.positioning),
    audience: t(c.audience),
    line: t(c.line),
    points: c.points.map((p) => t(p)),
    exploreLabel: t("Explore {name}", { name: c.name }),
    signInLabel: t("Sign in to HMS"),
    createWorkspaceLabel: t("Create hospital workspace"),
  });

  return (
    <div className="site-root home-obsidian relative bg-[#07120E] text-white overflow-x-clip">
      <PersistentShaderBackground />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:bg-[#0B2119] focus:text-white focus:px-4 focus:py-2 focus:rounded-lg focus:border focus:border-[#10B981]/40">{t("Skip to content")}</a>
      <SiteHeader />
      <SiteMotion />
      <HomepageMotionEngine />
      <div aria-hidden className="site-progress" />
      {carryOver ? <SiteLangCarryOver /> : null}
      <JsonLd data={[pageLd, faqLd]} />

      <main id="main" className="relative z-10">
        {/* Section A — Cinematic Hero Stage */}
        <CinematicHeroStage />

        {/* Core trust strip */}
        <section aria-label={t("Why businesses trust Medoro")} className="relative isolate border-y border-[#10B981]/20 bg-[#0B2119]/65 backdrop-blur-md">
          <ul className={`${wrap} m-0 list-none py-7 grid gap-x-6 gap-y-4 grid-cols-2 min-[720px]:grid-cols-3 min-[1100px]:grid-cols-5`}>
            {TRUST.map(([Icon, l], i) => (
              <li key={l} data-reveal style={{ ["--d" as string]: i }} className="flex items-center gap-2.5 text-[15px] font-semibold text-white">
                <span className="size-9 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center flex-none">
                  <Icon size={18} aria-hidden className="text-[#10B981]" />
                </span>
                {t(l)}
              </li>
            ))}
          </ul>
        </section>

        {/* Part 6 — Signature Scroll-Controlled Kinetic Typography */}
        <ScrollStoryScene />

        {/* Section B — About Medoro */}
        <section id="about" aria-labelledby="about-title" className="relative isolate bg-[#07120E]/50 border-t border-[#10B981]/15">
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] grid grid-cols-12 gap-x-6 gap-y-10 items-start`}>
            <div data-reveal className="col-span-12 min-[1000px]:col-span-5 flex flex-col gap-5">
              <span className={eyebrow}>{t("About Medoro")}</span>
              <h2 id="about-title" className={h2}>{t("Building the Future of Healthcare Technology.")}</h2>
              <div className="mt-3 rounded-2xl border border-[#10B981]/20 bg-[#0B2119]/70 p-4 backdrop-blur-sm">
                <SupplyChainArt className="w-full max-w-[440px] h-auto brightness-110 contrast-95" />
              </div>
            </div>
            <div data-reveal className="col-span-12 min-[1000px]:col-span-6 min-[1000px]:col-start-7 flex flex-col gap-5">
              <p className={lead}>
                {t("Medoro is a healthcare technology company developing intelligent software solutions for hospitals, pharmacies, healthcare organisations and pharmaceutical businesses. Our platforms simplify operations, connect workflows and enable smarter healthcare delivery.")}
              </p>
              <p className={lead}>
                {t("Across hospital departments, WhatsApp patient communication, hospital pharmacy queues, retail counters and pharmaceutical distribution, every platform is built in India in English and हिंदी on infrastructure you control.")}
              </p>
              <a href="/about-medoro" className="site-link-arrow self-start inline-flex items-center gap-1.5 text-[16px] font-semibold text-[#10B981] underline underline-offset-4 decoration-[#10B981]/35 hover:text-[#D1FAE5] hover:decoration-[#D1FAE5]">
                {t("More about Medoro")}
                <ArrowRight size={16} aria-hidden />
              </a>
            </div>
            <dl className="col-span-12 m-0 grid grid-cols-1 min-[720px]:grid-cols-3 border-y border-[#10B981]/20 bg-[#0B2119]/45 backdrop-blur-sm rounded-2xl px-2">
              {FACTS.map(([n, d], i) => (
                <div key={d} data-reveal style={{ ["--d" as string]: i }} className={`flex flex-col gap-2 py-8 min-[720px]:px-6 ${i > 0 ? "min-[720px]:border-l max-[719px]:border-t border-[#10B981]/20" : "min-[720px]:pl-4"}`}>
                  <dt className="site-display text-[clamp(44px,5vw,64px)] leading-none text-[#10B981]">{n}</dt>
                  <dd className="m-0 text-[16px] text-[#D1FAE5]/80">{t(d)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Section C — Our Solutions (all 5 products) */}
        <section id="products" aria-labelledby="products-title" className="bg-[#0B2119]/45 border-y border-[#10B981]/20 backdrop-blur-[2px]">
          <div className={`${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-10`}>
            <div className="grid grid-cols-12 gap-x-6 gap-y-5 items-end">
              <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-5">
                <span className={eyebrow}>{t("Our Solutions")}</span>
                <h2 id="products-title" className={h2}>{t("Intelligent platforms across clinical care and pharmacy.")}</h2>
              </div>
              <p data-reveal className={`${lead} col-span-12 min-[1000px]:col-span-5`}>
                {t("Five dedicated platforms designed to work independently or connect hospitals, diagnostics, pharmacies and distribution operations.")}
              </p>
            </div>
            <div data-gsap-stagger className="grid gap-5 min-[1000px]:grid-cols-3">
              {FEATURED_SOLUTIONS.map((f, i) => (
                <div key={f.id} data-gsap-item>
                  <SolutionCard f={translateCard(f)} index={i} />
                </div>
              ))}
            </div>
            <div data-gsap-stagger className="grid gap-5 min-[860px]:grid-cols-2">
              {CORE_PHARMA_SOLUTIONS.map((f, i) => (
                <div key={f.id} data-gsap-item>
                  <SolutionCard f={translateCard(f)} index={i + 3} />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Embedded Interactive Product Demonstration & 3D Device Showcase (Homepage Only) */}
        <CinematicProductStudio />

        {/* Section D — Connected Healthcare Ecosystem */}
        <section id="ecosystem" aria-labelledby="ecosystem-title" className="relative isolate bg-[#07120E]/55 border-b border-[#10B981]/20">
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-10`}>
            <div className="grid grid-cols-12 gap-x-6 gap-y-5 items-end">
              <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-5">
                <span className={eyebrow}>{t("Connected Healthcare Ecosystem")}</span>
                <h2 id="ecosystem-title" className={h2}>{t("One Healthcare Ecosystem. Connected Solutions.")}</h2>
              </div>
              <p data-reveal className={`${lead} col-span-12 min-[1000px]:col-span-5`}>
                {t("Medoro products support every step of patient care and medicine supply—deployable individually today and connectable across systems through supported integrations.")}
              </p>
            </div>
            <div className="w-full" data-gsap-reveal>
              <Ecosystem3DStage />
            </div>
            <ol data-gsap-stagger className="m-0 p-0 list-none grid gap-4 min-[640px]:grid-cols-2 min-[1000px]:grid-cols-3 min-[1200px]:grid-cols-6">
              {ECOSYSTEM_STEPS.map(([Icon, stage, summary, href], i) => (
                <li key={stage} data-gsap-item>
                  <a href={href} className="site-lift group h-full flex flex-col gap-2.5 rounded-xl border border-[#10B981]/25 bg-[#0B2119]/75 backdrop-blur-md p-4 text-white hover:border-[#10B981]/70 hover:text-white">
                    <div className="flex items-center justify-between">
                      <span className="size-9 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center"><Icon size={18} aria-hidden className="text-[#10B981]" /></span>
                      <span className="site-num text-[12.5px] font-semibold text-[#10B981]">{String(i + 1).padStart(2, "0")}</span>
                    </div>
                    <span className="text-[16.5px] font-semibold text-white">{t(stage)}</span>
                    <span className="text-[13.5px] leading-[1.45] text-[#D1FAE5]/75">{t(summary)}</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <ProductTours t={t} />

        {/* Section E — Industries We Serve */}
        <section id="serve" aria-labelledby="serve-title" className="relative isolate bg-[#07120E]/50 border-t border-[#10B981]/15">
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-10`}>
            <div data-reveal className="flex flex-col gap-5 max-w-[780px]">
              <span className={eyebrow}>{t("Industries We Serve")}</span>
              <h2 id="serve-title" className={h2}>{t("Built for healthcare providers and pharmacy businesses.")}</h2>
            </div>
            <ul data-gsap-stagger className="m-0 p-0 list-none grid gap-4 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-4">
              {SERVE.map(([Icon, who, product, href]) => (
                <li key={who} data-gsap-item>
                  <a href={href} className="site-lift site-3d-card group h-full flex items-center gap-3.5 rounded-xl border border-[#10B981]/20 bg-[#0B2119]/70 backdrop-blur-md p-5 text-white hover:border-[#10B981]/65 hover:text-white">
                    <span className="size-11 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center flex-none">
                      <Icon size={21} aria-hidden className="text-[#10B981]" />
                    </span>
                    <span className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-[16px] font-semibold leading-snug text-white">{t(who)}</span>
                      <span className="text-[13.5px] text-[#D1FAE5]/65">{t(product)}</span>
                    </span>
                    <ArrowRight size={17} aria-hidden className="ml-auto flex-none text-[#10B981] transition-transform group-hover:translate-x-1" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section F — Challenges We Solve */}
        <section id="challenges" aria-labelledby="challenges-title" className="bg-[#0B2119]/50 border-y border-[#10B981]/20 backdrop-blur-[2px]">
          <div className={`${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-10`}>
            <div className="grid grid-cols-12 gap-x-6 gap-y-5 items-end">
              <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-5">
                <span className={eyebrow}>{t("Challenges We Solve")}</span>
                <h2 id="challenges-title" className={h2}>{t("Removing operational friction across care and supply.")}</h2>
              </div>
              <p data-reveal className={`${lead} col-span-12 min-[1000px]:col-span-5`}>
                {t("Practical software built around the real bottlenecks hospitals, clinics, laboratories and pharmacies manage every day.")}
              </p>
            </div>
            <ul data-gsap-stagger className="m-0 p-0 list-none grid gap-4 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-4">
              {CHALLENGES.map(([Icon, title, desc]) => (
                <li key={title} data-gsap-item className="site-lift site-3d-card rounded-xl border border-[#10B981]/20 bg-[#07120E]/75 backdrop-blur-md p-5 flex flex-col gap-3">
                  <span className="size-10 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center">
                    <Icon size={20} aria-hidden className="site-breathe text-[#10B981]" />
                  </span>
                  <h3 className="m-0 text-[18px] font-semibold tracking-[-.01em] text-white">{t(title)}</h3>
                  <p className="m-0 text-[14.5px] leading-[1.55] text-[#D1FAE5]/75">{t(desc)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section G — Why Medoro */}
        <section id="why" aria-labelledby="why-title" className="relative isolate bg-[#07120E]/55">
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-12`}>
            <div data-reveal className="flex flex-col gap-5 max-w-[780px]">
              <span className={eyebrow}>{t("Why Medoro")}</span>
              <h2 id="why-title" className={h2}>{t("Technology Designed Around Healthcare.")}</h2>
            </div>
            <ol data-gsap-stagger className="m-0 p-0 list-none grid gap-x-8 gap-y-10 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-4">
              {WHY.map(([Icon, title, d], i) => (
                <li key={title} data-gsap-item className="flex flex-col gap-3 border-t-2 border-[#10B981] pt-6">
                  <span className="flex items-center justify-between">
                    <span className="size-10 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center">
                      <Icon size={20} aria-hidden className="site-breathe text-[#10B981]" />
                    </span>
                    <span className="site-num text-[14px] text-[#10B981]">{String(i + 1).padStart(2, "0")}</span>
                  </span>
                  <h3 className="m-0 text-[20px] font-semibold tracking-[-.01em] text-white">{t(title)}</h3>
                  <p className="m-0 text-[15.5px] leading-[1.6] text-[#D1FAE5]/75">{t(d)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Section H — Technology and Deployment */}
        <section id="technology" aria-labelledby="tech-title" className="bg-[#0B2119]/70 border-y border-[#10B981]/25 text-white relative overflow-hidden backdrop-blur-md">
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-12`}>
            <div className="grid grid-cols-12 gap-x-6 gap-y-6 items-end">
              <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-5">
                <span className={eyebrow}>{t("Technology & Deployment")}</span>
                <h2 id="tech-title" className={h2}>{t("Flexible deployment engineered for Indian healthcare.")}</h2>
              </div>
              <p data-reveal className={`col-span-12 min-[1000px]:col-span-5 ${lead}`}>
                {t("Run Medoro on cloud, hospital-owned infrastructure or on-premise servers with configurable APIs and built-in Indian regulatory rules.")}
              </p>
            </div>
            <ul data-gsap-stagger className="m-0 p-0 list-none grid gap-5 min-[640px]:grid-cols-2 min-[1000px]:grid-cols-3">
              {TECH_DEPLOY.map(([Icon, title, d]) => (
                <li key={title} data-gsap-item className="site-lift rounded-xl border border-[#10B981]/20 bg-[#07120E]/75 p-6 flex flex-col gap-3 hover:border-[#10B981]/60">
                  <span className="size-11 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center">
                    <Icon size={22} aria-hidden className="site-breathe text-[#10B981]" />
                  </span>
                  <h3 className="m-0 text-[19px] font-semibold text-white">{t(title)}</h3>
                  <p className="m-0 text-[15.5px] text-[#D1FAE5]/75">{t(d)}</p>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-6 max-[720px]:flex-col max-[720px]:items-stretch max-[720px]:gap-3">
              <span className="text-[14px] text-[#D1FAE5]/70 whitespace-nowrap">{t("Works with")}</span>
              <div className="flex-1 min-w-0"><Marquee items={WORKS_WITH.map((w) => t(w))} /></div>
            </div>
          </div>
        </section>

        {/* Security and data ownership */}
        <section aria-labelledby="trust-title" className="bg-[#07120E]/55 border-b border-[#10B981]/20">
          <div className={`${wrap} py-[clamp(72px,10vw,128px)] grid grid-cols-12 gap-x-6 gap-y-10 items-center`}>
            <div data-reveal className="col-span-12 min-[1000px]:col-span-6 flex flex-col gap-5">
              <span className={eyebrow}>{t("Security and data ownership")}</span>
              <h2 id="trust-title" className={h2}>{t("Your business data is yours. Full stop.")}</h2>
              <p className={lead}>{t("Medoro runs on infrastructure you control: a PC in your shop, your own hospital server or your cloud account. Medoro’s servers see your account and plan, never your invoices, stock or patients.")}</p>
              <a href="/pharmacy#security" className="site-link-arrow self-start inline-flex items-center gap-1.5 text-[16px] font-semibold text-[#10B981] underline underline-offset-4 decoration-[#10B981]/35 hover:text-[#D1FAE5] hover:decoration-[#D1FAE5]">
                {t("How Medoro keeps your data safe")}
                <ArrowRight size={16} aria-hidden />
              </a>
            </div>
            <ul className="col-span-12 min-[1000px]:col-span-5 min-[1000px]:col-start-8 m-0 p-0 list-none grid gap-3 min-[560px]:grid-cols-2">
              {([[ShieldCheck, "Two-step sign-in"], [Lock, "Encrypted backups"], [FileCheck, "Audit trail"], [UserCheck, "DPDP consent records"], [Sparkles, "AI that never gives medical advice"], [MessageCircle, "Real people on WhatsApp"]] as [typeof Check, string][]).map(([Icon, l], i) => (
                <li key={l} data-reveal style={{ ["--d" as string]: i % 2 }} className="site-lift site-3d-card flex items-center gap-3 rounded-xl border border-[#10B981]/25 bg-[#0B2119]/75 backdrop-blur-md px-4 py-4 text-[15px] font-medium text-white">
                  <Icon size={20} aria-hidden className="text-[#10B981] flex-none" />
                  {t(l)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Company */}
        <section id="company" aria-labelledby="company-title" className="relative isolate bg-[#0B2119]/45">
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-10`}>
            <div data-reveal className="flex flex-col gap-5 max-w-[760px]">
              <span className={eyebrow}>{t("Company")}</span>
              <h2 id="company-title" className={h2}>{t("Get to know Medoro.")}</h2>
            </div>
            <ul data-gsap-stagger className="m-0 p-0 list-none grid gap-5 min-[900px]:grid-cols-4">
              {COMPANY.map(([Icon, title, d, href], i) => (
                <li key={href} data-gsap-item style={{ ["--d" as string]: i }}>
                  <a href={href} className="site-lift group h-full flex flex-col gap-3 rounded-2xl border border-[#10B981]/20 bg-[#07120E]/75 backdrop-blur-md p-7 text-white hover:border-[#10B981]/65 hover:text-white">
                    <Icon size={26} aria-hidden className="text-[#10B981]" />
                    <span className="text-[20px] font-semibold text-white">{t(title)}</span>
                    <span className="text-[15.5px] text-[#D1FAE5]/75">{t(d)}</span>
                    <span className="mt-auto pt-2 inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#10B981]">
                      {t("Learn more")}
                      <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-1" />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" aria-labelledby="faq-title" className="relative isolate border-t border-[#10B981]/20 bg-[#07120E]/60">
          <div className={`${wrap} py-[clamp(72px,10vw,128px)] grid grid-cols-12 gap-x-6 gap-y-10`}>
            <div className="col-span-12 min-[1000px]:col-span-4 flex flex-col gap-5 min-[1000px]:sticky min-[1000px]:top-28 self-start">
              <span className={eyebrow}>{t("FAQ")}</span>
              <h2 id="faq-title" className={h2}>{t("About Medoro")}</h2>
              <p className="m-0 text-[16.5px] text-[#D1FAE5]/75">{t("Questions about a product? Each product page has its own FAQ, or message us on WhatsApp.")}</p>
              <div className="rounded-2xl border border-[#10B981]/20 bg-[#0B2119]/75 p-4 max-w-[340px] max-[999px]:hidden">
                <HelpArt className="w-full h-auto brightness-110" />
              </div>
            </div>
            <div className="site-faq col-span-12 min-[1000px]:col-span-7 min-[1000px]:col-start-6 flex flex-col">
              {FAQ.map(([q, a]) => (
                <details key={q} name="faq" className="border-t border-[#10B981]/20 last:border-b">
                  <summary className="flex justify-between items-center gap-6 py-5 text-[18px] font-semibold text-white rounded-md">
                    {t(q)}
                    <Plus size={20} aria-hidden className="site-plus flex-none text-[#10B981]" />
                  </summary>
                  <p className="m-0 pb-6 pr-10 text-[16px] leading-relaxed text-[#D1FAE5]/80">{t(a)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Section I — Final Cinematic CTA */}
        <section id="contact" aria-labelledby="contact-title" className={`relative isolate ${wrap} py-[clamp(56px,8vw,96px)]`}>
          <div data-reveal className="site-dark site-3d-card relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B2119]/95 via-[#07120E]/92 to-[#0E2B21]/95 border border-[#10B981]/40 text-white p-[clamp(28px,5vw,64px)] grid grid-cols-12 gap-x-6 gap-y-8 items-center shadow-[0_32px_90px_-28px_rgba(16,185,129,0.45)] backdrop-blur-xl">
            <div
              aria-hidden
              className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-[#10B981]/15 blur-3xl"
            />
            <div className="relative col-span-12 min-[1000px]:col-span-7 flex flex-col gap-4">
              <div className="inline-flex items-center gap-2 self-start rounded-full border border-[#10B981]/40 bg-[#07120E]/80 px-3.5 py-1 text-[12.5px] font-semibold text-[#D1FAE5]">
                {/* eslint-disable-next-line @next/next/no-img-element -- local static brand mark */}
                <img src="/medoro-mark.png" alt="" className="size-4 object-contain site-breathe" />
                <span>{t("Connected Healthcare Technology")}</span>
              </div>
              <h2 id="contact-title" className="site-display m-0 text-[clamp(30px,3.8vw,48px)] text-white">
                {t("Let’s Build a More")} <span className="home-editorial-italic text-[#10B981]">{t("Connected")}</span> {t("Healthcare Future.")}
              </h2>
              <p className="m-0 text-[18px] text-[#D1FAE5]/85 max-w-[580px]">
                {t("Discover how Medoro can transform your healthcare operations through intelligent medical software and connected technology.")}
              </p>
            </div>
            <div className="relative col-span-12 min-[1000px]:col-span-5 flex flex-col gap-3">
              <a href={WA_DEMO} className="home-magnetic site-link-arrow inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-[#10B981] text-[#07120E] text-[16px] font-bold hover:bg-[#D1FAE5] hover:text-[#07120E] shadow-[0_12px_30px_-10px_rgba(16,185,129,0.55)]">
                <MessageCircle size={18} aria-hidden />
                {t("Book a Demo")}
              </a>
              <div className="grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
                <a href={`mailto:${BRAND.email}`} className="home-magnetic inline-flex items-center justify-center gap-2 h-12 px-4 rounded-xl border border-[#10B981]/35 bg-white/[0.04] text-white text-[15.5px] font-semibold hover:border-[#10B981] hover:text-[#D1FAE5]">
                  <Mail size={17} aria-hidden />
                  {t("Contact Us")}
                </a>
                <a href="#products" className="home-magnetic inline-flex items-center justify-center gap-2 h-12 px-4 rounded-xl border border-white/20 bg-white/[0.06] text-white text-[15.5px] font-semibold hover:bg-white/15 hover:text-white">
                  {t("Explore Solutions")}
                  <ArrowRight size={17} aria-hidden />
                </a>
              </div>
              <span className="text-center text-[14px] text-[#D1FAE5]/75">{t(BRAND.supportHours)}</span>
            </div>
          </div>
        </section>
      </main>

      <div className="relative z-10">
        <HomepageFooter />
      </div>
      <WhatsAppFab />
    </div>
  );
}
