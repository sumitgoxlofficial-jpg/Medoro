import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, Bell, Building2, CalendarCheck, Check, CheckCheck, ClipboardCheck, Database, HeartPulse, Landmark, Lock, MessageCircle, Monitor, Pill, Plug, Receipt, ShieldCheck, Smartphone, Sparkles, Stethoscope, Store, Tablet, Timer, Users, Wallet } from "lucide-react";
import { SiteFooter, SiteHeader, SiteMotion, WA_DEMO, WhatsAppFab } from "@/components/site/chrome";
import { Aurora, WhiteDecor } from "@/components/site/decor";
import { HeroSignalBridgeArt } from "@/components/site/hms-automation-graphics";
import { HospitalWhatsappDp, PharmaFlowPipelineGraphic, PharmaFlowTelemetryGraphic } from "@/components/site/pharmaflow-graphics";
import { PharmaFlowJourney } from "@/components/site/pharmaflow-journey";
import { PharmaFlow3DExperience } from "@/components/site/three/product-tours-3d";
import { PharmaFlowWhatsAppDemo } from "@/components/site/pharmaflow-whatsapp-demo";
import { JsonLd } from "@/components/seo/json-ld";
import { ORG_ID, WEBSITE_ID, absoluteUrl, faqSchema } from "@/lib/seo";

const TITLE = "MEDORO PharmaFlow — Smart Hospital Pharmacy & Patient Flow Management";
const DESC =
  "One prescription, one connected journey: the doctor signs, the pharmacy receives it automatically, the patient books NOW, later today or tomorrow, pharmacists verify and prepare with FEFO stock reservation, billing and payment stay separate from dispensing, and the patient tracks everything live. Built into Medoro HMS, or standalone with HL7/FHIR connectors.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  keywords: ["Hospital Pharmacy Software", "Pharmacy Queue Management", "E-Prescription Pharmacy Integration", "Medicine Collection Booking", "Hospital Pharmacy Token System", "Pharmacy Automation India", "Medoro PharmaFlow", "HMIS Pharmacy Module"],
  alternates: { canonical: "/pharmaflow" },
  openGraph: { type: "website", title: TITLE, description: DESC, url: "/pharmaflow" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC },
};

const wrap = "mx-auto max-w-[1200px] px-6 max-[640px]:px-4";
const eyebrow = "text-[13.5px] font-semibold tracking-wider text-[var(--s-brand)] uppercase";
const h2 = "site-display m-0 text-[clamp(30px,4vw,46px)] text-[var(--s-ink)] leading-[1.12]";
const lead = "m-0 max-w-[66ch] text-[17.5px] leading-[1.6] text-[var(--s-muted)] max-[640px]:text-[16px]";

const SCREENS = [
  { icon: Stethoscope, title: "Doctor Desk", who: "Doctors", text: "Sign the e-prescription once. Amend it later as a new version; a prepared order is superseded, never dispensed from an old version." },
  { icon: Smartphone, title: "Patient booking & tracking", who: "Patients", text: "Private link on WhatsApp or SMS: medicine availability, Collect now / later today / tomorrow, live token, counter, bill and online payment. No app, no password." },
  { icon: ClipboardCheck, title: "Pharmacist command centre", who: "Pharmacists", text: "New, Collect now, Today's and Tomorrow's scheduled, verification, preparation, ready, billing pending, history, exceptions, inventory alerts; search and filters; live without refresh." },
  { icon: Store, title: "Counter console", who: "Each counter", text: "Call next to prepare, call next for collection, recall, skip, requeue, reassign, patient arrived. Every action re-checks state and permission on the server." },
  { icon: Receipt, title: "Billing & payments", who: "Billing operators", text: "GST-inclusive pharmacy bill, cash / UPI / card / Razorpay / approved hospital credit, refunds with permission, daily cashier reconciliation. Payment and dispensing are separate states." },
  { icon: Monitor, title: "Waiting-area display", who: "Waiting hall TV", text: "Full-screen token board with counter numbers, voice announcements in configured languages, dark and light themes. Tokens only, never names or medicines." },
  { icon: Tablet, title: "Helpdesk kiosk", who: "Helpdesk", text: "Find the patient by UHID, mobile or name; issue a walk-in token; book a slot; print a slip; copy the tracking link. Paper prescriptions entered only by a pharmacist with a verification note." },
  { icon: Building2, title: "Pharmacy administration", who: "Hospital admin", text: "Pharmacy branches, counters, queue categories, slots and capacity, cancellation and no-show rules, templates in any language, payment policy, display key, HMIS connectors." },
  { icon: BarChart3, title: "Reports & analytics", who: "Managers", text: "Processing, waiting and preparation times, orders per counter and pharmacist, slot utilisation, availability and partial-supply rates, no-shows, collections. Real transactions only." },
];

