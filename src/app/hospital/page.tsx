import Image from "next/image";
import { demoEnabled } from "@/domain/hms/demo/service";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Check,
  Database,
  FileCheck,
  FlaskConical,
  Hospital,
  KeyRound,
  Lock,
  MessageCircle,
  Monitor,
  Plus,
  Server,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCheck,
  Users,
} from "lucide-react";
import { SiteFooter, SiteHeader, SiteMotion, WhatsAppFab, WA_DEMO } from "@/components/site/chrome";
import { Marquee } from "@/components/site/interactive";
import { HmsFeatureTabs, WA_HMS } from "@/components/site/hms-interactive";
import { HospitalCampusArt } from "@/components/site/hms-decor";
import { Aurora, WhiteDecor } from "@/components/site/decor";
import { HeroVideo } from "@/components/site/hero-video";
import { JsonLd } from "@/components/seo/json-ld";
import { ORG_ID, WEBSITE_ID, absoluteUrl, faqSchema } from "@/lib/seo";
import { getLang } from "@/server/lang";
import { tFor } from "@/lib/tr";

const TITLE = "Medoro HMS — Multi-Hospital Management System, OPD/IPD, LIS, RIS & Hospital Pharmacy";
const DESC =
  "Medoro HMS is an end-to-end Hospital Management System for Indian hospitals and multi-specialty clinics: UHID & EHR, OPD queues, Doctor Desk, LIS lab barcoding, RIS/PACS, OT & Blood Bank, Hospital Pharmacy, IPD/ICU & ER triage, Billing & TPA insurance, ABAC audit and hybrid on-premise Docker sync.";
