import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  ClipboardList,
  FlaskConical,
  LockKeyhole,
  MessageCircle,
  ScanLine,
  ShieldCheck,
  Stethoscope,
  Users,
} from "lucide-react";
import { HmsAutomationDemo } from "@/components/site/hms-automation-demo";
import { Aurora, WhiteDecor } from "@/components/site/decor";
import { SiteFooter, SiteHeader, SiteMotion, WhatsAppFab } from "@/components/site/chrome";
import { WA_HMS } from "@/components/site/hms-interactive";

const TITLE = "Hospital & Clinic WhatsApp Automation | Medoro HMS";
const DESCRIPTION =
  "Explore sample WhatsApp-style hospital and clinic journeys for appointments, queues, reminders, lab and imaging requests, and secure report access. The interactive demo uses sample data only.";
const WRAP = "max-w-[1200px] mx-auto px-6 max-[640px]:px-4";
const H2 = "site-display m-0 text-[clamp(34px,4.4vw,56px)] text-[var(--s-ink)]";
const LEAD = "m-0 text-[clamp(17px,1.4vw,19px)] leading-[1.6] text-[var(--s-ink-2)]";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/hospital/automation" },
  openGraph: { type: "website", url: "/hospital/automation", siteName: "Medoro", title: TITLE, description: DESCRIPTION, locale: "en_IN" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

const SCENARIO_CARDS: [typeof Stethoscope, string, string][] = [
  [Stethoscope, "Appointments", "A patient can request a visit and review a preferred time; the clinic still needs to verify and confirm the actual slot."],
  [ClipboardList, "Queue updates", "A sample token-status message shows how a clinic could share a queue update without placing sensitive information in a group chat."],
  [Bell, "Reminders", "A reminder can point patients back to the clinic's approved confirmation or rescheduling process."],
  [FlaskConical, "Blood tests", "A sample lab journey can direct a patient to a collection window set by the laboratory."],
  [ScanLine, "Imaging", "A request can be routed to the imaging team, which confirms the actual schedule and instructions."],
  [LockKeyhole, "Secure reports", "Keep report results out of chat and direct patients to a properly authenticated portal."],
];

const WORKFLOW: [string, string][] = [
  ["Patient starts", "The patient opens the hospital's verified, approved communication channel and chooses a service."],
  ["Intent is clarified", "A guided exchange identifies whether the request is about a visit, queue, reminder, lab, imaging or report access."],
  ["HMS checks the request", "A connected implementation would validate the patient's permissions and current hospital schedule before acting."],
  ["Staff or system confirms", "The responsible department confirms the real slot or status; a sample selection alone is never confirmation."],
  ["Patient gets a safe update", "Only the approved, minimum necessary update is shared; clinical results remain behind authenticated access."],
];

const BENEFITS: [typeof Check, string, string][] = [
  [Users, "Fewer repeated handoffs", "Make common service requests easier to route between reception, OPD, laboratory and imaging teams."],
  [ClipboardList, "A clearer operational trail", "A properly integrated workflow can keep appointment and service status in the hospital system rather than in disconnected chats."],
  [ShieldCheck, "Privacy-conscious by design", "Use approved channels, consent and access controls; keep diagnoses and report contents out of ordinary chat messages."],
];

function SampleDashboard() {
  const metrics = [
    ["OPD requests", "18", "Sample count"],
    ["Queue updates", "07", "Sample count"],
    ["Lab requests", "12", "Sample count"],
    ["Imaging requests", "04", "Sample count"],
  ];

  return (
    <figure className="m-0 overflow-hidden rounded-2xl border border-[var(--s-line)] bg-white shadow-[0_24px_60px_-32px_rgba(14,22,20,.45)]">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--s-line)] bg-[#F4F7F6] px-4 py-3">
        <span className="text-[14px] font-semibold text-[var(--s-ink)]">Medoro HMS · Operations overview</span>
        <span className="rounded-full bg-[#FDF2E1] px-2.5 py-1 text-[11px] font-semibold text-[#94570A]">Illustrative sample data</span>
      </figcaption>
      <div className="grid grid-cols-2 gap-2.5 p-4 min-[640px]:grid-cols-4">
        {metrics.map(([label, value, note]) => (
          <div key={label} className="rounded-xl border border-[var(--s-line)] bg-white p-3">
            <div className="text-[12px] text-[var(--s-muted)]">{label}</div>
            <div className="mt-1 text-[26px] font-semibold leading-none text-[var(--s-ink)]">{value}</div>
            <div className="mt-2 text-[10px] font-medium uppercase tracking-wide text-[var(--s-muted)]">{note}</div>
          </div>
        ))}
      </div>
      <div className="mx-4 mb-4 rounded-xl bg-[#F2F9F8] p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="text-[13px] font-semibold text-[var(--s-ink)]">Sample request flow</span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--s-brand)]"><span className="size-2 rounded-full bg-[#0B8F6A]" />Preview only</span>
        </div>
        <div className="grid gap-2 min-[560px]:grid-cols-3">
          {[
            ["Appointment", "Awaiting clinic review"],
            ["Lab collection", "Sample request"],
            ["Report access", "Portal sign-in required"],
          ].map(([label, status]) => (
            <div key={label} className="flex items-start gap-2 rounded-lg border border-[#D5E7E2] bg-white px-3 py-2.5">
              <Check size={15} aria-hidden className="mt-0.5 flex-none text-[var(--s-brand)]" />
              <span className="flex flex-col gap-0.5">
                <span className="text-[12px] font-semibold text-[var(--s-ink)]">{label}</span>
                <span className="text-[11px] text-[var(--s-muted)]">{status}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
      <p className="m-0 border-t border-[var(--s-line)] px-4 py-3 text-[12px] leading-[1.5] text-[var(--s-muted)]">
        This illustration is not connected to a hospital, patient record, schedule or messaging service.
      </p>
    </figure>
  );
}

export default function HospitalAutomationPage() {
  return (
    <div className="site-root overflow-x-clip bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow">Skip to content</a>
      <SiteHeader />
      <SiteMotion />
      <main id="main">
        <section aria-labelledby="hero-title" className="site-dark relative overflow-hidden bg-[#061412] text-white">
          <Aurora dark />
          <div className={`relative ${WRAP} grid grid-cols-1 items-center gap-10 py-[clamp(64px,9vw,112px)] min-[1000px]:grid-cols-[minmax(0,1fr)_minmax(380px,.9fr)]`}>
            <div className="flex flex-col items-start gap-6">
              <Link href="/hospital" className="text-[13px] font-medium text-[#B5C7C3] underline decoration-white/25 underline-offset-4 hover:text-white">Medoro HMS <span aria-hidden>/</span> Automation</Link>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#8FD3C6]/30 bg-white/[.06] px-3 py-1.5 text-[13px] font-semibold text-[#8FD3C6]">
                <MessageCircle size={15} aria-hidden /> Hospital & clinic automation
              </span>
              <h1 id="hero-title" className="site-display m-0 max-w-[720px] text-[clamp(40px,5.4vw,68px)] leading-[1.04]">
                Give every patient a clearer next step.
              </h1>
              <p className="m-0 max-w-[650px] text-[clamp(17px,1.4vw,19px)] leading-[1.65] text-[#C3D3D0]">
                Explore how appointment requests, queue updates, reminders and service journeys could sit alongside Medoro HMS. This is a sample-data concept preview—not a live WhatsApp service.
              </p>
              <div className="flex flex-wrap gap-3">
                <a href="#demo" className="inline-flex h-12 items-center gap-2 rounded-lg bg-[#5EEAD4] px-5 text-[15px] font-semibold text-[#0E1614] transition-colors hover:bg-white">
                  Explore the interactive preview <ArrowRight size={17} aria-hidden />
                </a>
                <Link href="/hospital" className="inline-flex h-12 items-center rounded-lg border border-white/35 px-5 text-[15px] font-semibold text-white transition-colors hover:border-white">
                  Explore Medoro HMS
                </Link>
              </div>
              <p className="m-0 text-[12px] text-[#9FB5B1]">Demo uses fictional messages and local-only controls. No data is sent, stored or booked.</p>
            </div>
            <div className="relative min-w-0">
              <div aria-hidden className="absolute -inset-4 rounded-[28px] bg-[#14B8A6]/10 blur-2xl" />
              <div className="relative rounded-2xl border border-white/15 bg-white p-4 shadow-[0_40px_80px_-30px_rgba(0,0,0,.7)]">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <span className="text-[13px] font-semibold text-[var(--s-ink)]">HMS service overview</span>
                  <span className="rounded-full bg-[#FDF2E1] px-2.5 py-1 text-[10px] font-semibold text-[#94570A]">Sample dashboard</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ["OPD", "Appointments"],
                    ["Queue", "Token updates"],
                    ["LIS", "Lab requests"],
                    ["RIS", "Imaging requests"],
                  ].map(([value, label]) => (
                    <div key={value} className="rounded-xl border border-[var(--s-line)] bg-[#F8FAF9] p-3">
                      <span className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--s-brand)]">{value}</span>
                      <span className="mt-1 block text-[13px] font-semibold text-[var(--s-ink)]">{label}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 rounded-xl bg-[#F2F9F8] p-3 text-[12px] leading-[1.5] text-[var(--s-ink-2)]">
                  Illustrative screen only. It does not show live patient or hospital data.
                </div>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="availability-title" className={`relative isolate ${WRAP} grid grid-cols-1 gap-6 py-[clamp(48px,7vw,80px)] min-[900px]:grid-cols-[.8fr_1.2fr] min-[900px]:items-center`}>
          <WhiteDecor v={1} />
          <div className="relative flex flex-col gap-4">
            <span className="text-[14px] font-semibold text-[var(--s-brand)]">Availability & booking</span>
            <h2 id="availability-title" className={H2}>Availability should come from the hospital schedule.</h2>
            <p className={LEAD}>A real booking must check the clinic’s configured calendar and be confirmed by its authorized workflow. The sample calendar below is for interaction preview only; it does not query HMS availability or reserve a slot.</p>
          </div>
          <div className="rounded-2xl border border-[#D5E7E2] bg-[#F2F9F8] p-5">
            <div className="flex items-start gap-3">
              <CalendarDays size={20} aria-hidden className="mt-0.5 flex-none text-[var(--s-brand)]" />
              <div>
                <h3 className="m-0 text-[16px] font-semibold text-[var(--s-ink)]">No invented availability</h3>
                <p className="mb-0 mt-1 text-[14px] leading-[1.55] text-[var(--s-ink-2)]">Only a connected, configured implementation can show real clinic slots. Staff and the hospital’s schedule remain authoritative.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="demo" aria-labelledby="demo-title" className="border-y border-[var(--s-line)] bg-[var(--s-soft)]">
          <div className={`${WRAP} flex flex-col gap-8 py-[clamp(56px,8vw,104px)]`}>
            <div className="flex max-w-[780px] flex-col gap-4">
              <span className="text-[14px] font-semibold text-[var(--s-brand)]">Try a sample conversation</span>
              <h2 id="demo-title" className={H2}>Six patient journeys. One clearly labeled demo.</h2>
              <p className={LEAD}>Explore six local-only flows with interactive sample replies. Restart, advance one step at a time, or let the preview play automatically; nothing is sent to a clinic or hospital system.</p>
            </div>
            <div className="rounded-2xl border border-[#E6C57C] bg-[#FFF9E9] px-4 py-3 text-[13px] leading-[1.5] text-[#684B12]">
              <strong>Sample data only.</strong> No message is sent, no appointment is booked, no patient data is used, and no hospital system or WhatsApp account is contacted.
            </div>
            <HmsAutomationDemo />
          </div>
        </section>

        <section aria-labelledby="features-title" className={`${WRAP} flex flex-col gap-9 py-[clamp(64px,9vw,112px)]`}>
          <div className="flex max-w-[780px] flex-col gap-4">
            <span className="text-[14px] font-semibold text-[var(--s-brand)]">Designed around HMS workflows</span>
            <h2 id="features-title" className={H2}>Keep service requests close to hospital operations.</h2>
            <p className={LEAD}>These are the journeys the concept explores; actual availability, messaging and patient actions depend on product integration and hospital configuration.</p>
          </div>
          <ul className="m-0 grid list-none gap-4 p-0 min-[700px]:grid-cols-2 min-[1100px]:grid-cols-3">
            {SCENARIO_CARDS.map(([Icon, title, description]) => (
              <li key={title} className="flex flex-col gap-3 rounded-2xl border border-[var(--s-line)] bg-white p-5">
                <span className="flex size-11 items-center justify-center rounded-xl bg-[var(--s-brand-tint)] text-[var(--s-brand)]"><Icon size={21} aria-hidden /></span>
                <h3 className="m-0 text-[18px] font-semibold text-[var(--s-ink)]">{title}</h3>
                <p className="m-0 text-[14.5px] leading-[1.6] text-[var(--s-ink-2)]">{description}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="dashboard-title" className="border-y border-[var(--s-line)] bg-[#F8FAF9]">
          <div className={`${WRAP} grid grid-cols-1 items-center gap-10 py-[clamp(64px,9vw,112px)] min-[1000px]:grid-cols-[.85fr_1.15fr]`}>
            <div className="flex flex-col gap-4">
              <span className="text-[14px] font-semibold text-[var(--s-brand)]">HMS dashboard</span>
              <h2 id="dashboard-title" className={H2}>Keep the hospital team in control.</h2>
              <p className={LEAD}>A connected workflow belongs inside the hospital’s operational system. This dashboard illustration uses made-up counts and is not connected to a live HMS workspace.</p>
              <Link href="/hospital" className="inline-flex items-center gap-2 self-start text-[15px] font-semibold text-[var(--s-brand)] underline underline-offset-4">
                See the Medoro HMS platform <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
            <SampleDashboard />
          </div>
        </section>

        <section aria-labelledby="workflow-title" className="site-dark relative overflow-hidden bg-[var(--s-dark)] text-white">
          <Aurora dark />
          <div className={`relative ${WRAP} flex flex-col gap-10 py-[clamp(64px,9vw,112px)]`}>
            <div className="flex max-w-[760px] flex-col gap-4">
              <span className="text-[14px] font-semibold text-[#8FD3C6]">A five-step connected workflow</span>
              <h2 id="workflow-title" className="site-display m-0 text-[clamp(34px,4.4vw,56px)]">A concept for a safer handoff.</h2>
              <p className="m-0 text-[17px] leading-[1.6] text-[#C3D3D0]">This describes an intended integration pattern, not a feature currently available over WhatsApp in Medoro HMS.</p>
            </div>
            <ol className="m-0 grid list-none gap-x-6 gap-y-7 p-0 min-[700px]:grid-cols-2 min-[1100px]:grid-cols-5">
              {WORKFLOW.map(([title, description], index) => (
                <li key={title} className="flex flex-col gap-3 border-t-2 border-[#14B8A6] pt-4">
                  <span className="font-mono text-[13px] text-[#8FD3C6]">{String(index + 1).padStart(2, "0")}</span>
                  <h3 className="m-0 text-[17px] font-semibold">{title}</h3>
                  <p className="m-0 text-[13.5px] leading-[1.55] text-[#B5C7C3]">{description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="benefits-title" className={`${WRAP} flex flex-col gap-9 py-[clamp(64px,9vw,112px)]`}>
          <div className="flex max-w-[760px] flex-col gap-4">
            <span className="text-[14px] font-semibold text-[var(--s-brand)]">What good automation should do</span>
            <h2 id="benefits-title" className={H2}>Support staff. Protect patient context.</h2>
          </div>
          <ul className="m-0 grid list-none gap-5 p-0 min-[700px]:grid-cols-3">
            {BENEFITS.map(([Icon, title, description]) => (
              <li key={title} className="flex flex-col gap-3 border-t-2 border-[var(--s-brand)] pt-5">
                <Icon size={21} aria-hidden className="text-[var(--s-brand)]" />
                <h3 className="m-0 text-[18px] font-semibold text-[var(--s-ink)]">{title}</h3>
                <p className="m-0 text-[14.5px] leading-[1.6] text-[var(--s-ink-2)]">{description}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="cta-title" className={`${WRAP} pb-[clamp(64px,9vw,112px)]`}>
          <div className="site-dark relative overflow-hidden rounded-2xl bg-[var(--s-dark)] p-[clamp(28px,5vw,64px)] text-center text-white">
            <Aurora dark />
            <div className="relative mx-auto flex max-w-[760px] flex-col items-center gap-5">
              <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#8FD3C6]"><ShieldCheck size={16} aria-hidden />Built around your hospital’s real workflows</span>
              <h2 id="cta-title" className="site-display m-0 text-[clamp(30px,3.8vw,48px)]">Explore Medoro HMS with your team.</h2>
              <p className="m-0 text-[16px] leading-[1.6] text-[#C3D3D0]">Discuss the current HMS capabilities, the notification boundary and what an official WhatsApp Business Platform integration would require.</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link href="/hospital" className="inline-flex h-12 items-center gap-2 rounded-lg bg-white px-5 text-[15px] font-semibold text-[var(--s-ink)]">
                  Explore Medoro HMS <ArrowRight size={17} aria-hidden />
                </Link>
                <a href={WA_HMS} className="inline-flex h-12 items-center gap-2 rounded-lg border border-white/35 px-5 text-[15px] font-semibold text-white">
                  <MessageCircle size={17} aria-hidden /> Request an HMS walkthrough
                </a>
              </div>
              <p className="m-0 text-[12px] text-[#9FB5B1]">The WhatsApp link opens Medoro’s existing HMS demo contact; it does not activate hospital messaging.</p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <WhatsAppFab />
    </div>
  );
}