const BIG_HOSPITAL = [
  ["Fewer crowds at the counter", "Patients choose a collection time instead of standing in line after the consultation. Scheduled orders are prepared before the patient arrives, so the counter hands over medicines instead of assembling them while a queue waits."],
  ["Every prescription accounted for", "Signed prescriptions reach the pharmacy through a transactional outbox with retries; a sweep job catches anything missed; nothing is lost between OPD and pharmacy, and the exceptions panel shows what needs attention."],
  ["Stock that matches the shelf", "Stock is reserved first-expiry-first-out under row locks when preparation starts and deducted only in the dispensing transaction. Two orders can never claim the same strip; dispensing cannot run twice."],
  ["Safer dispensing", "Recorded allergies, duplicate ingredients, the hospital's own interaction rules, controlled-drug rules (witness, register), obsolete prescription versions and unmapped lines are shown before verification; overrides are audited."],
  ["Scales with counters and departments", "Configurable categories (general, senior citizen, priority, emergency, scheduled) and counters per pharmacy, automatic counter allocation by workload and measured service time, several pharmacy branches per hospital, several hospitals per group."],
  ["Visibility for management", "Live counts and timings per pharmacy, counter and pharmacist; delay detection against promised times; no-show tracking; audit trail for every configuration change, bill, payment and dispense."],
];

const BENEFITS: { icon: typeof Users; who: string; title: string; points: string[] }[] = [
  { icon: HeartPulse, who: "Patients", title: "Less waiting, more certainty", points: ["Choose Collect now, later today, tomorrow or another date right after the consultation", "Private link on WhatsApp or SMS; no app, no password, works on any phone", "Live token, counter number, bill and receipt; pay online or at the counter", "Messages in the patient's language; a printed slip at the helpdesk for those without a phone"] },
  { icon: Pill, who: "Pharmacists", title: "Prepare before the crowd arrives", points: ["Prescriptions arrive sorted by promised time, not by who shouts loudest", "Allergy, duplicate-ingredient, interaction and controlled-drug alerts at verification", "FEFO batch reservation under a lock: two orders never claim the same strip", "Counter console: call next, recall, skip, requeue, reassign, one tap each"] },
  { icon: Building2, who: "Hospital management", title: "Control over the whole process", points: ["Live counts, waiting and preparation times per pharmacy, counter and pharmacist", "Delay detection against promised times; no-show tracking; exceptions panel", "Several pharmacy branches per hospital, several hospitals per group", "Configurable categories, counters, slots, cancellation and no-show rules"] },
  { icon: Wallet, who: "Finance & compliance", title: "Every rupee and every strip accounted for", points: ["GST-inclusive pharmacy bill; cash, UPI, card, Razorpay or approved hospital credit", "Payment and dispensing are separate states; no dispense without payment or credit", "Daily cashier reconciliation; refunds only with permission and a recorded reason", "Hash-chained audit trail and append-only order history for inspections"] },
  { icon: Plug, who: "IT & integration", title: "Fits the hospital you already run", points: ["Native inside Medoro HMS, or standalone next to any HMIS", "HL7 v2, FHIR R4 and REST connectors with stored, de-duplicated, retryable messages", "Cloud, hospital server or on-premise Docker; works on the hospital LAN without internet", "Tenant isolation, server-side permissions, revocable patient links, no ID numbers stored"] },
  { icon: MessageCircle, who: "Communication", title: "Reaches the patient, every time", points: ["Official Meta WhatsApp Cloud API with approved templates and signature verification", "Automatic SMS fallback when WhatsApp cannot deliver; the web link always works", "STOP opt-outs honoured; templates editable per hospital in any language", "Reminders before the slot, delay notices, ready and counter calls, receipts"] },
];

