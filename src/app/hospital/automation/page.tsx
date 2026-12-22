import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bell,
  Building2,
  CalendarCheck,
  Check,
  FileCheck2,
  FlaskConical,
  Hospital,
  Lock,
  MessageCircle,
  Scan,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Stethoscope,
  UserCheck,
} from "lucide-react";
import { SiteFooter, SiteHeader, SiteMotion, WA_DEMO, WhatsAppFab } from "@/components/site/chrome";
import { Aurora, WhiteDecor } from "@/components/site/decor";
import {
  AutomationExperienceShell,
  AutomationHeroVisual,
  AutomationWorkflowSteps,
  HmsAdminDashboardPreview,
} from "@/components/site/hms-automation-sections";
import { Automation3DJourney } from "@/components/site/three/product-tours-3d";
import { AUTOMATION_FEATURES_SHOWCASE } from "@/components/site/automation-demo-data";
import { JsonLd } from "@/components/seo/json-ld";
import { ORG_ID, WEBSITE_ID, absoluteUrl, breadcrumbSchema, faqSchema } from "@/lib/seo";

const TITLE = "Hospital & Clinic WhatsApp Automation | Medoro";
const DESC =
  "Automate doctor appointments, diagnostic bookings, live OPD queue tokens and encrypted lab report links on WhatsApp — integrated with Medoro HMS.";

const KEYWORDS = [
  "Hospital WhatsApp Automation",
  "WhatsApp Doctor Appointment Booking",
  "Hospital Appointment Automation Software",
  "Clinic WhatsApp Automation",
  "Diagnostic Test Booking Software",
  "WhatsApp Lab Report Delivery",
  "Hospital Queue Management",
  "Doctor Appointment Scheduling Software",
  "WhatsApp Hospital Management System",
  "Medoro HMS",
];

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESC,
  keywords: KEYWORDS,
  alternates: { canonical: "/hospital/automation" },
  robots: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  openGraph: {
    type: "website",
    title: TITLE,
    description: DESC,
    url: "/hospital/automation",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESC,
  },
};

const FEATURE_ICONS = [
  MessageCircle,
  Stethoscope,
  Activity,
  Bell,
  FlaskConical,
  Scan,
  FileCheck2,
  Smartphone,
  Building2,
  Hospital,
] as const;

const HOSPITAL_BENEFITS = [
  "Reduce repetitive reception phone calls and desk bottlenecks",
  "Centralize OPD, radiology and pathology patient communication",
  "Prevent double bookings through atomic slot reservation",
  "Reduce missed visits with configurable automated reminders",
  "Maintain complete consent logs, opt-outs and tenant audit trails",
  "Track delivery status and operational volume from one console",
];

const PATIENT_BENEFITS = [
  "No separate mobile application or password required",
  "Instant specialist discovery and real-time slot selection",
  "Immediate appointment confirmation and OPD token numbers",
  "Live queue visibility with estimated consultation wait times",
  "Simple pathology, MRI, X-Ray, CT and Ultrasound scheduling",
  "Private, OTP-verified digital report access from mobile",
];

const AUTOMATION_FAQ: [string, string][] = [
  [
    "Does this connect directly with Medoro HMS doctor schedules and queues?",
    "Yes. Every WhatsApp booking check queries DoctorSchedule and OpdAppointment transactionally and issues real OpdQueueToken numbers in Medoro HMS.",
  ],
  [
    "How does Medoro keep patient medical reports private on WhatsApp?",
    "Clinical parameters and medical PDFs are never posted inside chat bubbles. WhatsApp only notifies the patient with an expiring, OTP-verified portal link enforced by tenant UHID ownership.",
  ],
  [
    "Does Medoro use the official WhatsApp Business Platform?",
    "Yes. Connected hospitals operate strictly through the official WhatsApp Business Cloud API with Meta webhook signature verification (HMAC-SHA256), approved templates and STOP opt-out handling.",
  ],
  [
    "What is live in production versus simulated on this page?",
    "The interactive smartphone showcase above runs in-browser with sample patient and clinician schedules so anyone can test all six workflows safely. For live hospitals, Medoro HMS executes transactional bookings and dispatches via configured Meta Business Cloud API credentials.",
  ],
];

const wrap = "mx-auto max-w-[1200px] px-6 max-[640px]:px-4";
const eyebrow = "text-[13.5px] font-semibold tracking-wider text-[var(--s-brand)] uppercase";
const h2 = "site-display m-0 text-[clamp(30px,4vw,46px)] text-[var(--s-ink)] leading-[1.12]";
const lead = "m-0 max-w-[66ch] text-[17.5px] leading-[1.6] text-[var(--s-muted)] max-[640px]:text-[16px]";

