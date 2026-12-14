import type { Metadata } from "next";
import {
  Activity, ArrowRight, Boxes, BriefcaseBusiness, Building2, Check, Cloud, Database, FileCheck, Flag, FlaskConical,
  GitBranch, Handshake, HeartPulse, Hospital, Languages, Layers, LayoutGrid, Lock, LogIn, Mail, MessageCircle, Network, Pill, PlayCircle,
  Plus, ReceiptIndianRupee, ScanBarcode, Server, ShieldCheck, SlidersHorizontal, Sparkles, Stethoscope, Store, UserCheck, Users,
  Warehouse, Workflow,
} from "lucide-react";
import { cookies } from "next/headers";
import { SiteFooter, SiteHeader, SiteMotion, WhatsAppFab, WA_DEMO } from "@/components/site/chrome";
import { SiteLangCarryOver } from "@/components/site/header";
import { Marquee } from "@/components/site/interactive";
import { BRAND } from "@/data/brand";
import { JsonLd } from "@/components/seo/json-ld";
import { WEBSITE_ID, ORG_ID, absoluteUrl, faqSchema } from "@/lib/seo";
import { getLang } from "@/server/lang";
import { tFor } from "@/lib/tr";
import { Aurora, HelpArt, SupplyChainArt, WhiteDecor } from "@/components/site/decor";
import { HeroVideo } from "@/components/site/hero-video";
import { ProductTours } from "@/components/site/product-tours";
import { SpatialHealthcare4D, Tilt3D } from "@/components/site/spatial-4d";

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

