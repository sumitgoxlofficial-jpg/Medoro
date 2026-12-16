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

const eyebrow = "text-[12.5px] font-semibold uppercase tracking-[0.18em] text-[#16836B]";
const h2 = "site-display m-0 text-[clamp(34px,4.4vw,54px)] text-[#171A1D]";
const lead = "m-0 text-[clamp(17px,1.4vw,19px)] leading-[1.6] text-[#64748B]";
const wrap = "max-w-[1240px] mx-auto px-6 max-[640px]:px-4";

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
      className={`site-lift home-spot-card h-full relative overflow-hidden rounded-2xl p-[clamp(24px,3.2vw,34px)] flex flex-col gap-5 transition-colors ${
        dark
          ? "bg-[#172A3A] border border-[#172A3A] text-white shadow-[0_24px_60px_-34px_rgba(23,42,58,0.42)]"
          : hms
            ? "bg-[#F8F7F4] border border-[#C7CDD1] text-[#171A1D]"
            : "bg-[#FFFFFF] border border-[#E2E4E1] text-[#171A1D] hover:border-[#C7CDD1]"
      }`}
    >
      <div className="relative flex items-start justify-between gap-3">
        <span
          className={`size-12 rounded-xl flex items-center justify-center flex-none border ${
            hms
              ? "bg-[#16836B] text-white border-[#16836B]"
              : dark
                ? "bg-white/10 text-[#C9DDD7] border-white/15"
                : "bg-[#F0F0EC] text-[#172A3A] border-[#E2E4E1]"
          }`}
        >
          <f.Icon size={24} aria-hidden />
        </span>
        <span
          className={`rounded-full px-3 py-1 text-[12px] font-semibold leading-tight border ${
            dark
              ? "bg-white/10 text-[#F0F0EC] border-white/15"
              : "bg-[#FFFFFF] text-[#64748B] border-[#E2E4E1]"
          }`}
        >
          {f.positioning}
        </span>
      </div>
      <div className="relative flex flex-col gap-1">
        <h3 className={`m-0 text-[24px] font-semibold tracking-[-.01em] ${dark ? "text-white" : "text-[#171A1D]"}`}>
          {f.name}
        </h3>
        <span className={`text-[14px] ${dark ? "text-white/70" : "text-[#64748B]"}`}>{f.audience}</span>
      </div>
      <p className={`relative m-0 text-[15.5px] leading-[1.55] ${dark ? "text-white/90" : "text-[#3F4752]"}`}>
        {f.line}
      </p>
      <ul className="relative m-0 p-0 list-none flex flex-col gap-2">
        {f.points.map((x) => (
          <li key={x} className={`flex gap-2.5 items-start text-[14.5px] ${dark ? "text-white/85" : "text-[#3F4752]"}`}>
            <Check size={16} aria-hidden className={`${dark ? "text-[#C9DDD7]" : "text-[#16836B]"} mt-[3px] flex-none`} />
            <span>{x}</span>
          </li>
        ))}
      </ul>
      <div className="relative mt-auto flex flex-col gap-2.5 pt-2">
        <a
          href={f.href}
          className={`self-start site-link-arrow inline-flex items-center gap-2 min-h-11 py-2.5 px-5 rounded-xl text-[14.5px] font-semibold transition-colors ${
            dark
              ? "bg-[#FFFFFF] text-[#171A1D] hover:bg-[#F0F0EC] hover:text-[#171A1D]"
              : hms
                ? "bg-[#16836B] text-white hover:bg-[#116653] hover:text-white"
                : "bg-[#172A3A] text-white hover:bg-[#171A1D] hover:text-white"
          }`}
        >
          {f.exploreLabel}
          <ArrowRight size={16} aria-hidden />
        </a>
        {f.hasHmsAuth ? (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/signin?next=/hms"
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[#C7CDD1] bg-white text-[#171A1D] text-[13.5px] font-semibold transition-colors hover:border-[#16836B] hover:text-[#16836B]"
            >
              <LogIn size={15} aria-hidden className="text-[#16836B]" />
              {f.signInLabel}
            </a>
            <a
              href="/hospital-signup"
              className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg text-[13.5px] font-semibold text-[#16836B] hover:text-[#116653] hover:underline underline-offset-4"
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
    <div className="site-root home-architectural relative bg-[#FFFFFF] text-[#171A1D] overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:bg-white focus:text-[#171A1D] focus:px-4 focus:py-2 focus:rounded-lg focus:border focus:border-[#C7CDD1]">{t("Skip to content")}</a>
      <SiteHeader />
      <SiteMotion />
      <HomepageMotionEngine />
      <div aria-hidden className="site-progress" />
      {carryOver ? <SiteLangCarryOver /> : null}
      <JsonLd data={[pageLd, faqLd]} />

      <main id="main" className="relative z-10">
        {/* Section A — Architectural Hospital Documentary Hero */}
        <CinematicHeroStage />

        {/* Core trust strip */}
        <section aria-label={t("Why businesses trust Medoro")} className="relative isolate border-b border-[#E2E4E1] bg-[#FFFFFF]">
          <ul data-gsap-stagger className={`${wrap} m-0 list-none py-6 grid gap-x-6 gap-y-4 grid-cols-2 min-[720px]:grid-cols-3 min-[1100px]:grid-cols-5`}>
            {TRUST.map(([Icon, l]) => (
              <li key={l} data-gsap-item className="group flex items-center gap-2.5 text-[14.5px] font-semibold text-[#171A1D]">
                <span className="size-9 rounded-lg bg-[#F0F0EC] border border-[#E2E4E1] flex items-center justify-center flex-none transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:border-[#16836B]/50">
                  <Icon size={17} aria-hidden className="text-[#16836B]" />
                </span>
                {t(l)}
              </li>
            ))}
          </ul>
        </section>

        {/* Realistic Hospital Walkthrough (Pinned GSAP ScrollTrigger + Genuine Photography) */}
        <ScrollStoryScene />

        {/* Section B — About Medoro */}
        <section id="about" aria-labelledby="about-title" className="relative isolate bg-[#F8F7F4] border-b border-[#E2E4E1]">
          <div className={`relative ${wrap} py-[clamp(64px,9vw,112px)] grid grid-cols-12 gap-x-8 gap-y-10 items-start`}>
            <div data-gsap-reveal className="col-span-12 min-[1000px]:col-span-5 flex flex-col gap-5">
              <span className={eyebrow}>{t("About Medoro")}</span>
              <h2 id="about-title" className={h2}>{t("Building the Future of Healthcare Technology.")}</h2>
              <div data-gsap-clip className="mt-2 overflow-hidden rounded-2xl border border-[#C7CDD1] bg-white shadow-xs aspect-[16/10]">
                {/* eslint-disable-next-line @next/next/no-img-element -- local photoreal clinical team photography */}
                <img
                  src="/home-media/nursing-corridor.webp"
                  alt={t("Doctors and clinical staff coordinating patient care across a hospital nursing station")}
                  data-optical-dolly
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div data-gsap-reveal className="col-span-12 min-[1000px]:col-span-6 min-[1000px]:col-start-7 flex flex-col gap-5">
              <p className={lead}>
                {t("Medoro is a healthcare technology company developing intelligent software solutions for hospitals, pharmacies, healthcare organisations and pharmaceutical businesses. Our platforms simplify operations, connect workflows and enable smarter healthcare delivery.")}
              </p>
              <p className={lead}>
                {t("Across hospital departments, WhatsApp patient communication, hospital pharmacy queues, retail counters and pharmaceutical distribution, every platform is built in India in English and हिंदी on infrastructure you control.")}
              </p>
              <a href="/about-medoro" className="site-link-arrow self-start inline-flex items-center gap-1.5 text-[16px] font-semibold text-[#16836B] underline underline-offset-4 decoration-[#16836B]/35 hover:text-[#116653] hover:decoration-[#116653]">
                {t("More about Medoro")}
                <ArrowRight size={16} aria-hidden />
              </a>
            </div>
            <dl data-gsap-stagger className="col-span-12 m-0 grid grid-cols-1 min-[720px]:grid-cols-3 border border-[#E2E4E1] bg-white rounded-2xl px-2">
              {FACTS.map(([n, d], i) => (
                <div key={d} data-gsap-item className={`flex flex-col gap-2 py-8 min-[720px]:px-6 ${i > 0 ? "min-[720px]:border-l max-[719px]:border-t border-[#E2E4E1]" : "min-[720px]:pl-6"}`}>
                  <dt className="site-display text-[clamp(40px,4.6vw,58px)] leading-none text-[#172A3A]">{n}</dt>
                  <dd className="m-0 text-[15.5px] text-[#64748B]">{t(d)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Section C — Our Solutions (all 5 products) */}
        <section id="products" aria-labelledby="products-title" className="bg-[#FFFFFF]">
          <div className={`${wrap} py-[clamp(64px,9vw,112px)] flex flex-col gap-10`}>
            <div className="grid grid-cols-12 gap-x-6 gap-y-5 items-end">
              <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-4">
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

        {/* Embedded Interactive Product Studio & Hardware Presentation */}
        <CinematicProductStudio />

        {/* Section D — Connected Healthcare Ecosystem & Real Hospital Departments */}
        <section id="ecosystem" aria-labelledby="ecosystem-title" className="relative isolate bg-[#FFFFFF] border-b border-[#E2E4E1]">
          <div className={`relative ${wrap} py-[clamp(64px,9vw,112px)] flex flex-col gap-10`}>
            <div className="grid grid-cols-12 gap-x-6 gap-y-5 items-end">
              <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-4">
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
                  <a href={href} className="site-lift group h-full flex flex-col gap-2.5 rounded-xl border border-[#E2E4E1] bg-[#F8F7F4] p-4 text-[#171A1D] hover:border-[#16836B] hover:text-[#171A1D]">
                    <div className="flex items-center justify-between">
                      <span className="size-9 rounded-lg bg-white border border-[#E2E4E1] flex items-center justify-center"><Icon size={18} aria-hidden className="text-[#16836B]" /></span>
                      <span className="site-num text-[12.5px] font-semibold text-[#64748B]">{String(i + 1).padStart(2, "0")}</span>
                    </div>
                    <span className="text-[16px] font-semibold text-[#171A1D]">{t(stage)}</span>
                    <span className="text-[13.5px] leading-[1.45] text-[#64748B]">{t(summary)}</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <ProductTours t={t} />

        {/* Section E — Industries We Serve */}
        <section id="serve" aria-labelledby="serve-title" className="relative isolate bg-[#FFFFFF] border-t border-[#E2E4E1]">
          <div className={`relative ${wrap} py-[clamp(64px,9vw,112px)] flex flex-col gap-10`}>
            <div data-reveal className="flex flex-col gap-4 max-w-[780px]">
              <span className={eyebrow}>{t("Industries We Serve")}</span>
              <h2 id="serve-title" className={h2}>{t("Built for healthcare providers and pharmacy businesses.")}</h2>
            </div>
            <ul data-gsap-stagger className="m-0 p-0 list-none grid gap-4 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-4">
              {SERVE.map(([Icon, who, product, href]) => (
                <li key={who} data-gsap-item>
                  <a href={href} className="site-lift group h-full flex items-center gap-3.5 rounded-xl border border-[#E2E4E1] bg-[#F8F7F4] p-5 text-[#171A1D] hover:border-[#16836B] hover:text-[#171A1D]">
                    <span className="size-11 rounded-xl bg-white border border-[#E2E4E1] flex items-center justify-center flex-none">
                      <Icon size={20} aria-hidden className="text-[#16836B]" />
                    </span>
                    <span className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-[15.5px] font-semibold leading-snug text-[#171A1D]">{t(who)}</span>
                      <span className="text-[13px] text-[#64748B]">{t(product)}</span>
                    </span>
                    <ArrowRight size={16} aria-hidden className="ml-auto flex-none text-[#16836B] transition-transform group-hover:translate-x-1" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section F — Challenges We Solve */}
        <section id="challenges" aria-labelledby="challenges-title" className="bg-[#F8F7F4] border-y border-[#E2E4E1]">
          <div className={`${wrap} py-[clamp(64px,9vw,112px)] flex flex-col gap-10`}>
            <div className="grid grid-cols-12 gap-x-6 gap-y-5 items-end">
              <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-4">
                <span className={eyebrow}>{t("Challenges We Solve")}</span>
                <h2 id="challenges-title" className={h2}>{t("Removing operational friction across care and supply.")}</h2>
              </div>
              <p data-reveal className={`${lead} col-span-12 min-[1000px]:col-span-5`}>
                {t("Practical software built around the real bottlenecks hospitals, clinics, laboratories and pharmacies manage every day.")}
              </p>
            </div>
            <ul data-gsap-stagger className="m-0 p-0 list-none grid gap-4 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-4">
              {CHALLENGES.map(([Icon, title, desc]) => (
                <li key={title} data-gsap-item className="site-lift rounded-xl border border-[#E2E4E1] bg-white p-5 flex flex-col gap-3">
                  <span className="size-10 rounded-lg bg-[#F0F0EC] border border-[#E2E4E1] flex items-center justify-center">
                    <Icon size={19} aria-hidden className="text-[#172A3A]" />
                  </span>
                  <h3 className="m-0 text-[17.5px] font-semibold tracking-[-.01em] text-[#171A1D]">{t(title)}</h3>
                  <p className="m-0 text-[14.5px] leading-[1.55] text-[#64748B]">{t(desc)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section G — Why Medoro */}
        <section id="why" aria-labelledby="why-title" className="relative isolate bg-[#FFFFFF]">
          <div className={`relative ${wrap} py-[clamp(64px,9vw,112px)] flex flex-col gap-12`}>
            <div data-reveal className="flex flex-col gap-4 max-w-[780px]">
              <span className={eyebrow}>{t("Why Medoro")}</span>
              <h2 id="why-title" className={h2}>{t("Technology Designed Around Healthcare.")}</h2>
            </div>
            <ol data-gsap-stagger className="m-0 p-0 list-none grid gap-x-8 gap-y-10 min-[640px]:grid-cols-2 min-[1100px]:grid-cols-4">
              {WHY.map(([Icon, title, d], i) => (
                <li key={title} data-gsap-item className="flex flex-col gap-3 border-t-2 border-[#172A3A] pt-6">
                  <span className="flex items-center justify-between">
                    <span className="size-10 rounded-lg bg-[#F0F0EC] border border-[#E2E4E1] flex items-center justify-center">
                      <Icon size={19} aria-hidden className="text-[#16836B]" />
                    </span>
                    <span className="site-num text-[13.5px] font-semibold text-[#64748B]">{String(i + 1).padStart(2, "0")}</span>
                  </span>
                  <h3 className="m-0 text-[19.5px] font-semibold tracking-[-.01em] text-[#171A1D]">{t(title)}</h3>
                  <p className="m-0 text-[15px] leading-[1.6] text-[#64748B]">{t(d)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Section H — Technology and Deployment (Architectural Slate-Navy Contrast Section) */}
        <section id="technology" aria-labelledby="tech-title" className="bg-[#172A3A] text-white relative overflow-hidden">
          <div className={`relative ${wrap} py-[clamp(64px,9vw,112px)] flex flex-col gap-12`}>
            <div className="grid grid-cols-12 gap-x-6 gap-y-6 items-end">
              <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-4">
                <span className="text-[12.5px] font-semibold uppercase tracking-[0.18em] text-[#C9DDD7]">{t("Technology & Deployment")}</span>
                <h2 id="tech-title" className="site-display m-0 text-[clamp(34px,4.4vw,54px)] text-white">{t("Flexible deployment engineered for Indian healthcare.")}</h2>
              </div>
              <p data-reveal className="col-span-12 min-[1000px]:col-span-5 m-0 text-[17.5px] leading-[1.6] text-white/80">
                {t("Run Medoro on cloud, hospital-owned infrastructure or on-premise servers with configurable APIs and built-in Indian regulatory rules.")}
              </p>
            </div>
            <ul data-gsap-stagger className="m-0 p-0 list-none grid gap-5 min-[640px]:grid-cols-2 min-[1000px]:grid-cols-3">
              {TECH_DEPLOY.map(([Icon, title, d]) => (
                <li key={title} data-gsap-item className="site-lift rounded-xl border border-white/15 bg-white/[0.05] p-6 flex flex-col gap-3 hover:border-[#C9DDD7]/50">
                  <span className="size-11 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center">
                    <Icon size={21} aria-hidden className="text-[#C9DDD7]" />
                  </span>
                  <h3 className="m-0 text-[18.5px] font-semibold text-white">{t(title)}</h3>
                  <p className="m-0 text-[15px] text-white/75">{t(d)}</p>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-6 max-[720px]:flex-col max-[720px]:items-stretch max-[720px]:gap-3">
              <span className="text-[14px] text-[#C9DDD7] whitespace-nowrap">{t("Works with")}</span>
              <div className="flex-1 min-w-0"><Marquee items={WORKS_WITH.map((w) => t(w))} /></div>
            </div>
          </div>
        </section>

        {/* Security and data ownership */}
        <section aria-labelledby="trust-title" className="bg-[#F0F0EC] border-b border-[#E2E4E1]">
          <div className={`${wrap} py-[clamp(64px,9vw,112px)] grid grid-cols-12 gap-x-6 gap-y-10 items-center`}>
            <div data-reveal className="col-span-12 min-[1000px]:col-span-6 flex flex-col gap-5">
              <span className={eyebrow}>{t("Security and data ownership")}</span>
              <h2 id="trust-title" className={h2}>{t("Your business data is yours. Full stop.")}</h2>
              <p className={lead}>{t("Medoro runs on infrastructure you control: a PC in your shop, your own hospital server or your cloud account. Medoro’s servers see your account and plan, never your invoices, stock or patients.")}</p>
              <a href="/pharmacy#security" className="site-link-arrow self-start inline-flex items-center gap-1.5 text-[16px] font-semibold text-[#16836B] underline underline-offset-4 decoration-[#16836B]/35 hover:text-[#116653] hover:decoration-[#116653]">
                {t("How Medoro keeps your data safe")}
                <ArrowRight size={16} aria-hidden />
              </a>
            </div>
            <ul data-gsap-stagger className="col-span-12 min-[1000px]:col-span-5 min-[1000px]:col-start-8 m-0 p-0 list-none grid gap-3 min-[560px]:grid-cols-2">
              {([[ShieldCheck, "Two-step sign-in"], [Lock, "Encrypted backups"], [FileCheck, "Audit trail"], [UserCheck, "DPDP consent records"], [Sparkles, "AI that never gives medical advice"], [MessageCircle, "Real people on WhatsApp"]] as [typeof Check, string][]).map(([Icon, l]) => (
                <li key={l} data-gsap-item className="site-lift flex items-center gap-3 rounded-xl border border-[#C7CDD1] bg-white px-4 py-4 text-[14.5px] font-medium text-[#171A1D]">
                  <Icon size={19} aria-hidden className="text-[#16836B] flex-none" />
                  {t(l)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Company */}
        <section id="company" aria-labelledby="company-title" className="relative isolate bg-[#FFFFFF]">
          <div className={`relative ${wrap} py-[clamp(64px,9vw,112px)] flex flex-col gap-10`}>
            <div data-reveal className="flex flex-col gap-4 max-w-[760px]">
              <span className={eyebrow}>{t("Company")}</span>
              <h2 id="company-title" className={h2}>{t("Get to know Medoro.")}</h2>
            </div>
            <ul data-gsap-stagger className="m-0 p-0 list-none grid gap-5 min-[900px]:grid-cols-4">
              {COMPANY.map(([Icon, title, d, href], i) => (
                <li key={href} data-gsap-item style={{ ["--d" as string]: i }}>
                  <a href={href} className="site-lift group h-full flex flex-col gap-3 rounded-2xl border border-[#E2E4E1] bg-[#F8F7F4] p-7 text-[#171A1D] hover:border-[#16836B] hover:text-[#171A1D]">
                    <Icon size={24} aria-hidden className="text-[#16836B]" />
                    <span className="text-[19.5px] font-semibold text-[#171A1D]">{t(title)}</span>
                    <span className="text-[15px] text-[#64748B]">{t(d)}</span>
                    <span className="mt-auto pt-2 inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-[#16836B]">
                      {t("Learn more")}
                      <ArrowRight size={15} aria-hidden className="transition-transform group-hover:translate-x-1" />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" aria-labelledby="faq-title" className="relative isolate border-t border-[#E2E4E1] bg-[#F8F7F4]">
          <div className={`${wrap} py-[clamp(64px,9vw,112px)] grid grid-cols-12 gap-x-6 gap-y-10`}>
            <div className="col-span-12 min-[1000px]:col-span-4 flex flex-col gap-5 min-[1000px]:sticky min-[1000px]:top-28 self-start">
              <span className={eyebrow}>{t("FAQ")}</span>
              <h2 id="faq-title" className={h2}>{t("About Medoro")}</h2>
              <p className="m-0 text-[16px] text-[#64748B]">{t("Questions about a product? Each product page has its own FAQ, or message us on WhatsApp.")}</p>
              <div data-gsap-clip className="overflow-hidden rounded-2xl border border-[#C7CDD1] bg-white max-w-[340px] max-[999px]:hidden aspect-[16/10]">
                {/* eslint-disable-next-line @next/next/no-img-element -- local photoreal ICU room photography */}
                <img
                  src="/home-media/icu-ward.webp"
                  alt={t("Modern hospital intensive care suite")}
                  data-optical-dolly
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="site-faq col-span-12 min-[1000px]:col-span-7 min-[1000px]:col-start-6 flex flex-col">
              {FAQ.map(([q, a]) => (
                <details key={q} name="faq" className="border-t border-[#C7CDD1] last:border-b">
                  <summary className="flex justify-between items-center gap-6 py-5 text-[18px] font-semibold text-[#171A1D] rounded-md">
                    {t(q)}
                    <Plus size={20} aria-hidden className="site-plus flex-none text-[#16836B]" />
                  </summary>
                  <p className="m-0 pb-6 pr-10 text-[16px] leading-relaxed text-[#3F4752]">{t(a)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Section I — Final Architectural CTA */}
        <section id="contact" aria-labelledby="contact-title" className={`relative isolate ${wrap} py-[clamp(56px,8vw,88px)]`}>
          <div data-reveal className="relative overflow-hidden rounded-3xl bg-[#171A1D] border border-[#C7CDD1] text-white p-[clamp(28px,5vw,60px)] grid grid-cols-12 gap-x-6 gap-y-8 items-center shadow-[0_32px_80px_-34px_rgba(23,42,58,0.38)]">
            <div className="relative col-span-12 min-[1000px]:col-span-7 flex flex-col gap-4">
              <div className="inline-flex items-center gap-2 self-start rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[12.5px] font-semibold text-[#F0F0EC]">
                {/* eslint-disable-next-line @next/next/no-img-element -- local static brand mark */}
                <img src="/medoro-mark.png" alt="" className="size-4 object-contain" />
                <span>{t("Connected Healthcare Technology")}</span>
              </div>
              <h2 id="contact-title" className="site-display m-0 text-[clamp(30px,3.8vw,46px)] text-white">
                {t("Let’s Build a More")} <span className="home-editorial-italic text-[#C9DDD7]">{t("Connected")}</span> {t("Healthcare Future.")}
              </h2>
              <p className="m-0 text-[17.5px] text-white/80 max-w-[580px]">
                {t("Discover how Medoro can transform your healthcare operations through intelligent medical software and connected technology.")}
              </p>
            </div>
            <div className="relative col-span-12 min-[1000px]:col-span-5 flex flex-col gap-3">
              <a href={WA_DEMO} className="home-magnetic site-link-arrow inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-[#16836B] text-white text-[15.5px] font-semibold hover:bg-[#116653] hover:text-white shadow-lg">
                <MessageCircle size={18} aria-hidden />
                {t("Book a Demo")}
              </a>
              <div className="grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
                <a href={`mailto:${BRAND.email}`} className="home-magnetic inline-flex items-center justify-center gap-2 h-12 px-4 rounded-xl border border-white/25 bg-white/[0.06] text-white text-[15px] font-semibold hover:bg-white/15 hover:text-white">
                  <Mail size={17} aria-hidden />
                  {t("Contact Us")}
                </a>
                <a href="#products" className="home-magnetic inline-flex items-center justify-center gap-2 h-12 px-4 rounded-xl border border-white/25 bg-white text-[#171A1D] text-[15px] font-semibold hover:bg-[#F0F0EC] hover:text-[#171A1D]">
                  {t("Explore Solutions")}
                  <ArrowRight size={17} aria-hidden />
                </a>
              </div>
              <span className="text-center text-[13.5px] text-white/70">{t(BRAND.supportHours)}</span>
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