export default function HospitalAutomationPage() {
  const softwareSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": absoluteUrl("/hospital/automation#software"),
    name: "Medoro HMS WhatsApp Automation",
    applicationCategory: "HealthApplication",
    operatingSystem: "Web, WhatsApp Business Platform",
    description: DESC,
    provider: { "@id": ORG_ID },
    isPartOf: { "@id": WEBSITE_ID },
  };

  return (
    <div className="site-root min-h-screen overflow-x-clip bg-white text-[var(--s-ink)]">
      <SiteMotion />
      <JsonLd data={[softwareSchema, breadcrumbSchema([["Medoro HMS", "/hospital"], ["Hospital WhatsApp Automation", "/hospital/automation"]]), faqSchema(AUTOMATION_FAQ)]} />
      <SiteHeader />

      <main>
        {/* 1. AUTOMATION HERO SECTION */}
        <section
          aria-labelledby="automation-hero-title"
          className="relative overflow-hidden bg-[var(--s-dark)] text-white"
        >
          <Aurora dark />
          <div className={`relative ${wrap} py-[clamp(56px,8vw,96px)]`}>
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
              <div className="flex flex-col gap-6">
                <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[13px] font-semibold text-[#9EE8DC]">
                  <Sparkles size={14} aria-hidden />
                  Medoro HMS · WhatsApp Hospital &amp; Clinic Automation
                </div>

                <h1
                  id="automation-hero-title"
                  className="site-up site-display m-0 text-[clamp(30px,5.2vw,60px)] leading-[1.06] tracking-[-0.025em] text-white"
                >
                  Your Hospital. Your Patients. Everything on WhatsApp.
                </h1>

                <p className="m-0 text-[clamp(18px,2vw,21px)] font-medium leading-[1.45] text-[#D8EBE7]">
                  Automate doctor appointments, diagnostic bookings, patient reminders, live queues and medical report delivery with Medoro.
                </p>

                <p className="m-0 max-w-[54ch] text-[15.5px] leading-[1.65] text-[#B0C6C2]">
                  Give your patients a simpler way to interact with your hospital. They can book doctors, choose open time slots, schedule MRI or blood tests and check waiting numbers right on WhatsApp — with zero extra apps to install.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <a
                    href="#demo"
                    className="site-link-arrow inline-flex h-12 items-center gap-2 rounded-xl bg-[#25D366] px-6 text-[15px] font-semibold text-[#062E29] shadow-lg hover:bg-[#3BE078]"
                  >
                    Explore Live Demo <ArrowRight size={17} aria-hidden />
                  </a>
                  <a
                    href={WA_DEMO}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 text-[15px] font-semibold text-white hover:bg-white/18"
                  >
                    Book a Hospital Demo
                  </a>
                </div>

                <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-[13px] text-[#9BC0BA]">
                  <span className="inline-flex items-center gap-1.5">
                    <Check size={14} className="text-[#25D366]" aria-hidden /> Official Meta Cloud API v26.0
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check size={14} className="text-[#25D366]" aria-hidden /> Direct Medoro HMS Sync
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check size={14} className="text-[#25D366]" aria-hidden /> DPDP Encrypted Reports
                  </span>
                </div>
              </div>

              <AutomationHeroVisual />
            </div>
          </div>
        </section>

        {/* 2. INTERACTIVE WHATSAPP DEMO + LIVE AVAILABILITY */}
        <section className="relative overflow-hidden py-[clamp(64px,9vw,108px)]">
          <WhiteDecor v={1} />
          <div className={`relative ${wrap}`}>
            <AutomationExperienceShell />
          </div>
        </section>

        {/* 3. AUTOMATION FEATURES SHOWCASE (01-10) */}
        <section
          id="features"
          aria-labelledby="automation-features-title"
          className="border-y border-[var(--s-line)] bg-[var(--s-soft)] py-[clamp(64px,9vw,104px)]"
        >
          <div className={wrap}>
            <div className="mb-12 flex flex-col gap-4 max-w-[740px]">
              <span className={eyebrow}>Complete Automation Suite</span>
              <h2 id="automation-features-title" className={h2}>
                Ten patient workflows automated directly against Medoro HMS.
              </h2>
              <p className={lead}>
                Every patient touchpoint from specialist scheduling to pathology barcoding and report delivery works seamlessly inside one hospital database.
              </p>
            </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {AUTOMATION_FEATURES_SHOWCASE.map((f, idx) => {
                const Icon = FEATURE_ICONS[idx % FEATURE_ICONS.length];
                return (
                  <div
                    key={f.num}
                    data-reveal
                    style={{ ["--d" as string]: idx % 5 }}
                    className="site-lift group flex flex-col justify-between rounded-2xl border border-[var(--s-line)] bg-white p-5 transition-all hover:border-[var(--s-brand)]"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="site-num font-mono text-[12px] font-bold text-[var(--s-brand)]">{f.num}</span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--s-brand-tint)] text-[var(--s-brand)]">
                          <Icon size={16} aria-hidden />
                        </span>
                      </div>
                      <h3 className="mt-4 mb-2 text-[16px] font-semibold leading-snug text-[var(--s-ink)]">
                        {f.title}
                      </h3>
                      <p className="m-0 text-[13.5px] leading-[1.55] text-[var(--s-muted)]">{f.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3.5 INTERACTIVE 3D PATIENT JOURNEY */}
        <section aria-label="Interactive 3D Patient Automation Journey" className="border-y border-[var(--s-line)] bg-[var(--s-soft)] py-[clamp(64px,9vw,104px)]">
          <div className={wrap}>
            <Automation3DJourney />
          </div>
        </section>

        {/* 4. MEDORO HMS ADMIN DASHBOARD PREVIEW */}
        <section aria-labelledby="admin-preview-title" className="py-[clamp(64px,9vw,104px)]">
          <div className={wrap}>
            <div className="mb-10 flex flex-col gap-4 max-w-[760px]">
              <span className={eyebrow}>Hospital Operations Visibility</span>
              <h2 id="admin-preview-title" className={h2}>
                What front-desk staff and hospital administrators monitor in Medoro HMS.
              </h2>
              <p className={lead}>
                WhatsApp conversations never live in siloed phones. Every appointment, lab order, message template status and OPD queue token updates inside the unified command desk.
              </p>
            </div>

            <HmsAdminDashboardPreview />
          </div>
        </section>

        {/* 5. HOW IT WORKS (5-STEP WORKFLOW) */}
        <section
          aria-labelledby="how-it-works-title"
          className="relative overflow-hidden bg-[var(--s-dark)] py-[clamp(64px,9vw,104px)] text-white"
        >
          <Aurora dark />
          <div className={`relative ${wrap}`}>
            <div className="mb-10 flex flex-col gap-4 max-w-[720px]">
              <span className="text-[13.5px] font-semibold tracking-wider text-[#8FD3C6] uppercase">
                How It Works
              </span>
              <h2 id="how-it-works-title" className="site-display m-0 text-[clamp(30px,4vw,46px)] text-white">
                Five automated steps from “Hi” to digital report delivery.
              </h2>
              <p className="m-0 text-[17px] leading-[1.6] text-[#C2D4D0]">
                Connected end-to-end across patient WhatsApp, Medoro’s transactional slot engine, and LIS/RIS diagnostic verification.
              </p>
            </div>

            <AutomationWorkflowSteps />
          </div>
        </section>

        {/* 6. HOSPITAL & PATIENT BENEFITS */}
        <section aria-labelledby="benefits-title" className="border-b border-[var(--s-line)] bg-[var(--s-soft)] py-[clamp(64px,9vw,104px)]">
          <div className={wrap}>
            <div className="mb-10 flex flex-col gap-3 max-w-[700px]">
              <span className={eyebrow}>Designed for Care Teams &amp; Patients</span>
              <h2 id="benefits-title" className={h2}>
                Clear operational relief for reception. Effortless access for patients.
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="rounded-3xl border border-[var(--s-line)] bg-white p-7">
                <div className="flex items-center gap-2.5 text-[18px] font-semibold text-[var(--s-ink)]">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--s-brand-tint)] text-[var(--s-brand)]">
                    <Hospital size={18} aria-hidden />
                  </span>
                  For Hospitals &amp; Diagnostic Centres
                </div>
                <ul className="mt-5 mb-0 list-none space-y-3 p-0">
                  {HOSPITAL_BENEFITS.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-[15px] text-[var(--s-ink-2)]">
                      <Check size={17} className="mt-0.5 shrink-0 text-[var(--s-brand)]" aria-hidden />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-3xl border border-[var(--s-line)] bg-white p-7">
                <div className="flex items-center gap-2.5 text-[18px] font-semibold text-[var(--s-ink)]">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--s-brand-tint)] text-[var(--s-brand)]">
                    <UserCheck size={18} aria-hidden />
                  </span>
                  For Patients &amp; Families
                </div>
                <ul className="mt-5 mb-0 list-none space-y-3 p-0">
                  {PATIENT_BENEFITS.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-[15px] text-[var(--s-ink-2)]">
                      <Check size={17} className="mt-0.5 shrink-0 text-[var(--s-brand)]" aria-hidden />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 7. SECURITY, PRIVACY & ARCHITECTURE INTEGRITY */}
        <section aria-labelledby="security-architecture-title" className="py-[clamp(64px,9vw,104px)]">
          <div className={wrap}>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
              <div className="flex flex-col gap-4 lg:col-span-5">
                <span className={eyebrow}>Official Cloud API &amp; DPDP Architecture</span>
                <h2 id="security-architecture-title" className={h2}>
                  Built for clinical privacy, webhook security and tenant isolation.
                </h2>
                <p className="m-0 text-[16px] leading-[1.65] text-[var(--s-muted)]">
                  Medoro connects exclusively via the official WhatsApp Business Platform / Cloud API (`v26.0`). All interactive demos above simulate hospital responses locally so no real patient data is exposed online.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
                {[
                  [
                    ShieldCheck,
                    "Official Cloud API & HMAC Verification",
                    "Every inbound webhook validates Meta X-Hub-Signature-256 with timing-safe comparison. Zero unofficial WhatsApp Web automation.",
                  ],
                  [
                    Lock,
                    "Zero Clinical Details in Chat Previews",
                    "WhatsApp notifications omit diagnoses and test measurements. Reports open only inside expiring, OTP-verified portals.",
                  ],
                  [
                    CalendarCheck,
                    "Atomic Transaction-Safe Slots",
                    "Booking requests run database checks against DoctorSchedule and OpdAppointment with idempotent tokens to stop double-booking.",
                  ],
                  [
                    UserCheck,
                    "Consent, Opt-Out & Audit Trail",
                    "Honours instant STOP replies with keyed consent hashing and logs every report view inside PatientRecordAccessLog.",
                  ],
                ].map(([Icon, title, body]) => {
                  const Ico = Icon as typeof ShieldCheck;
                  return (
                    <div key={String(title)} className="rounded-2xl border border-[var(--s-line)] bg-[#F9FBFA] p-5">
                      <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--s-ink)]">
                        <Ico size={17} className="text-[var(--s-brand)]" aria-hidden />
                        <span>{String(title)}</span>
                      </div>
                      <p className="mt-2 mb-0 text-[13.5px] leading-[1.6] text-[var(--s-muted)]">{String(body)}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* FAQ */}
            <div className="site-faq mt-14 border-t border-[var(--s-line)] pt-12">
              <h3 className="site-display m-0 mb-6 text-[26px] text-[var(--s-ink)]">
                Frequently Asked Questions
              </h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {AUTOMATION_FAQ.map(([q, a]) => (
                  <details key={q} className="rounded-2xl border border-[var(--s-line)] bg-white p-5">
                    <summary className="flex items-center justify-between gap-3 text-[15.5px] font-semibold text-[var(--s-ink)]">
                      <span>{q}</span>
                      <span className="site-plus text-[20px] font-normal text-[var(--s-brand)]">+</span>
                    </summary>
                    <p className="mt-3 mb-0 text-[14px] leading-[1.6] text-[var(--s-muted)]">{a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 8. FINAL CONVERSION CTA */}
        <section
          id="contact-cta"
          aria-labelledby="final-cta-title"
          className="site-pan border-t border-[var(--s-line)] py-[clamp(64px,9vw,108px)] text-white"
        >
          <div className={`${wrap} text-center`}>
            <h2 id="final-cta-title" className="site-display mx-auto m-0 max-w-[20ch] text-[clamp(32px,4.4vw,52px)] text-white">
              Your Hospital Can Run Smarter. Start with WhatsApp.
            </h2>
            <p className="mx-auto mt-5 mb-0 max-w-[60ch] text-[17px] leading-[1.6] text-[#C2D4D0]">
              Give your patients an easier way to book doctors, schedule diagnostic tests and receive important updates. Let Medoro automate repetitive hospital communication while your team focuses on patient care.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <a
                href={WA_DEMO}
                target="_blank"
                rel="noreferrer"
                className="site-link-arrow inline-flex h-12 items-center gap-2 rounded-xl bg-[#25D366] px-6 text-[15px] font-semibold text-[#062E29] hover:bg-[#3BE078]"
              >
                Book a Hospital Demo <ArrowRight size={17} aria-hidden />
              </a>
              <Link
                href="/hospital"
                className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 text-[15px] font-semibold text-white hover:bg-white/18"
              >
                Explore Medoro HMS
              </Link>
              <a
                href={WA_DEMO}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 items-center gap-2 rounded-xl border border-[#8FD3C6]/40 px-6 text-[15px] font-semibold text-[#9EE8DC] hover:bg-white/10"
              >
                <MessageCircle size={17} aria-hidden /> Talk to Our Team on WhatsApp
              </a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
      <WhatsAppFab />
    </div>
  );
}