const BEFORE_AFTER: [string, string, string][] = [
  ["After the consultation", "Patient walks to the pharmacy with a paper slip and joins a line", "Patient receives a WhatsApp link and chooses when to collect"],
  ["Preparation", "Starts only when the patient reaches the counter; the queue waits", "Starts before the slot; the counter hands over ready medicines"],
  ["Queue", "Physical line, shouting of names, no estimate", "Atomic tokens, counter allocation, TV board and phone call-outs with estimates"],
  ["Stock", "Deducted at sale; shortages found with the patient standing there", "Reserved FEFO at preparation, deducted only at dispensing; shortages told in advance"],
  ["Billing", "Cash desk and dispensing mixed on one counter", "Bill after verification; pay online, at the counter or on approved credit; dispense only when settled"],
  ["Safety", "Allergy and interaction checks depend on memory", "Recorded allergies, duplicate ingredients, hospital rules and controlled-drug rules shown before verification; overrides audited"],
  ["Visibility", "Nobody knows how long patients waited yesterday", "Waiting, preparation and service times per counter and pharmacist; no-shows; slot utilisation"],
  ["Record", "Paper register, partial", "Append-only order history and hash-chained audit trail for every step"],
];

const FAQ: [string, string][] = [
  ["Does PharmaFlow need a separate system from Medoro HMS?", "No. It is a module inside Medoro HMIS: it reuses the patient master and UHID, doctor accounts, Doctor Desk e-prescriptions, the batch and expiry inventory ledger, hospital billing and the audit trail. Nothing is duplicated."],
  ["Our hospital runs another HMIS. Can we use PharmaFlow standalone?", "Yes. The same deployment accepts prescriptions from an external HMIS through a secured connector: PharmaFlow JSON over REST, FHIR R4 Bundles (Patient, Practitioner, MedicationRequest) or HL7 v2 messages. Every inbound message is stored, duplicates are ignored, bad messages are quarantined for retry, and pharmacists can enter a verified paper prescription."],
  ["How does the patient get the booking link without a smartphone?", "The helpdesk kiosk finds the patient by UHID or mobile, issues a token or books a slot, and prints a slip with the token and link. The web link also works on any phone; WhatsApp is never the only channel."],
  ["Can a patient pay before coming to the counter?", "Yes, when the pharmacy allows online payment: the bill is raised after verification and the patient pays by Razorpay from the tracking page. The result is verified with the gateway on the server and the webhook settles it again safely. Cash, UPI, card and approved hospital credit are recorded at the counter."],
  ["What happens when a medicine is short?", "Preparation shows exactly what could be reserved. Partial supply needs the hospital's policy to allow it and an approval note; the patient is told which items are short. Substitution needs a manager and prescriber approval and is recorded; nothing is substituted silently."],
  ["Where does it run?", "Medoro cloud, a hospital's own cloud or private server, or on-premise with Docker Compose on the hospital LAN. Dispensing, queues, verification, billing and the display board need only the local database; WhatsApp, SMS and online payment are optional."],
];