const eyebrow = "text-[14px] font-semibold text-[var(--s-brand)]";
const h2 = "site-display m-0 text-[clamp(34px,4.4vw,56px)] text-[var(--s-ink)]";
const lead = "m-0 text-[clamp(17px,1.4vw,19px)] leading-[1.6] text-[var(--s-ink-2)]";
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
    <Tilt3D maxDeg={4.5} className="h-full rounded-2xl">
      <article
        data-reveal-3d
        style={{ ["--d" as string]: index }}
        className={`site-lift h-full relative overflow-hidden rounded-2xl p-[clamp(24px,3.2vw,36px)] flex flex-col gap-5 ${
          dark ? "site-dark bg-[var(--s-dark)] text-white" : hms ? "bg-[#F2F9F8] border border-[#B7DCD7]" : "bg-white border border-[var(--s-line)]"
        }`}
      >
        {dark ? <div aria-hidden className="absolute inset-0"><Aurora dark /></div> : null}
        <div className="relative flex items-start justify-between gap-3">
          <span className={`size-14 rounded-xl flex items-center justify-center flex-none ${dark ? "bg-white/10 text-[#8FD3C6]" : hms ? "bg-[var(--s-brand)] text-white" : "bg-[var(--s-brand-tint)] text-[var(--s-brand)]"}`}>
            <f.Icon size={28} aria-hidden />
          </span>
          <span className={`rounded-full px-3 py-1 text-[12.5px] font-semibold leading-tight ${dark ? "bg-white/12 text-[#8FF0DD] border border-white/15" : hms ? "bg-white text-[var(--s-brand)] border border-[#B7DCD7]" : "bg-[var(--s-soft)] text-[var(--s-ink-2)] border border-[var(--s-line)]"}`}>
            {f.positioning}
          </span>
        </div>
        <div className="relative flex flex-col gap-1.5">
          <h3 className="m-0 text-[25px] font-semibold tracking-[-.01em]">{f.name}</h3>
          <span className={`text-[15px] ${dark ? "text-[#B5C7C3]" : "text-[var(--s-muted)]"}`}>{f.audience}</span>
        </div>
        <p className={`relative m-0 text-[16.5px] leading-[1.55] ${dark ? "text-[#E2ECEA]" : "text-[var(--s-ink)]"}`}>{f.line}</p>
        <ul className="relative m-0 p-0 list-none flex flex-col gap-2.5">
          {f.points.map((x) => (
            <li key={x} className={`flex gap-2.5 items-start text-[15px] ${dark ? "text-[#D3E2DF]" : "text-[var(--s-ink-2)]"}`}>
              <Check size={17} aria-hidden className={`${dark ? "text-[#4ADE80]" : "text-[var(--s-brand)]"} mt-[3px] flex-none`} />
              <span>{x}</span>
            </li>
          ))}
        </ul>
        <div className="relative mt-auto flex flex-col gap-2.5 pt-1">
          <a
            href={f.href}
            className={`self-start site-link-arrow inline-flex items-center gap-2 min-h-12 py-2.5 px-5 rounded-lg text-[15.5px] font-semibold transition-colors ${
              dark ? "bg-white text-[var(--s-ink)] hover:text-[var(--s-ink)]" : "bg-[var(--s-brand)] text-white hover:bg-[var(--s-brand-ink)] hover:text-white"
            }`}
          >
            {f.exploreLabel}
            <ArrowRight size={18} aria-hidden />
          </a>
          {f.hasHmsAuth ? (
            <div className="flex flex-wrap items-center gap-2">
              <a href="/signin?next=/hms" className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[#B7DCD7] bg-white text-[var(--s-ink)] text-[14px] font-semibold transition-colors hover:border-[var(--s-brand)] hover:text-[var(--s-brand)]">
                <LogIn size={15} aria-hidden className="text-[var(--s-brand)]" />
                {f.signInLabel}
              </a>
              <a href="/hospital-signup" className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg text-[14px] font-semibold text-[var(--s-brand)] hover:text-[var(--s-brand-ink)] hover:underline underline-offset-4">
                {f.createWorkspaceLabel}
              </a>
            </div>
          ) : null}
        </div>
      </article>
    </Tilt3D>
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
    <div className="site-root bg-white overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:bg-white focus:px-4 focus:py-2 focus:rounded-lg focus:shadow">{t("Skip to content")}</a>
      <SiteHeader />
      <SiteMotion />
      <div aria-hidden className="site-progress" />
      {carryOver ? <SiteLangCarryOver /> : null}
      <JsonLd data={[pageLd, faqLd]} />

      <main id="main">
        {/* Section A — Hero: Existing video background, visual composition and animations preserved. */}
        <section aria-labelledby="hero-title" className="site-dark relative overflow-hidden bg-[#061412] text-white min-[1000px]:min-h-[calc(100svh-65px)] min-[1000px]:flex min-[1000px]:items-center">
          <HeroVideo />
          <div className={`relative w-full ${wrap} pt-[clamp(48px,7vw,88px)] pb-[clamp(72px,9vw,120px)] flex flex-col items-center text-center gap-6`}>
            <span className="site-up inline-flex items-center gap-2 rounded-full bg-white/12 backdrop-blur border border-white/25 px-3.5 py-1.5 text-[14px] font-semibold text-[#8FF0DD]">
              <Flag size={15} aria-hidden />
              {t("Made in India · Medical Software & Healthcare Technology")}
            </span>
            <h1 id="hero-title" className="m-0 flex flex-col gap-4 items-center">
              <span className="site-up text-[15px] font-medium text-[#D3E2DF] [--d:1]">{t("Connected software for hospitals, healthcare professionals, pharmacies and patients")}</span>
              <span className="site-display site-up block text-[clamp(38px,5.8vw,74px)] leading-[1.04] max-w-[1000px] [--d:1] [text-shadow:0_2px_24px_rgba(0,0,0,.35)]">
                <span className="block">{t("Powering the Future of")}</span>
                <span className="block text-[#5EEAD4]">{t("Connected Healthcare.")}</span>
              </span>
            </h1>
            <p className="site-up m-0 text-[clamp(17px,1.5vw,20px)] leading-[1.6] text-[#E2ECEA] max-w-[780px] [--d:2] [text-shadow:0_1px_12px_rgba(0,0,0,.5)]">
              {t("Medoro develops intelligent healthcare software solutions that connect hospitals, healthcare professionals, pharmacies and patients through advanced technology, integrated systems and intelligent workflow automation.")}
            </p>
            <div className="site-up flex gap-3 flex-wrap justify-center pt-1 [--d:3]">
              <a href="#products" className="site-link-arrow inline-flex items-center gap-2 h-12 px-5 rounded-lg bg-[var(--s-brand)] text-white text-[16px] font-semibold transition-colors hover:bg-[var(--s-brand-ink)] hover:text-white">
                {t("Explore Our Solutions")}
                <ArrowRight size={18} aria-hidden />
              </a>
              <a href={WA_DEMO} className="inline-flex items-center gap-2 h-12 px-5 rounded-lg bg-white text-[var(--s-ink)] text-[16px] font-semibold transition-colors hover:text-[var(--s-ink)] hover:opacity-90">
                <MessageCircle size={18} aria-hidden />
                {t("Book a Demo")}
              </a>
              <a href="#videos" className="inline-flex items-center gap-2 h-12 px-5 rounded-lg border border-white/45 bg-white/10 backdrop-blur text-white text-[16px] font-semibold transition-colors hover:border-white hover:text-white">
                <PlayCircle size={18} aria-hidden />
                {t("Watch product videos")}
              </a>
            </div>
          </div>
        </section>

        {/* Core trust strip */}
        <section aria-label={t("Why businesses trust Medoro")} className="relative isolate border-b border-[var(--s-line)] bg-white">
          <WhiteDecor v={5} />
          <ul className={`${wrap} m-0 list-none py-7 grid gap-x-6 gap-y-4 grid-cols-2 min-[720px]:grid-cols-3 min-[1100px]:grid-cols-5`}>
            {TRUST.map(([Icon, l], i) => (
              <li key={l} data-reveal style={{ ["--d" as string]: i }} className="flex items-center gap-2.5 text-[15.5px] font-semibold text-[var(--s-ink)]">
                <span className="size-9 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center flex-none">
                  <Icon size={18} aria-hidden className="text-[var(--s-brand)]" />
                </span>
                {t(l)}
              </li>
            ))}
          </ul>
        </section>

        {/* Section B — About Medoro */}
        <section id="about" aria-labelledby="about-title" className="relative isolate">
          <WhiteDecor v={0} />
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] grid grid-cols-12 gap-x-6 gap-y-10 items-start`}>
            <div data-reveal className="col-span-12 min-[1000px]:col-span-5 flex flex-col gap-5">
              <span className={eyebrow}>{t("About Medoro")}</span>
              <h2 id="about-title" className={h2}>{t("Building the Future of Healthcare Technology.")}</h2>
              <SupplyChainArt className="w-full max-w-[460px] h-auto mt-3 drop-shadow-[0_18px_30px_rgba(11,94,91,.10)]" />
            </div>
            <div data-reveal className="col-span-12 min-[1000px]:col-span-6 min-[1000px]:col-start-7 flex flex-col gap-5">
              <p className={lead}>
                {t("Medoro is a healthcare technology company developing intelligent software solutions for hospitals, pharmacies, healthcare organisations and pharmaceutical businesses. Our platforms simplify operations, connect workflows and enable smarter healthcare delivery.")}
              </p>
              <p className={lead}>
                {t("Across hospital departments, WhatsApp patient communication, hospital pharmacy queues, retail counters and pharmaceutical distribution, every platform is built in India in English and हिंदी on infrastructure you control.")}
              </p>
              <a href="/about-medoro" className="site-link-arrow self-start inline-flex items-center gap-1.5 text-[16px] font-semibold text-[var(--s-brand)] underline underline-offset-4 decoration-[var(--s-brand)]/30 hover:decoration-[var(--s-brand)]">
                {t("More about Medoro")}
                <ArrowRight size={16} aria-hidden />
              </a>
            </div>
            <dl className="col-span-12 m-0 grid grid-cols-1 min-[720px]:grid-cols-3 border-y border-[var(--s-line)]">
              {FACTS.map(([n, d], i) => (
                <div key={d} data-reveal style={{ ["--d" as string]: i }} className={`flex flex-col gap-2 py-8 min-[720px]:px-6 ${i > 0 ? "min-[720px]:border-l max-[719px]:border-t border-[var(--s-line)]" : "min-[720px]:pl-0"}`}>
                  <dt className="site-display text-[clamp(44px,5vw,64px)] leading-none text-[var(--s-brand)]">{n}</dt>
                  <dd className="m-0 text-[16px] text-[var(--s-ink-2)]">{t(d)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Section C — Our Solutions (all 5 products) */}
        <section id="products" aria-labelledby="products-title" className="bg-[var(--s-soft)] border-y border-[var(--s-line)]">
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
            <div className="grid gap-5 min-[1000px]:grid-cols-3">
              {FEATURED_SOLUTIONS.map((f, i) => (
                <SolutionCard key={f.id} f={translateCard(f)} index={i} />
              ))}
            </div>
            <div className="grid gap-5 min-[860px]:grid-cols-2">
              {CORE_PHARMA_SOLUTIONS.map((f, i) => (
                <SolutionCard key={f.id} f={translateCard(f)} index={i + 3} />
              ))}
            </div>
          </div>
        </section>

        {/* Section D — Connected Healthcare Ecosystem */}
        <section id="ecosystem" aria-labelledby="ecosystem-title" className="relative isolate border-b border-[var(--s-line)]">
          <WhiteDecor v={6} />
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
            <div data-reveal-3d className="w-full">
              <SpatialHealthcare4D />
            </div>
            <ol className="m-0 p-0 list-none grid gap-4 min-[640px]:grid-cols-2 min-[1000px]:grid-cols-3 min-[1200px]:grid-cols-6">
              {ECOSYSTEM_STEPS.map(([Icon, stage, summary, href], i) => (
                <li key={stage} data-reveal-3d style={{ ["--d" as string]: i % 3 }}>
                  <Tilt3D maxDeg={4.5} className="h-full rounded-xl">
                    <a href={href} className="site-lift group h-full flex flex-col gap-2.5 rounded-xl border border-[var(--s-line)] bg-white p-4 text-[var(--s-ink)] hover:border-[var(--s-brand)] hover:text-[var(--s-ink)]">
                      <div className="flex items-center justify-between">
                        <span className="size-9 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center"><Icon size={18} aria-hidden className="text-[var(--s-brand)]" /></span>
                        <span className="site-num text-[12.5px] font-semibold text-[var(--s-brand)]">{String(i + 1).padStart(2, "0")}</span>
                      </div>
                      <span className="text-[16.5px] font-semibold">{t(stage)}</span>
                      <span className="text-[13.5px] leading-[1.45] text-[var(--s-ink-2)]">{t(summary)}</span>
                    </a>
                  </Tilt3D>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <ProductTours t={t} />

        {/* Section E — Industries We Serve */}
        <section id="serve" aria-labelledby="serve-title" className="relative isolate border-t border-[var(--s-line)]">
          <WhiteDecor v={2} />
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-10`}>
            <div data-reveal className="flex flex-col gap-5 max-w-[780px]">
              <span className={eyebrow}>{t("Industries We Serve")}</span>
              <h2 id="serve-title" className={h2}>{t("Built for healthcare providers and pharmacy businesses.")}</h2>
            </div>
            <ul className="m-0 p-0 list-none grid gap-4 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-4">
              {SERVE.map(([Icon, who, product, href], i) => (
                <li key={who} data-reveal-3d style={{ ["--d" as string]: i % 4 }}>
                  <Tilt3D maxDeg={4} className="h-full rounded-xl">
                    <a href={href} className="site-lift group h-full flex items-center gap-3.5 rounded-xl border border-[var(--s-line)] bg-white p-5 text-[var(--s-ink)] hover:border-[var(--s-brand)] hover:text-[var(--s-ink)]">
                      <span className="size-11 rounded-xl bg-[var(--s-brand-tint)] flex items-center justify-center flex-none">
                        <Icon size={21} aria-hidden className="text-[var(--s-brand)]" />
                      </span>
                      <span className="flex flex-col gap-0.5 min-w-0">
                        <span className="text-[16px] font-semibold leading-snug">{t(who)}</span>
                        <span className="text-[13.5px] text-[var(--s-muted)]">{t(product)}</span>
                      </span>
                      <ArrowRight size={17} aria-hidden className="ml-auto flex-none text-[var(--s-brand)] transition-transform group-hover:translate-x-1" />
                    </a>
                  </Tilt3D>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section F — Challenges We Solve */}
        <section id="challenges" aria-labelledby="challenges-title" className="bg-[var(--s-soft)] border-y border-[var(--s-line)]">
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
            <ul className="m-0 p-0 list-none grid gap-4 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-4">
              {CHALLENGES.map(([Icon, title, desc], i) => (
                <li key={title} data-reveal-3d style={{ ["--d" as string]: i % 4 }}>
                  <Tilt3D maxDeg={4} className="h-full rounded-xl">
                    <div className="site-lift h-full rounded-xl border border-[var(--s-line)] bg-white p-5 flex flex-col gap-3">
                      <span className="size-10 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center">
                        <Icon size={20} aria-hidden className="site-breathe text-[var(--s-brand)]" />
                      </span>
                      <h3 className="m-0 text-[18px] font-semibold tracking-[-.01em] text-[var(--s-ink)]">{t(title)}</h3>
                      <p className="m-0 text-[14.5px] leading-[1.55] text-[var(--s-ink-2)]">{t(desc)}</p>
                    </div>
                  </Tilt3D>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section G — Why Medoro */}
        <section id="why" aria-labelledby="why-title" className="relative isolate">
          <WhiteDecor v={1} />
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-12`}>
            <div data-reveal className="flex flex-col gap-5 max-w-[780px]">
              <span className={eyebrow}>{t("Why Medoro")}</span>
              <h2 id="why-title" className={h2}>{t("Technology Designed Around Healthcare.")}</h2>
            </div>
            <ol className="m-0 p-0 list-none grid gap-x-8 gap-y-10 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-4">
              {WHY.map(([Icon, title, d], i) => (
                <li key={title} data-reveal style={{ ["--d" as string]: i % 4 }} className="flex flex-col gap-3 border-t-2 border-[var(--s-brand)] pt-6">
                  <span className="flex items-center justify-between">
                    <span className="size-10 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center">
                      <Icon size={20} aria-hidden className="site-breathe text-[var(--s-brand)]" />
                    </span>
                    <span className="site-num text-[14px] text-[var(--s-brand)]">{String(i + 1).padStart(2, "0")}</span>
                  </span>
                  <h3 className="m-0 text-[20px] font-semibold tracking-[-.01em] text-[var(--s-ink)]">{t(title)}</h3>
                  <p className="m-0 text-[15.5px] leading-[1.6] text-[var(--s-ink-2)]">{t(d)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Section H — Technology and Deployment */}
        <section id="technology" aria-labelledby="tech-title" className="site-dark bg-[var(--s-dark)] text-white relative overflow-hidden">
          <Aurora dark />
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-12`}>
            <div className="grid grid-cols-12 gap-x-6 gap-y-6 items-end">
              <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-5">
                <span className="text-[14px] font-semibold text-[#8FD3C6]">{t("Technology & Deployment")}</span>
                <h2 id="tech-title" className="site-display m-0 text-[clamp(34px,4.4vw,56px)]">{t("Flexible deployment engineered for Indian healthcare.")}</h2>
              </div>
              <p data-reveal className="col-span-12 min-[1000px]:col-span-5 m-0 text-[18px] leading-[1.6] text-[#C3D3D0]">
                {t("Run Medoro on cloud, hospital-owned infrastructure or on-premise servers with configurable APIs and built-in Indian regulatory rules.")}
              </p>
            </div>
            <ul className="m-0 p-0 list-none grid gap-5 min-[640px]:grid-cols-2 min-[1000px]:grid-cols-3">
              {TECH_DEPLOY.map(([Icon, title, d], i) => (
                <li key={title} data-reveal-3d style={{ ["--d" as string]: i % 3 }}>
                  <Tilt3D maxDeg={4.5} className="site-dark h-full rounded-xl">
                    <div className="site-lift h-full rounded-xl border border-white/12 bg-white/[.03] p-6 flex flex-col gap-3 hover:border-[#14B8A6]/60">
                      <span className="size-11 rounded-lg bg-white/10 flex items-center justify-center">
                        <Icon size={22} aria-hidden className="site-breathe text-[#8FD3C6]" />
                      </span>
                      <h3 className="m-0 text-[19px] font-semibold">{t(title)}</h3>
                      <p className="m-0 text-[15.5px] text-[#B5C7C3]">{t(d)}</p>
                    </div>
                  </Tilt3D>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-6 max-[720px]:flex-col max-[720px]:items-stretch max-[720px]:gap-3">
              <span className="text-[14px] text-[#9FB5B1] whitespace-nowrap">{t("Works with")}</span>
              <div className="flex-1 min-w-0"><Marquee items={WORKS_WITH.map((w) => t(w))} /></div>
            </div>
          </div>
        </section>

        {/* Security and data ownership */}
        <section aria-labelledby="trust-title" className="bg-[var(--s-soft)] border-y border-[var(--s-line)]">
          <div className={`${wrap} py-[clamp(72px,10vw,128px)] grid grid-cols-12 gap-x-6 gap-y-10 items-center`}>
            <div data-reveal className="col-span-12 min-[1000px]:col-span-6 flex flex-col gap-5">
              <span className={eyebrow}>{t("Security and data ownership")}</span>
              <h2 id="trust-title" className={h2}>{t("Your business data is yours. Full stop.")}</h2>
              <p className={lead}>{t("Medoro runs on infrastructure you control: a PC in your shop, your own hospital server or your cloud account. Medoro’s servers see your account and plan, never your invoices, stock or patients.")}</p>
              <a href="/pharmacy#security" className="site-link-arrow self-start inline-flex items-center gap-1.5 text-[16px] font-semibold text-[var(--s-brand)] underline underline-offset-4 decoration-[var(--s-brand)]/30 hover:decoration-[var(--s-brand)]">
                {t("How Medoro keeps your data safe")}
                <ArrowRight size={16} aria-hidden />
              </a>
            </div>
            <ul className="col-span-12 min-[1000px]:col-span-5 min-[1000px]:col-start-8 m-0 p-0 list-none grid gap-3 min-[560px]:grid-cols-2">
              {([[ShieldCheck, "Two-step sign-in"], [Lock, "Encrypted backups"], [FileCheck, "Audit trail"], [UserCheck, "DPDP consent records"], [Sparkles, "AI that never gives medical advice"], [MessageCircle, "Real people on WhatsApp"]] as [typeof Check, string][]).map(([Icon, l], i) => (
                <li key={l} data-reveal style={{ ["--d" as string]: i % 2 }} className="site-lift flex items-center gap-3 rounded-xl border border-[var(--s-line)] bg-white px-4 py-4 text-[15.5px] font-medium text-[var(--s-ink)]">
                  <Icon size={20} aria-hidden className="text-[var(--s-brand)] flex-none" />
                  {t(l)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Company */}
        <section id="company" aria-labelledby="company-title" className="relative isolate">
          <WhiteDecor v={3} />
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-10`}>
            <div data-reveal className="flex flex-col gap-5 max-w-[760px]">
              <span className={eyebrow}>{t("Company")}</span>
              <h2 id="company-title" className={h2}>{t("Get to know Medoro.")}</h2>
            </div>
            <ul className="m-0 p-0 list-none grid gap-5 min-[900px]:grid-cols-4">
              {COMPANY.map(([Icon, title, d, href], i) => (
                <li key={href} data-reveal style={{ ["--d" as string]: i }}>
                  <a href={href} className="site-lift group h-full flex flex-col gap-3 rounded-2xl border border-[var(--s-line)] bg-white p-7 text-[var(--s-ink)] hover:border-[var(--s-brand)] hover:text-[var(--s-ink)]">
                    <Icon size={26} aria-hidden className="text-[var(--s-brand)]" />
                    <span className="text-[20px] font-semibold">{t(title)}</span>
                    <span className="text-[15.5px] text-[var(--s-ink-2)]">{t(d)}</span>
                    <span className="mt-auto pt-2 inline-flex items-center gap-1.5 text-[15px] font-semibold text-[var(--s-brand)]">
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
        <section id="faq" aria-labelledby="faq-title" className="relative isolate border-t border-[var(--s-line)]">
          <WhiteDecor v={4} />
          <div className={`${wrap} py-[clamp(72px,10vw,128px)] grid grid-cols-12 gap-x-6 gap-y-10`}>
            <div className="col-span-12 min-[1000px]:col-span-4 flex flex-col gap-5 min-[1000px]:sticky min-[1000px]:top-28 self-start">
              <span className={eyebrow}>{t("FAQ")}</span>
              <h2 id="faq-title" className={h2}>{t("About Medoro")}</h2>
              <p className="m-0 text-[16.5px] text-[var(--s-ink-2)]">{t("Questions about a product? Each product page has its own FAQ, or message us on WhatsApp.")}</p>
              <HelpArt className="w-full max-w-[340px] h-auto mt-2 max-[999px]:hidden" />
            </div>
            <div className="site-faq col-span-12 min-[1000px]:col-span-7 min-[1000px]:col-start-6 flex flex-col">
              {FAQ.map(([q, a]) => (
                <details key={q} name="faq" className="border-t border-[var(--s-line)] last:border-b">
                  <summary className="flex justify-between items-center gap-6 py-5 text-[18px] font-semibold text-[var(--s-ink)] rounded-md">
                    {t(q)}
                    <Plus size={20} aria-hidden className="site-plus flex-none text-[var(--s-brand)]" />
                  </summary>
                  <p className="m-0 pb-6 pr-10 text-[16.5px] text-[var(--s-ink-2)]">{t(a)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Section I — Final CTA */}
        <section id="contact" aria-labelledby="contact-title" className={`relative isolate ${wrap} pb-[clamp(72px,10vw,128px)]`}>
          <WhiteDecor v={6} />
          <div data-reveal className="site-dark relative overflow-hidden rounded-2xl bg-[var(--s-dark)] text-white p-[clamp(28px,5vw,64px)] grid grid-cols-12 gap-x-6 gap-y-8 items-center">
            <Aurora dark />
            <div className="relative col-span-12 min-[1000px]:col-span-7 flex flex-col gap-4">
              <h2 id="contact-title" className="site-display m-0 text-[clamp(30px,3.8vw,48px)]">{t("Let’s Build a More Connected Healthcare Future.")}</h2>
              <p className="m-0 text-[18px] text-[#C3D3D0] max-w-[580px]">
                {t("Discover how Medoro can transform your healthcare operations through intelligent medical software and connected technology.")}
              </p>
            </div>
            <div className="relative col-span-12 min-[1000px]:col-span-5 flex flex-col gap-3">
              <a href={WA_DEMO} className="site-link-arrow inline-flex items-center justify-center gap-2 h-12 px-5 rounded-lg bg-white text-[var(--s-ink)] text-[16px] font-semibold hover:text-[var(--s-ink)]">
                <MessageCircle size={18} aria-hidden />
                {t("Book a Demo")}
              </a>
              <div className="grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
                <a href={`mailto:${BRAND.email}`} className="inline-flex items-center justify-center gap-2 h-12 px-4 rounded-lg border border-white/40 text-white text-[15.5px] font-semibold hover:border-white hover:text-white">
                  <Mail size={17} aria-hidden />
                  {t("Contact Us")}
                </a>
                <a href="#products" className="inline-flex items-center justify-center gap-2 h-12 px-4 rounded-lg border border-white/25 bg-white/10 text-white text-[15.5px] font-semibold hover:bg-white/20 hover:text-white">
                  {t("Explore Solutions")}
                  <ArrowRight size={17} aria-hidden />
                </a>
              </div>
              <span className="text-center text-[14px] text-[#9FB5B1]">{t(BRAND.supportHours)}</span>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
      <WhatsAppFab />
    </div>
  );
}