const KEYWORDS = [
  "Medoro HMS",
  "hospital management software india",
  "HMS software",
  "hospital EHR software",
  "LIS laboratory information system",
  "OPD IPD ICU management software",
  "NABH hospital software",
  "ABAC hospital ERP",
];

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const t = tFor(lang);
  const title = t(TITLE);
  const description = t(DESC);
  return {
    title: { absolute: title },
    description,
    keywords: KEYWORDS,
    applicationName: "Medoro HMS",
    alternates: { canonical: "/hospital" },
    robots: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
    openGraph: {
      type: "website",
      url: "/hospital",
      siteName: "Medoro",
      title,
      description,
      locale: lang === "hi" ? "hi_IN" : "en_IN",
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

const HOSPITAL_TYPES = [
  "Multi-specialty hospitals",
  "Nursing homes & clinics",
  "Diagnostic & pathology centers",
  "Day-care surgery centers",
  "Medical college & group hospitals",
];

const WORKS_WITH = [
  "HL7 / ASTM Analyzers",
  "DICOM / PACS",
  "GST & TPA Billing",
  "80 mm Token Printers",
  "Barcode Specimen Labels",
  "QR Patient UHID Cards",
  "On-Premise Docker",
  "PostgreSQL",
  "Patient & Doctor Portals",
  "English & हिंदी",
];

const PAINS: [string, string][] = [
  [
    "OPD, laboratory and pharmacy running on separate islands",
    "Doctors hand out handwritten slips, phlebotomy re-types patient names, and pharmacy counter staff cannot read or track pending e-prescriptions.",
  ],
  [
    "No live picture of ward beds, ICU capacity or ER escalations",
    "Reception calls nursing stations to ask which bed is vacant while emergency arrivals wait for bed transfers and medico-legal logs.",
  ],
  [
    "Unbilled consumables, surgery items and delayed TPA claims",
    "Ward injections, blood crossmatch fees and OT supplies fall through paper indents before final IPD discharge settlement.",
  ],
  [
    "Zero chart access accountability across shifts and units",
    "Shared staff passwords hide who opened restricted patient charts or amended lab results—making accreditation audits painful.",
  ],
];

const FACTS: [string, string, string, string][] = [
  ["14", "", " modules", "UHID, OPD, LIS, RIS, OT, IPD, Billing & HRMS"],
  ["1000", "", "+ beds", "Multi-hospital group architecture, one tenant per hospital"],
  ["49", "", " permissions", "Granular RBAC + hospital-scoped ABAC controls"],
  ["2", "", " modes", "Hosted cloud or local Docker on-premise server"],
];

const JOURNEY: [string, string][] = [
  ["Register UHID", "Walk-in, OPD or emergency arrival gets one UHID with duplicate check, QR card and DPDP consent."],
  ["Triage & Consult", "OPD waiting room display calls next token; doctor writes SOAP note, ICD-10 and signed e-Rx."],
  ["Diagnostics & OT", "Barcoded LIS samples run Westgard QC; RIS scans and OT WHO surgical checklists lock cleanly."],
  ["Ward & Pharmacy", "IPD beds allocate atomically; nursing MAR charts doses and pharmacy dispenses FEFO batches."],
  ["Folio & Claim", "Unified OPD/IPD bill posts tariffs, beneficiary rules and TPA preauthorization before discharge."],
];

// Every edition gets the complete HMIS (no module is locked to a plan); price follows hospital size and deployment.
// Pricing basis (Dec 2026): estimated monthly cost to serve (hosting, database, backups, messaging, support and
// onboarding amortised over 24 months) + 50% margin, cross-checked against listed Indian HMS prices.
const EDITIONS = [
  {
    id: "clinic",
    name: "Polyclinic & Specialty Center",
    rec: false,
    for: "Single clinic, day-care center or OPD diagnostic hub",
    price: "₹5,999",
    per: "/ month per hospital unit + GST",
    note: "Up to 50 beds · up to 25 staff logins",
    cap: "Complete HMIS · Medoro cloud",
    feats: [
      "Every HMIS module: UHID, OPD, Doctor Desk, LIS, Pharmacy, Billing",
      "OPD queue with live waiting-room TV token display",
      "Signed SOAP notes, allergy-safe e-Rx and FEFO dispensing",
      "Public pre-registration & online OPD booking page",
      "Daily encrypted backups and full data export",
      "Email & WhatsApp support, guided setup",
    ],
    cta: "signup",
  },
  {
    id: "hospital",
    name: "Multi-Specialty Hospital",
    rec: true,
    for: "Full 50–300 bed hospital running IPD, ICU, ER, Labs & OT",
    price: "₹18,999",
    per: "/ month per hospital unit + GST",
    note: "Up to 300 beds · unlimited staff logins",
    cap: "Complete HMIS · cloud or your own domain",
    feats: [
      "Everything in Polyclinic, with no module limits",
      "IPD, ICU & ER triage with atomic bed locking and nurse MAR",
      "LIS with barcodes, Westgard QC and HL7/ASTM analyzer ingest",
      "Radiology, OT checklists, Blood Bank, TPA claims",
      "Runs on your own domain (hmis.yourhospital.in) with SSL",
      "Dedicated database, priority support & staff training",
    ],
    cta: "signup",
  },
  {
    id: "enterprise",
    name: "Hospital Group & On-Premise",
    rec: false,
    for: "Hospital networks and 300–1,000+ bed campuses",
    price: "Contact us",
    per: "Partnership pricing for 1,000+ beds",
    note: "Custom agreement · unlimited hospital units",
    cap: "Complete HMIS · your server, your data",
    feats: [
      "Everything in Multi-Specialty Hospital, across all your units",
      "Install on your own server, data centre or private cloud",
      "Works offline on the hospital LAN: no internet needed for care",
      "Offline-verified licence that never locks clinical access",
      "Signed, admin-approved updates with rollback",
      "Hybrid sync with default-deny data flows; your keys, your backups",
      "Data migration from your current HMIS & on-site go-live",
    ],
    cta: "contact",
  },
] as const;

const ENV: [typeof Check, string][] = [
  [Monitor, "OPD, ward & lab terminals"],
  [Server, "Medoro HMS app"],
  [Database, "PostgreSQL database"],
];

const OUTSIDE: [typeof Check, string, string][] = [
  [FlaskConical, "Analyzers & modalities", "HL7/ASTM lab devices and DICOM accession tracking"],
  [KeyRound, "ABAC & break-glass", "Hospital-scoped roles, signatures & immutable access log"],
  [Activity, "Hybrid sync worker", "Syncs on-premise hospital nodes cleanly with central cloud"],
];

const GOVERNANCE: [typeof Check, string, string][] = [
  [ShieldCheck, "49 RBAC permissions & ABAC scope", "Access is checked against both user role and assigned hospital unit on every API call."],
  [KeyRound, "Break-glass emergency access", "Emergency clinicians can temporarily unlock restricted charts with mandatory reason & review."],
  [FileCheck, "Signed notes, e-Rx & verification", "SOAP notes, pathology verification, radiology reports and blood crossmatches track sign-off."],
  [Users, "Controlled duplicate patient merge", "Suspected duplicate UHID records go through a reviewed merge queue instead of silent overwrites."],
  [Sparkles, "Draft-only clinical & ops AI", "AI answers summarize metrics under your ABAC permissions and never write orders autonomously."],
  [Lock, "On-premise Docker or cloud choice", "Run entirely inside your hospital LAN with local PostgreSQL sync, or on hosted cloud infrastructure."],
];

const FAQ: [string, string][] = [
  [
    "What modules are included in Medoro HMS?",
    "Medoro HMS covers multi-hospital setup, Patient UHID & Core EHR, OPD queue & waiting display board, Doctor Desk (SOAP, ICD-10, e-Rx), LIS Laboratory, Hospital Pharmacy, IPD/ICU/Emergency & Nursing MAR, Radiology (RIS/PACS), OT surgical checklists, Blood Bank, OPD/IPD Billing & TPA Insurance, Non-pharma Stores/CSSD/MRD/HRMS, Command Centre Analytics, Draft AI and Hybrid Sync.",
  ],
  [
    "Does Medoro HMS share a separate pharmacy system or include hospital pharmacy natively?",
    "It includes an integrated Hospital Pharmacy directly connected to Doctor Desk e-prescriptions and IPD nursing indents—with drug interaction checks, FEFO batch dispensing and Schedule H1/X/NDPS registers—while belonging to the same Medoro family as Medoro Pharmacy and Medoro Distribution.",
  ],
  [
    "Can we run Medoro HMS on our hospital’s own local server?",
    "Yes. Medoro HMS supports both hosted cloud deployment and a hospital on-premise Docker setup backed by PostgreSQL with a bidirectional sync worker, so OPD counters, wards and labs keep operating smoothly inside the hospital network.",
  ],
  [
    "How does Medoro HMS enforce patient privacy and accreditation audit trails?",
    "Every action is checked server-side against 49 permissions and hospital-scoped ABAC rules. Patient chart reads, break-glass emergency overrides, duplicate UHID merges, lab verifications and billing adjustments are written to an access and audit log.",
  ],
  [
    "How do we get started or test Medoro HMS?",
    "Open the HMS Workspace directly to initialize your hospital organization, or book a live hospital walkthrough on WhatsApp so we can map your departments, wards, labs and billing tariffs together.",
  ],
];

const eyebrow = "text-[14px] font-semibold text-[var(--s-brand)]";
const h2 = "site-display m-0 text-[clamp(34px,4.4vw,56px)] text-[var(--s-ink)]";
const lead = "m-0 text-[clamp(17px,1.4vw,19px)] leading-[1.6] text-[var(--s-ink-2)]";
const wrap = "max-w-[1200px] mx-auto px-6 max-[640px]:px-4";

const pageLd = {
  "@type": "WebPage",
  "@id": `${absoluteUrl("/hospital")}#webpage`,
  url: absoluteUrl("/hospital"),
  name: TITLE,
  description: DESC,
  inLanguage: ["en-IN", "hi-IN"],
  isPartOf: { "@id": WEBSITE_ID },
  about: { "@id": ORG_ID },
};
const faqLd = faqSchema(FAQ);

const DEMO_NOTICE: Record<string, string> = {
  off: "The live demo is not available on this server.",
  busy: "Too many demo sign-ins from your network. Try again in an hour.",
  error: "The live demo could not start. Try again in a minute.",
};

export default async function HospitalHome({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const demoNotice = DEMO_NOTICE[(await searchParams).demo ?? ""];
  const showDemo = demoEnabled();
  const lang = await getLang();
  const t = tFor(lang);

  return (
    <div className="site-root bg-white overflow-x-clip">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:bg-white focus:px-4 focus:py-2 focus:rounded-lg focus:shadow"
      >
        {t("Skip to content")}
      </a>
      <SiteHeader />
      <SiteMotion />
      <div aria-hidden className="site-progress" />
      <JsonLd data={[pageLd, faqLd]} />

      <main id="main">
        {/* Hero */}
        <section aria-labelledby="hero-title" className="site-dark relative overflow-hidden bg-[#061412] text-white min-[1000px]:min-h-[calc(100svh-65px)] min-[1000px]:flex min-[1000px]:items-center">
          <HeroVideo file="hospital-hero-loop" poster="/site/hospital-hero-poster.webp" hasWebm={false} scrim="split" />
          <div
            className={`relative w-full ${wrap} pt-[clamp(56px,8vw,112px)] pb-[clamp(56px,8vw,104px)] grid grid-cols-12 gap-x-6 gap-y-12 items-center`}
          >
            <div className="col-span-12 min-[1000px]:col-span-6 flex flex-col gap-6">
              <h1 id="hero-title" className="m-0 flex flex-col gap-5">
                <span className="site-up inline-flex self-start items-center gap-2 text-[14px] font-semibold text-[#8FD3C6]">
                  <Hospital size={16} aria-hidden />
                  {t("Medoro HMS: multi-hospital management system")}
                </span>
                <span className="site-display site-up block text-[clamp(38px,4.6vw,60px)] leading-[1.05] [--d:1]">
                  <span className="block">{t("Run every ward, lab")}</span>
                  <span className="block text-[#5EEAD4]">{t("and doctor desk as one.")}</span>
                </span>
              </h1>
              <p className="site-up m-0 text-[clamp(17px,1.4vw,19px)] leading-[1.6] text-[#C3D3D0] max-w-[600px] [--d:2]">
                {t(
                  "UHID & EHR, live OPD queues, Doctor Desk e-Rx, LIS barcoded labs, Hospital Pharmacy, IPD/ICU & ER triage, Radiology, OT, Blood Bank, Billing & TPA insurance—with ABAC governance and on-premise Docker sync.",
                )}
              </p>
              <div className="site-up flex gap-3 flex-wrap pt-1 [--d:3]">
                <Link
                  href="/hospital-signup"
                  className="site-link-arrow inline-flex items-center gap-2 h-12 px-5 rounded-lg bg-white text-[var(--s-ink)] text-[16px] font-semibold hover:text-[var(--s-ink)]"
                >
                  {t("Create hospital workspace")}
                  <ArrowRight size={18} aria-hidden />
                </Link>
                {showDemo ? (
                  <Link
                    href="/hospital/demo"
                    className="inline-flex items-center gap-2 h-12 px-5 rounded-lg bg-[#5EEAD4] text-[var(--s-ink)] text-[16px] font-semibold no-underline hover:bg-white hover:text-[var(--s-ink)]"
                  >
                    <Sparkles size={17} aria-hidden />
                    {t("Try the live demo")}
                  </Link>
                ) : null}
                <Link
                  href="/signin?next=/hms"
                  className="inline-flex items-center gap-2 h-12 px-5 rounded-lg border border-white/40 text-white text-[16px] font-semibold hover:border-white hover:text-white"
                >
                  {t("Sign in to HMS")}
                </Link>
                <Link
                  href="/hospital/preregistration"
                  className="inline-flex items-center gap-2 h-12 px-5 rounded-lg border border-[#5EEAD4]/60 text-[#8FD3C6] text-[15.5px] font-semibold hover:border-white hover:text-white"
                >
                  {t("Online OPD Pre-Registration")}
                </Link>
                <a
                  href={WA_HMS}
                  className="inline-flex items-center gap-2 h-12 px-4 rounded-lg text-[#8FD3C6] text-[15.5px] font-semibold hover:text-white"
                >
                  <MessageCircle size={18} aria-hidden />
                  {t("Book a demo on WhatsApp")}
                </a>
              </div>
              {showDemo ? (
                <p className="site-up m-0 text-[14px] text-[#9FB5B1] [--d:4]">
                  {t("Live demo: sign in as an administrator, doctor, nurse, receptionist, lab, pharmacy or billing user of a fictional hospital. Read-only, no sign-up.")}
                </p>
              ) : null}
              {demoNotice ? (
                <p role="status" className="m-0 text-[14.5px] font-medium text-[#FDE68A]">{t(demoNotice)}</p>
              ) : null}
              <p className="site-up m-0 text-[14px] text-[#9FB5B1] [--d:4]">
                {t("Cloud or hospital on-premise Docker · 14 clinical & operational modules.")}
              </p>
              <a
                href="#features"
                className="site-up [--d:4] self-start text-[15px] font-semibold text-white underline underline-offset-4 decoration-white/40 hover:decoration-white hover:text-white"
              >
                {t("Explore all 14 HMS modules")} →
              </a>
            </div>
            <div className="site-up [--d:3] col-span-12 min-[1000px]:col-span-6 min-[1000px]:col-start-7">
              <figure className="m-0 flex flex-col gap-3">
                <div className="rounded-2xl overflow-hidden border border-white/15 shadow-[0_40px_80px_-30px_rgba(0,0,0,.6)] bg-white">
                  <Image
                    src="/hms/live-demo-overview.webp"
                    alt={t("Medoro HMS hospital overview from the live demo: today's OPD, beds occupied, lab pending, e-Rx queue and ward split")}
                    width={1920}
                    height={1200}
                    priority
                    sizes="(min-width: 1000px) 600px, 100vw"
                    className="block w-full h-auto"
                  />
                </div>
                <figcaption className="text-[13.5px] text-[#9FB5B1]">
                  {t("A real screen from the live demo hospital. All patients are fictional.")}
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* Built for hospitals + Works with marquee */}
        <section aria-labelledby="who-title" className="relative isolate border-b border-[var(--s-line)]">
          <WhiteDecor v={0} />
          <div className={`${wrap} py-12 flex flex-col gap-8`}>
            <div className="flex items-center gap-6 flex-wrap">
              <h2 id="who-title" className="m-0 text-[15px] font-semibold text-[var(--s-ink)]">
                {t("Built for")}
              </h2>
              <ul className="m-0 p-0 list-none flex flex-wrap gap-2.5">
                {HOSPITAL_TYPES.map((w) => (
                  <li
                    key={w}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--s-soft)] border border-[var(--s-line)] px-3.5 py-1.5 text-[15px] font-medium text-[var(--s-ink-2)]"
                  >
                    <Check size={15} aria-hidden className="text-[var(--s-brand)]" />
                    {t(w)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex items-center gap-6 border-t border-[var(--s-line)] pt-7 max-[720px]:flex-col max-[720px]:items-stretch max-[720px]:gap-3">
              <span className="text-[14px] text-[var(--s-muted)] whitespace-nowrap">{t("Works with")}</span>
              <div className="flex-1 min-w-0">
                <Marquee items={WORKS_WITH.map((w) => t(w))} />
              </div>
            </div>
          </div>
        </section>

        {/* Why hospitals switch */}
        <section aria-labelledby="pains-title" className={`relative isolate ${wrap} py-[clamp(72px,10vw,128px)] grid grid-cols-12 gap-x-6 gap-y-12`}>
          <WhiteDecor v={1} />
          <div className="col-span-12 min-[1000px]:col-span-5 flex flex-col gap-5 min-[1000px]:sticky min-[1000px]:top-28 self-start">
            <span className={eyebrow}>{t("Why hospitals switch")}</span>
            <h2 id="pains-title" className={h2}>
              {t("Where a hospital quietly loses time and revenue.")}
            </h2>
            <p className={lead}>
              {t(
                "When OPD, labs, pharmacy, wards and TPA insurance run in disconnected tools, clinicians wait on paper and unbilled consumables leak every day.",
              )}
            </p>
            <HospitalCampusArt className="w-full max-w-[440px] h-auto mt-2 max-[999px]:hidden drop-shadow-[0_18px_30px_rgba(11,94,91,.10)]" />
          </div>
          <ol className="col-span-12 min-[1000px]:col-span-6 min-[1000px]:col-start-7 m-0 p-0 list-none flex flex-col">
            {PAINS.map(([title, d], i) => (
              <li
                key={title}
                data-reveal
                className="group grid grid-cols-[56px_minmax(0,1fr)] max-[640px]:grid-cols-1 gap-x-4 gap-y-2 py-8 px-3 -mx-3 border-t border-[var(--s-line)] last:border-b transition-colors duration-300 hover:bg-[var(--s-soft)]"
              >
                <span className="site-num text-[15px] text-[var(--s-brand)] pt-1 transition-transform duration-300 group-hover:translate-x-1 group-hover:scale-125 origin-left">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="flex flex-col gap-2">
                  <h3 className="m-0 text-[22px] font-semibold tracking-[-.01em] text-[var(--s-ink)]">{t(title)}</h3>
                  <p className="m-0 text-[16.5px] text-[var(--s-ink-2)]">{t(d)}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Interactive Feature Tabs */}
        <section id="features" aria-labelledby="features-title" className={`relative isolate ${wrap} pb-[clamp(72px,10vw,128px)] flex flex-col gap-12`}>
          <WhiteDecor v={2} />
          <div data-reveal className="flex flex-col gap-5 max-w-[780px]">
            <span className={eyebrow}>{t("The platform")}</span>
            <h2 id="features-title" className={h2}>
              {t("Every department connected on one hospital chart.")}
            </h2>
            <p className={lead}>
              {t("Pick a clinical or operational module to see how UHID, orders, inventory and folios stay synchronized.")}
            </p>
          </div>
          <HmsFeatureTabs />
        </section>

        <section id="automation" aria-labelledby="automation-title" className="border-y border-[var(--s-line)] bg-[#F2F9F8]">
          <div className={`${wrap} grid grid-cols-1 gap-8 py-[clamp(56px,8vw,96px)] min-[900px]:grid-cols-[minmax(0,1fr)_minmax(280px,.8fr)] min-[900px]:items-center`}>
            <div className="flex flex-col gap-4">
              <span className={eyebrow}>{t("Patient communication · concept preview")}</span>
              <h2 id="automation-title" className={h2}>{t("Explore hospital and clinic automation journeys.")}</h2>
              <p className={lead}>{t("Preview sample WhatsApp-style journeys for appointments, queues, reminders, laboratory and imaging requests, and secure report access. The demo is local-only and does not send messages or book appointments.")}</p>
              <Link href="/hospital/automation" className="site-link-arrow inline-flex h-12 items-center gap-2 self-start rounded-lg bg-[var(--s-brand)] px-5 text-[15px] font-semibold text-white hover:bg-[var(--s-brand-ink)]">
                {t("Explore the Automation preview")} <ArrowRight size={17} aria-hidden />
              </Link>
            </div>
            <div className="rounded-2xl border border-[#B7DCD7] bg-white p-5">
              <div className="mb-3 flex items-center gap-2 text-[14px] font-semibold text-[var(--s-ink)]">
                <MessageCircle size={18} aria-hidden className="text-[var(--s-brand)]" />
                {t("HMS messaging status")}
              </div>
              <p className="m-0 text-[14px] leading-[1.6] text-[var(--s-ink-2)]">
                {t("HMS patient notifications currently use configured email or SMS providers. HMS WhatsApp delivery and appointment booking are not implemented; this page is an interaction concept, not a live integration.")}
              </p>
            </div>
          </div>
        </section>

        {/* Numbers strip with CountUp */}
        <section aria-labelledby="facts-title" className="border-y border-[var(--s-line)] bg-[var(--s-soft)]">
          <h2 id="facts-title" className="sr-only">
            {t("Medoro HMS in numbers")}
          </h2>
          <div className={wrap}>
            <dl className="m-0 -mx-6 max-[640px]:-mx-4 grid grid-cols-2 min-[900px]:grid-cols-4">
              {FACTS.map(([n, pre, suf, d], i) => (
                <div
                  key={d}
                  className={`flex flex-col gap-2 py-10 px-6 transition-colors duration-300 hover:bg-white max-[640px]:px-4 max-[640px]:py-8 border-[var(--s-line)] ${
                    i > 0 ? "min-[900px]:border-l" : ""
                  } ${i % 2 ? "max-[899px]:border-l" : ""} ${i > 1 ? "max-[899px]:border-t" : ""}`}
                >
                  <dt className="flex items-baseline text-[var(--s-ink)]">
                    <span
                      className="site-display text-[clamp(40px,4.4vw,56px)] leading-none"
                      data-count={n}
                      data-prefix={pre}
                    >
                      {pre}
                      {Number(n).toLocaleString("en-IN")}
                    </span>
                    <span className={`text-[17px] font-medium ${t(suf).startsWith("+") ? "" : "ml-1.5"}`}>{t(suf)}</span>
                  </dt>
                  <dd className="m-0 text-[15px] text-[var(--s-muted)]">{t(d)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Patient Journey + Portals (Dark Section matching /distribution) */}
        <section id="workflow" aria-labelledby="flow-title" className="site-dark bg-[var(--s-dark)] text-white relative overflow-hidden">
          <Aurora dark />
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-16`}>
            <div className="flex flex-col gap-10">
              <div data-reveal className="flex flex-col gap-5 max-w-[760px]">
                <span className="text-[14px] font-semibold text-[#8FD3C6]">{t("Admission to discharge")}</span>
                <h2 id="flow-title" className="site-display m-0 text-[clamp(34px,4.4vw,56px)]">
                  {t("One patient UHID followed across every department.")}
                </h2>
                <p className="m-0 text-[18px] leading-[1.6] text-[#C3D3D0]">
                  {t("Every clinical order updates labs, wards, pharmacy stock and the patient folio in real time—never re-entered.")}
                </p>
              </div>
              <ol className="m-0 p-0 list-none grid gap-x-6 gap-y-10 min-[720px]:grid-cols-3 min-[1100px]:grid-cols-5">
                {JOURNEY.map(([title, d], i) => (
                  <li key={title} data-reveal style={{ ["--d" as string]: i }} className="flex flex-col gap-3 border-t-2 border-[#14B8A6] pt-5">
                    <span className="site-num text-[13.5px] text-[#8FD3C6]">{String(i + 1).padStart(2, "0")}</span>
                    <h3 className="m-0 text-[20px] font-semibold tracking-[-.01em] text-white">{t(title)}</h3>
                    <p className="m-0 text-[15.5px] text-[#B5C7C3]">{t(d)}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="grid grid-cols-12 gap-x-6 gap-y-10 items-center border-t border-white/15 pt-12">
              <div data-reveal className="col-span-12 min-[1000px]:col-span-6 flex flex-col gap-4">
                <span className="text-[14px] font-semibold text-[#8FD3C6]">{t("Portals and live screens")}</span>
                <h3 className="site-display m-0 text-[clamp(28px,3.6vw,44px)]">
                  {t("Built for doctors, nurses, counters and patients.")}
                </h3>
                <p className="m-0 text-[17.5px] leading-[1.6] text-[#C3D3D0]">
                  {t("Open dedicated worklists for doctors, digital QR cards for patients, waiting-room TV queues and the executive Command Centre.")}
                </p>
              </div>
              <div data-reveal className="col-span-12 min-[1000px]:col-span-5 min-[1000px]:col-start-8 grid gap-4">
                {(
                  [
                    [UserCheck, "Patient Portal", "Digital health cards, reports & visit history", "/hms/portal/patient"],
                    [Stethoscope, "Doctor Portal", "Assigned OPD queues, e-Rx & active charts", "/hms/portal/doctor"],
                    [Monitor, "Live OPD Queue Board", "Waiting room token screen with priority call status", "/hms/opd/display"],
                    [Activity, "Command Centre & AI", "Hospital KPIs, Recharts analytics & draft AI", "/hms/command-centre"],
                  ] as [typeof Check, string, string, string][]
                ).map(([Icon, a, b, href]) => (
                  <Link
                    key={a}
                    href={href}
                    className="site-lift group flex items-center gap-4 rounded-xl border border-white/12 bg-white/[.04] px-5 py-4 text-white no-underline hover:border-[#14B8A6]/60 hover:text-white"
                  >
                    <Icon size={24} aria-hidden className="text-[#8FD3C6] flex-none" />
                    <span className="flex flex-col min-w-0">
                      <span className="text-[16px] font-semibold">{t(a)}</span>
                      <span className="text-[14.5px] text-[#B5C7C3]">{t(b)}</span>
                    </span>
                    <ArrowRight size={17} aria-hidden className="ml-auto flex-none text-[#8FD3C6] transition-transform group-hover:translate-x-1" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Deployment Editions */}
        <section id="deployment" aria-labelledby="deploy-title" className={`relative isolate ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-12`}>
          <WhiteDecor v={3} />
          <div className="grid grid-cols-12 gap-x-6 gap-y-6 items-end">
            <div data-reveal className="col-span-12 min-[1000px]:col-span-7 flex flex-col gap-5">
              <span className={eyebrow}>{t("Deployment options")}</span>
              <h2 id="deploy-title" className={h2}>
                {t("Start with one clinic or roll out across hospital campuses.")}
              </h2>
            </div>
            <p data-reveal className={`${lead} col-span-12 min-[1000px]:col-span-5`}>
              {t("Run Medoro HMS in the cloud or deploy our Docker campus stack on your own hospital server with hybrid cloud sync.")}
            </p>
          </div>
          <div className="grid gap-5 items-stretch min-[900px]:grid-cols-3 min-[900px]:pt-4">
            {EDITIONS.map((ed, i) => (
              <div
                key={ed.id}
                data-reveal
                style={{ ["--d" as string]: i }}
                className={`site-lift relative rounded-2xl p-7 flex flex-col gap-5 max-[640px]:p-5 ${
                  ed.rec
                    ? "site-plan-rec bg-white min-[900px]:-mt-4 min-[900px]:mb-[-16px] shadow-[0_30px_60px_-30px_rgba(11,94,91,.55)]"
                    : "bg-white border border-[var(--s-line)]"
                }`}
              >
                {ed.rec ? (
                  <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full bg-[var(--s-brand)] text-white text-[12.5px] font-semibold px-3 py-1 shadow-[0_8px_18px_-8px_rgba(11,94,91,.8)] whitespace-nowrap">
                    <Sparkles size={13} aria-hidden className="site-sparkle" />
                    {t("Full hospital stack")}
                  </span>
                ) : null}
                <div className="flex flex-col gap-1">
                  <h3 className="m-0 text-[21px] font-semibold text-[var(--s-ink)]">{t(ed.name)}</h3>
                  <span className="text-[15px] text-[var(--s-muted)]">{t(ed.for)}</span>
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-[34px] leading-none font-bold tracking-tight text-[var(--s-ink)]">{t(ed.price)}</span>
                    {ed.cta === "signup" ? <span className="text-[14px] text-[var(--s-muted)]">{t(ed.per)}</span> : null}
                  </div>
                  {ed.cta === "contact" ? <span className="text-[14px] font-medium text-[var(--s-ink-2)]">{t(ed.per)}</span> : null}
                  <span className="text-[13.5px] text-[var(--s-muted)]">{t(ed.note)}</span>
                </div>
                <span className="text-[14px] font-medium text-[var(--s-brand)]">{t(ed.cap)}</span>
                <ul className="m-0 p-0 list-none flex flex-col gap-2.5 border-t border-[var(--s-line)] pt-5">
                  {ed.feats.map((f, j) => (
                    <li
                      key={f}
                      data-reveal
                      style={{ ["--d" as string]: j }}
                      className="flex gap-2.5 items-start text-[15px] text-[var(--s-ink-2)]"
                    >
                      <span className="size-[18px] mt-[2px] rounded-full bg-[var(--s-brand-tint)] flex items-center justify-center flex-none">
                        <Check size={12} strokeWidth={3} aria-hidden className="text-[var(--s-brand)]" />
                      </span>
                      {t(f)}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-3 flex flex-col gap-2">
                  {ed.cta === "signup" ? (
                    <Link
                      href="/hospital-signup"
                      className={`site-link-arrow flex items-center justify-center gap-2 h-12 rounded-lg text-[15.5px] font-semibold no-underline transition-colors ${
                        ed.rec
                          ? "site-cta relative overflow-hidden bg-[var(--s-brand)] text-white hover:bg-[var(--s-brand-ink)] hover:text-white"
                          : "border border-[#C9D1CF] text-[var(--s-ink)] hover:border-[var(--s-brand)] hover:text-[var(--s-brand)]"
                      }`}
                    >
                      {t("Create hospital workspace")}
                      <ArrowRight size={16} aria-hidden />
                    </Link>
                  ) : (
                    <a
                      href={WA_HMS}
                      className="site-link-arrow flex items-center justify-center gap-2 h-12 rounded-lg text-[15.5px] font-semibold no-underline transition-colors bg-[var(--s-ink)] text-white hover:bg-[var(--s-brand)] hover:text-white"
                    >
                      <MessageCircle size={16} aria-hidden />
                      {t("Talk to us about a partnership")}
                    </a>
                  )}
                  {ed.cta === "signup" ? (
                    <a
                      href={WA_HMS}
                      className="flex items-center justify-center gap-1.5 h-10 text-[14.5px] font-semibold text-[var(--s-brand)] hover:underline underline-offset-4"
                    >
                      <MessageCircle size={15} aria-hidden />
                      {t("Request custom quote on WhatsApp")}
                    </a>
                  ) : (
                    <span className="text-center text-[13.5px] text-[var(--s-muted)] h-10 flex items-center justify-center">{t("Custom quote for your campus")}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
          <p data-reveal className="m-0 text-center text-[14.5px] text-[var(--s-muted)]">
            {t("Every plan includes the complete HMIS: no module is locked to a plan. Prices exclude GST.")}
          </p>
        </section>

        {/* Security & Architecture (Dark Section matching /pharmacy#security) */}
        <section id="security" aria-labelledby="security-title" className="site-dark bg-[var(--s-dark)] text-white relative overflow-hidden">
          <Aurora dark />
          <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-16`}>
            <div className="grid grid-cols-12 gap-x-6 gap-y-12 items-center">
              <div data-reveal className="col-span-12 min-[1000px]:col-span-5 flex flex-col gap-5">
                <span className="text-[14px] font-semibold text-[#8FD3C6]">{t("Architecture and security")}</span>
                <h2 id="security-title" className="site-display m-0 text-[clamp(34px,4.4vw,56px)]">
                  {t("ABAC governance and hybrid hospital control.")}
                </h2>
                <p className="m-0 text-[18px] leading-[1.6] text-[#C3D3D0]">
                  {t(
                    "Deploy Medoro HMS in the cloud or inside your hospital server room via Docker with local PostgreSQL, encrypted hybrid sync and strict ABAC audit logs.",
                  )}
                </p>
              </div>
              <div
                data-reveal
                className="col-span-12 min-[1000px]:col-span-6 min-[1000px]:col-start-7 flex flex-col gap-4"
                role="img"
                aria-label={t("Architecture diagram showing terminals, Medoro HMS server, PostgreSQL database, analyzers, ABAC audit logs and hybrid sync.")}
              >
                <div className="rounded-xl border border-[#2C5A55] bg-white/[.03] p-5 flex flex-col gap-4">
                  <span className="text-[13px] font-semibold uppercase tracking-[.08em] text-[#8FD3C6] flex gap-2 items-center">
                    <Lock size={14} aria-hidden />
                    {t("Your hospital stack")}
                  </span>
                  <div className="grid grid-cols-3 gap-3">
                    {ENV.map(([Icon, l], i) => (
                      <div
                        key={l}
                        className="site-lift rounded-lg bg-white/[.06] border border-white/10 px-3 py-4 flex flex-col items-center gap-2 text-center text-[14px]"
                      >
                        <Icon size={22} aria-hidden className="site-breathe text-[#8FD3C6]" style={{ ["--d" as string]: i }} />
                        {t(l)}
                      </div>
                    ))}
                  </div>
                </div>
                <div aria-hidden className="grid grid-cols-3 gap-3 justify-items-center max-[559px]:hidden">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="site-flow w-[2px] h-7 rounded-full" style={{ animationDelay: `${-i * 0.3}s` }} />
                  ))}
                </div>
                <div className="grid gap-3 min-[560px]:grid-cols-3">
                  {OUTSIDE.map(([Icon, l, d]) => (
                    <div key={l} className="site-lift rounded-lg border border-white/10 p-4 hover:border-[#14B8A6]/60 flex flex-col gap-1.5">
                      <span className="text-[15px] font-semibold flex gap-2 items-center">
                        <Icon size={16} aria-hidden className="text-[#9FB5B1]" />
                        {t(l)}
                      </span>
                      <span className="text-[14px] text-[#9FB5B1]">{t(d)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <ul className="m-0 p-0 list-none grid gap-x-10 min-[640px]:grid-cols-2 min-[1000px]:grid-cols-3">
              {GOVERNANCE.map(([Icon, title, d], i) => (
                <li key={title} data-reveal style={{ ["--d" as string]: i % 3 }} className="border-t border-white/15 py-7 flex flex-col gap-2">
                  <span className="flex gap-2.5 items-center text-[17px] font-semibold">
                    <Icon size={18} aria-hidden className="text-[#8FD3C6]" />
                    {t(title)}
                  </span>
                  <span className="text-[15.5px] text-[#B5C7C3]">{t(d)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" aria-labelledby="faq-title" className="relative isolate">
          <WhiteDecor v={4} />
          <div className={`${wrap} py-[clamp(72px,10vw,128px)] grid grid-cols-12 gap-x-6 gap-y-10`}>
            <div className="col-span-12 min-[1000px]:col-span-4 flex flex-col gap-5 min-[1000px]:sticky min-[1000px]:top-28 self-start">
              <span className={eyebrow}>{t("FAQ")}</span>
              <h2 id="faq-title" className={h2}>
                {t("Questions hospitals ask us.")}
              </h2>
              <a
                href={WA_HMS}
                className="self-start inline-flex items-center gap-2 h-11 px-4 rounded-lg border border-[#C9D1CF] text-[15px] font-semibold text-[var(--s-ink)] hover:border-[var(--s-ink)] hover:text-[var(--s-ink)]"
              >
                <MessageCircle size={16} aria-hidden />
                {t("Ask on WhatsApp")}
              </a>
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

        {/* Final CTA */}
        <section aria-labelledby="cta-title" className={`relative isolate ${wrap} pb-[clamp(72px,10vw,128px)]`}>
          <WhiteDecor v={5} />
          <div data-reveal className="site-dark relative overflow-hidden rounded-2xl bg-[var(--s-dark)] text-white p-[clamp(28px,5vw,64px)] flex flex-col items-center text-center gap-6">
            <Aurora dark />
            <h2 id="cta-title" className="relative site-display m-0 text-[clamp(30px,3.8vw,48px)] max-w-[760px]">
              {t("See Medoro HMS live with your hospital workflows.")}
            </h2>
            <p className="relative m-0 text-[18px] text-[#C3D3D0] max-w-[620px]">
              {t("Initialize your hospital organization on Medoro HMS or book a WhatsApp walkthrough across OPD, LIS, IPD and TPA billing.")}
            </p>
            <div className="relative flex gap-3 flex-wrap justify-center">
              <Link
                href="/hospital-signup"
                className="site-link-arrow inline-flex items-center gap-2 h-12 px-5 rounded-lg bg-white text-[var(--s-ink)] text-[16px] font-semibold hover:text-[var(--s-ink)]"
              >
                {t("Create hospital workspace")}
                <ArrowRight size={18} aria-hidden />
              </Link>
              <Link
                href="/signin?next=/hms"
                className="inline-flex items-center gap-2 h-12 px-5 rounded-lg border border-white/40 text-white text-[16px] font-semibold hover:border-white hover:text-white"
              >
                {t("Sign in to HMS")}
              </Link>
              <a
                href={WA_DEMO}
                className="inline-flex items-center gap-2 h-12 px-5 rounded-lg border border-white/40 text-white text-[16px] font-semibold hover:border-white hover:text-white"
              >
                <MessageCircle size={18} aria-hidden />
                {t("Book a demo on WhatsApp")}
              </a>
              <Link
                href="/pharmacy"
                className="inline-flex items-center gap-2 h-12 px-5 rounded-lg border border-white/25 text-[#D3E2DF] text-[15.5px] font-semibold hover:border-white hover:text-white"
              >
                {t("See Medoro Pharmacy")}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
      <WhatsAppFab />
    </div>
  );
}