export default function PharmaFlowPage() {
  const softwareSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": absoluteUrl("/pharmaflow#software"),
    name: "MEDORO PharmaFlow",
    applicationCategory: "HealthApplication",
    operatingSystem: "Web",
    description: DESC,
    provider: { "@id": ORG_ID },
    isPartOf: { "@id": WEBSITE_ID },
  };
  return (
    <div className="site-root min-h-screen overflow-x-clip bg-white text-[var(--s-ink)]">
      <SiteMotion />
      <JsonLd data={[softwareSchema, faqSchema(FAQ)]} />
      <SiteHeader />
      <main>
        <section aria-labelledby="pf-hero-title" className="relative overflow-hidden bg-[var(--s-dark)] text-white">
          <Aurora dark />
          <div className={`relative ${wrap} py-[clamp(56px,8vw,96px)]`}>
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)]">
              <div className="flex flex-col gap-6">
                <div className="site-up inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[13px] font-semibold text-[#9EE8DC]"><Sparkles size={14} aria-hidden /> MEDORO PharmaFlow · Hospital Pharmacy &amp; Patient Flow</div>
                <h1 id="pf-hero-title" className="site-up site-display m-0 text-[clamp(30px,5.2vw,60px)] leading-[1.06] tracking-[-0.025em] text-white">One Prescription. One Connected Journey.</h1>
                <p className="m-0 text-[clamp(17.5px,2vw,21px)] font-medium leading-[1.45] text-[#D8EBE7]">The doctor prescribes once. The pharmacy receives it automatically. The patient chooses when to collect. The pharmacy prepares in advance. The patient tracks everything live. The hospital controls the entire process.</p>
                <p className="m-0 max-w-[56ch] text-[15.5px] leading-[1.65] text-[#B0C6C2]">PharmaFlow removes the walk from OPD to pharmacy counter and the wait in front of it: bookings for now, later today or tomorrow, atomic queue tokens, pharmacist verification with safety alerts, first-expiry-first-out stock reservation, billing kept separate from dispensing, WhatsApp and SMS updates, and a live tracking page for every patient.</p>
                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <a href="#journey" className="site-link-arrow inline-flex h-12 items-center gap-2 rounded-xl bg-[#25D366] px-6 text-[15px] font-semibold text-[#062E29] shadow-lg hover:bg-[#3BE078]">See the end-to-end journey <ArrowRight size={17} aria-hidden /></a>
                  <a href="#whatsapp-demo" className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 text-[15px] font-semibold text-white hover:bg-white/18"><MessageCircle size={17} aria-hidden /> Try the WhatsApp demo</a>
                  <a href={WA_DEMO} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center gap-2 px-2 text-[15px] font-semibold text-[#9EE8DC] hover:underline">Book a hospital demo</a>
                  <Link href="/pharmacy/dashboard" className="inline-flex h-12 items-center gap-2 px-2 text-[15px] font-semibold text-[#9EE8DC] hover:underline">Open PharmaFlow (sign in)</Link>
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-[13px] text-[#9BC0BA]">
                  {["Inside Medoro HMS or standalone", "HL7 v2 · FHIR R4 · REST connectors", "Official WhatsApp Cloud API", "Cloud, hospital server or on-premise"].map((t) => <span key={t} className="inline-flex items-center gap-1.5"><Check size={14} className="text-[#25D366]" aria-hidden /> {t}</span>)}
                </div>
              </div>

              {/* Hero WhatsApp Smartphone + Signal Bridge + Live Pharmacist Console */}
              <div className="relative mx-auto w-full max-w-[650px]">
                <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[minmax(0,268px)_auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,256px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,272px)_auto_minmax(0,1fr)]">
                  <div className="site-up site-bob mx-auto w-full max-w-[285px] rounded-[28px] bg-[#101413] p-[7px] shadow-[0_28px_64px_-18px_rgba(0,0,0,0.65)] ring-1 ring-white/15 sm:rounded-[34px] sm:p-[9px]">
                    <div className="overflow-hidden rounded-[22px] bg-[#EFEAE2] text-[#111B21] sm:rounded-[26px]">
                      <div className="flex items-center justify-between bg-[#075E54] px-3 py-2 text-white">
                        <div className="flex min-w-0 items-center gap-2">
                          <HospitalWhatsappDp size={28} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="truncate text-[12px] font-semibold">City General Hospital</span>
                              <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white"><Check size={8} strokeWidth={3} aria-hidden /></span>
                            </div>
                            <p className="m-0 text-[9.5px] text-[#BEE6DF]">Official Business Account</p>
                          </div>
                        </div>
                        <Lock size={11} className="opacity-80" aria-hidden />
                      </div>
                      <div className="space-y-2 p-2.5 text-[11px]" style={{ backgroundColor: "#EFEAE2", backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='72' height='72' viewBox='0 0 72 72' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%230B5E5B' stroke-opacity='0.065' stroke-width='1.2'%3E%3Cpath d='M16 12v6M13 15h6M54 18a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM54 48v8M50 52h8'/%3E%3C/g%3E%3C/svg%3E\")" }}>
                        <div className="site-swap rounded-xl rounded-tl-none bg-white p-2.5 shadow-2xs">
                          <div className="flex items-center justify-between text-[10px] font-semibold text-[#0B5E5B]">
                            <span>Rx Received Automatically</span>
                            <span className="rounded bg-[#E7F2F0] px-1.5 py-0.5 font-mono text-[9.5px]">PF-0042</span>
                          </div>
                          <p className="mt-1 mb-0 font-semibold text-[#0E1614]">3 medicines in stock</p>
                          <p className="m-0 text-[#556260]">Book slot: Now · 12:30 PM · Tomorrow</p>
                        </div>
                        <div className="site-swap ml-auto w-fit rounded-xl rounded-tr-none bg-[#D9FDD3] px-2.5 py-1.5 shadow-2xs">
                          <span>Later today · 12:30 PM</span>
                          <span className="ml-1.5 inline-flex align-middle text-[#53BDEB]"><CheckCheck size={12} aria-hidden /></span>
                        </div>
                        <div className="site-swap rounded-xl rounded-tl-none bg-white p-2.5 shadow-2xs">
                          <div className="flex items-center justify-between font-semibold text-[#0B5E5B]">
                            <span>Medicines Ready</span>
                            <span className="rounded bg-[#0B5E5B] px-1.5 py-0.5 font-mono text-[9.5px] text-white">C-014 → Desk 2</span>
                          </div>
                          <p className="mt-0.5 mb-0 text-[10.5px] text-[#556260]">Razorpay Paid · ₹1,214.00 ✓</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 px-2 pb-2 pt-1" style={{ backgroundColor: "#EFEAE2" }} aria-hidden>
                        <div className="flex h-7 flex-1 items-center rounded-full bg-white px-2.5 text-[10px] text-[#667781] shadow-2xs">Message</div>
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#00A884] text-white shadow-xs"><Check size={11} /></div>
                      </div>
                    </div>
                  </div>

                  <HeroSignalBridgeArt />

                  <div className="site-up min-w-0 space-y-3" style={{ ["--d" as string]: 1 }}>
                    <div className="rounded-2xl border border-white/15 bg-[#0F2C2A]/95 p-4 text-white shadow-2xl backdrop-blur-xs">
                      <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
                        <div className="flex items-center gap-2 text-[12.5px] font-semibold">
                          <Pill size={15} className="text-[#8FD3C6]" aria-hidden />
                          Main OPD Pharmacy
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#134E4A] px-2 py-0.5 font-mono text-[10px] text-[#8FD3C6]">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#25D366]" /> LIVE SYNC
                        </span>
                      </div>
                      <div className="mt-3 space-y-2.5 text-[12px]">
                        <div className="rounded-xl bg-white/7 p-2.5">
                          <div className="flex items-center justify-between text-[11px] text-[#9EE8DC]">
                            <span>Transactional Outbox</span>
                            <span>Signed &lt; 1s</span>
                          </div>
                          <div className="mt-0.5 font-semibold">Dr. Mehta → PF-MAIN-20261213-0042</div>
                        </div>
                        <div className="rounded-xl bg-white/7 p-2.5">
                          <div className="flex items-center justify-between text-[11px] text-[#9EE8DC]">
                            <span>FEFO Row Lock</span>
                            <span>Zero Collisions</span>
                          </div>
                          <div className="mt-0.5 font-semibold">Metformin MT-2271 · Telma TL-0912</div>
                        </div>
                        <div className="rounded-xl bg-white/7 p-2.5">
                          <div className="flex items-center justify-between text-[11px] text-[#9EE8DC]">
                            <span>Counter Allocation</span>
                            <span>Ready · Paid</span>
                          </div>
                          <div className="mt-0.5 flex items-baseline justify-between">
                            <span className="font-semibold">Counter 2 Call-out</span>
                            <span className="font-mono text-[#7CE5D5]">Token C-014</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="site-chip flex items-center justify-between rounded-xl border border-[#25D366]/30 bg-[#0A2622]/95 px-3.5 py-2 text-[11.5px] text-[#BFF5EA] shadow-lg">
                      <span>Bill vs. Dispense Guard</span>
                      <span className="font-mono font-semibold text-[#25D366]">Separated ✓</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="journey" aria-labelledby="pf-journey-title" className="relative overflow-hidden py-[clamp(64px,9vw,108px)]">
          <WhiteDecor v={1} />
          <div className={`relative ${wrap}`}>
            <div className="mb-8 flex flex-col gap-3">
              <span className={eyebrow}>Real example · end to end</span>
              <h2 id="pf-journey-title" className={h2}>Follow one prescription from the consulting room to the counter</h2>
              <p className={lead}>Mrs. Anjali Rao sees Dr. Mehta at 10:12, has a blood test afterwards, and collects three medicines at 12:31 without standing in a single queue. Click through each step to see what the doctor, the pharmacist, the counter, the waiting-area display and the patient see.</p>
            </div>
            <div className="mb-10">
              <PharmaFlow3DExperience />
            </div>
            <div className="mb-10">
              <PharmaFlowPipelineGraphic />
            </div>
            <PharmaFlowJourney />
          </div>
        </section>

        <section id="whatsapp-demo" aria-labelledby="pf-wa-title" className="scroll-mt-20 border-y border-[var(--s-line)] bg-[linear-gradient(180deg,#F5F7F6_0%,#FFFFFF_100%)] py-[clamp(64px,9vw,104px)]">
          <div className={wrap}>
            <div className="mb-10 flex flex-col gap-3"><span className={eyebrow}>Live WhatsApp demo</span><h2 id="pf-wa-title" className={h2}>What the patient actually sees on WhatsApp</h2><p className={lead}>Mrs. Anjali Rao leaves Dr. Mehta&apos;s room at City General Hospital with three medicines prescribed. Press play, or step through the conversation and choose when she collects. Every message is one of PharmaFlow&apos;s real templates; the panel beside the phone shows what happened inside the hospital at that moment.</p></div>
            <PharmaFlowWhatsAppDemo />
          </div>
        </section>

        <section id="benefits" aria-labelledby="pf-benefits-title" className="scroll-mt-20 py-[clamp(64px,9vw,104px)]">
          <div className={wrap}>
            <div className="mb-10 flex flex-col gap-3"><span className={eyebrow}>Benefits</span><h2 id="pf-benefits-title" className={h2}>What the hospital gains, for everyone in the chain</h2><p className={lead}>PharmaFlow is not a token display bolted onto a pharmacy. It changes when preparation starts, who waits where, how stock is promised and how money and medicines are kept apart, and it records all of it.</p></div>
            <PharmaFlowTelemetryGraphic />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {BENEFITS.map((b, idx) => { const Icon = b.icon; return (
                <article key={b.who} data-reveal style={{ ["--d" as string]: idx % 3 }} className="site-lift flex flex-col gap-3 rounded-2xl border border-[var(--s-line)] bg-white p-5">
                  <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-[var(--s-soft)] text-[var(--s-brand)]"><Icon size={20} aria-hidden /></span><div><div className="text-[12.5px] font-semibold uppercase tracking-wider text-[var(--s-muted)]">{b.who}</div><h3 className="m-0 text-[17px] font-semibold leading-tight">{b.title}</h3></div></div>
                  <ul className="m-0 list-none space-y-1.5 p-0 text-[14px] leading-[1.55] text-[var(--s-ink-2)]">{b.points.map((pt) => <li key={pt} className="flex items-start gap-2"><Check size={15} className="mt-[4px] flex-none text-[var(--s-brand)]" aria-hidden />{pt}</li>)}</ul>
                </article>
              ); })}
            </div>
            <div className="mt-12 overflow-x-auto rounded-3xl border border-[var(--s-line)]">
              <div className="min-w-[540px]">
                <div className="grid grid-cols-[1fr_1.4fr_1.6fr] bg-[var(--s-dark)] text-[13px] font-semibold uppercase tracking-wider text-white"><div className="px-4 py-3">Moment</div><div className="px-4 py-3 text-[#F3B9B9]">Pharmacy today</div><div className="px-4 py-3 text-[#9EE8DC]">With PharmaFlow</div></div>
                {BEFORE_AFTER.map(([m, a, b], i) => <div key={m} className={`grid grid-cols-[1fr_1.4fr_1.6fr] text-[14px] leading-[1.5] ${i % 2 ? "bg-[var(--s-soft)]" : "bg-white"}`}><div className="px-4 py-3 font-semibold">{m}</div><div className="px-4 py-3 text-[var(--s-muted)]">{a}</div><div className="px-4 py-3 text-[var(--s-ink)]">{b}</div></div>)}
              </div>
            </div>
            <p className="mt-4 text-[13px] text-[var(--s-muted)]">Every item in the right-hand column is a working feature in this release, covered by the test suite, not a roadmap promise. Waiting-time improvements depend on the hospital&apos;s counters, staffing and slot design; PharmaFlow measures them from day one so the pilot can prove its own numbers.</p>
          </div>
        </section>

        <section aria-labelledby="pf-screens-title" className="border-y border-[var(--s-line)] bg-[var(--s-soft)] py-[clamp(64px,9vw,104px)]">
          <div className={wrap}>
            <div className="mb-10 flex flex-col gap-3"><span className={eyebrow}>Nine experiences, one system</span><h2 id="pf-screens-title" className={h2}>A screen for every role, all on the same orders</h2><p className={lead}>Patient, doctor, pharmacist, manager, counter, display, helpdesk, administrator and Medoro operations each get their own experience. Every button performs a real, audited transaction; permissions are enforced on the server.</p></div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {SCREENS.map(({ icon: Icon, title, who, text }, idx) => (
                <article key={title} data-reveal style={{ ["--d" as string]: idx % 3 }} className="site-lift flex flex-col gap-2 rounded-2xl border border-[var(--s-line)] bg-white p-5 shadow-[0_18px_40px_-30px_rgba(11,94,91,.4)]"><span className="flex size-10 items-center justify-center rounded-xl bg-[var(--s-soft)] text-[var(--s-brand)]"><Icon size={20} aria-hidden /></span><div className="text-[12px] font-semibold uppercase tracking-wide text-[var(--s-muted)]">{who}</div><h3 className="m-0 text-[18px] font-semibold">{title}</h3><p className="m-0 text-[14.5px] leading-[1.6] text-[var(--s-muted)]">{text}</p></article>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="pf-big-title" className="py-[clamp(64px,9vw,104px)]">
          <div className={wrap}>
            <div className="mb-10 flex flex-col gap-3"><span className={eyebrow}>For large hospitals</span><h2 id="pf-big-title" className={h2}>Built for the pharmacy that serves a thousand OPD patients a day</h2><p className={lead}>Government hospitals, medical colleges, multispecialty and corporate hospitals share the same problem: one signed prescription becomes a walk, a queue, a paper slip and a second queue. PharmaFlow turns it into a booked, prepared, tracked hand-over.</p></div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {BIG_HOSPITAL.map(([t, d], i) => { const Icon = [Users, Database, Pill, ShieldCheck, Building2, BarChart3][i]; return <article key={t} className="flex flex-col gap-2 rounded-2xl border border-[var(--s-line)] p-5"><Icon size={22} className="text-[var(--s-brand)]" aria-hidden /><h3 className="m-0 text-[18px] font-semibold">{t}</h3><p className="m-0 text-[14.5px] leading-[1.6] text-[var(--s-muted)]">{d}</p></article>; })}
            </div>
            <div className="mt-10 grid grid-cols-1 gap-4 rounded-3xl bg-[var(--s-dark)] p-6 text-white md:grid-cols-4">
              {[[Timer, "Promised times", "Every order carries a promised time; delays raise an alert to staff and a message to the patient."], [CalendarCheck, "Slot capacity", "Capacity per slot and per immediate queue, enforced in the database, never oversold."], [Bell, "Reminders & no-shows", "Reminder before the slot; uncollected orders become no-shows after the grace period and free their stock."], [Landmark, "Credit & schemes", "Hospital credit, employee and scheme patients handled through approved credit, not fake cash entries."]].map(([I, t, d]) => { const Icon = I as typeof Timer; return <div key={String(t)} className="flex flex-col gap-1.5"><Icon size={20} className="text-[#9EE8DC]" aria-hidden /><div className="font-semibold">{String(t)}</div><div className="text-[13.5px] leading-[1.55] text-[#B0C6C2]">{String(d)}</div></div>; })}
            </div>
          </div>
        </section>

        <section aria-labelledby="pf-integration-title" className="border-y border-[var(--s-line)] bg-[var(--s-soft)] py-[clamp(64px,9vw,104px)]">
          <div className={`${wrap} grid grid-cols-1 gap-10 lg:grid-cols-2`}>
            <div className="flex flex-col gap-4"><span className={eyebrow}>Two modes, one deployment</span><h2 id="pf-integration-title" className={h2}>Native in Medoro HMS. Connected to any other HMIS.</h2><p className={lead}>Inside Medoro HMS nothing is configured: Doctor Desk hands over every signed prescription through a transactional outbox. Hospitals on another HMIS connect it with a secured API key.</p>
              <ul className="m-0 list-none space-y-2 p-0 text-[15px]">{["REST: PharmaFlow JSON with the hospital's UHID and prescriber registration number", "FHIR R4: Bundle of Patient, Practitioner and MedicationRequest; MedicationDispense back", "HL7 v2: ORM / RDE messages with PID, ORC and RXE segments", "Every message stored, duplicates ignored, bad messages quarantined with a retry button", "Authorised manual entry of paper prescriptions by a pharmacist, with a verification note"].map((t) => <li key={t} className="flex items-start gap-2"><Plug size={16} className="mt-1 flex-none text-[var(--s-brand)]" aria-hidden />{t}</li>)}</ul>
            </div>
            <div className="flex flex-col gap-4"><span className={eyebrow}>Security &amp; data protection</span><h2 className={h2}>Patient data stays where it belongs</h2>
              <ul className="m-0 list-none space-y-2 p-0 text-[15px]">{["Tenant and hospital isolation on every query; row-level security ready", "Permissions enforced in the service layer: view, operate, billing, helpdesk, override, manage", "Patient pages use unguessable, revocable links; no UHID, phone or address on the page; the TV board shows tokens only", "Hash-chained audit trail and append-only order history; every patient-record access logged", "Official Meta WhatsApp Cloud API with signature verification and STOP opt-outs; SMS and web fallback", "No Aadhaar or ID numbers stored; messages carry the order number and a link, not the medicine list"].map((t) => <li key={t} className="flex items-start gap-2"><Lock size={16} className="mt-1 flex-none text-[var(--s-brand)]" aria-hidden />{t}</li>)}</ul>
            </div>
          </div>
        </section>

        <section aria-labelledby="pf-faq-title" className="py-[clamp(64px,9vw,104px)]">
          <div className={wrap}>
            <div className="mb-8 flex flex-col gap-3"><span className={eyebrow}>Questions hospitals ask</span><h2 id="pf-faq-title" className={h2}>Frequently asked</h2></div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{FAQ.map(([q, a]) => <details key={q} className="rounded-2xl border border-[var(--s-line)] bg-white p-5"><summary className="cursor-pointer text-[16px] font-semibold">{q}</summary><p className="m-0 mt-2 text-[14.5px] leading-[1.6] text-[var(--s-muted)]">{a}</p></details>)}</div>
          </div>
        </section>

        <section aria-labelledby="pf-cta-title" className="site-pan relative overflow-hidden py-[clamp(64px,9vw,104px)] text-center text-white">
          <Aurora dark />
          <div className={`relative ${wrap} flex flex-col items-center gap-6`}>
            <h2 id="pf-cta-title" className="site-display mx-auto m-0 max-w-[20ch] text-[clamp(32px,4.4vw,52px)] text-white">Give your pharmacy counter its queue back.</h2>
            <p className="m-0 max-w-[60ch] text-[16.5px] leading-[1.6] text-[#B0C6C2]">Pilot PharmaFlow in one OPD pharmacy: create the branch, counters and slots in an afternoon, connect WhatsApp, and let the first signed prescription flow through.</p>
            <div className="flex flex-wrap justify-center gap-3.5"><a href={WA_DEMO} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#25D366] px-6 text-[15px] font-semibold text-[#062E29] hover:bg-[#3BE078]">Talk to Medoro on WhatsApp</a><Link href="/hospital" className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 text-[15px] font-semibold text-white hover:bg-white/18">Explore Medoro HMS</Link></div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <WhatsAppFab />
    </div>
  );
}
