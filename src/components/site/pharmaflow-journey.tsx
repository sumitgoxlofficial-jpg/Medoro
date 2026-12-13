"use client";

import { useState } from "react";
import { ArrowRight, Bell, Check, CheckCheck, CheckCircle2, ClipboardCheck, MessageCircle, Monitor, Pill, Receipt, Smartphone, Stethoscope, Store } from "lucide-react";
import { HospitalWhatsappDp } from "./pharmaflow-graphics";

/**
 * Interactive end-to-end walkthrough of one prescription through PharmaFlow. Runs in the browser with a sample
 * patient (fictional) so visitors can click through every step; the screens mirror the real product screens.
 */
type Step = {
  id: string;
  time: string;
  actor: string;
  title: string;
  what: string;
  screen: "doctor" | "whatsapp" | "booking" | "dashboard" | "counter" | "billing" | "display" | "tracking" | "dispense";
  icon: typeof Pill;
};

const STEPS: Step[] = [
  { id: "sign", time: "10:12", actor: "Dr. Mehta · Medicine OPD", title: "Doctor signs the e-prescription", what: "On Doctor Desk, Dr. Mehta finalises Mrs. Anjali Rao's prescription: Metformin 500 mg, Telmisartan 40 mg and Atorvastatin 10 mg for 30 days. Signing it sends it to the pharmacy automatically; no paper, no walking to a counter.", screen: "doctor", icon: Stethoscope },
  { id: "notify", time: "10:12", actor: "PharmaFlow", title: "Pharmacy receives it in under a second", what: "The signed prescription becomes pharmacy order PF-MAIN-20261213-0042 under New Prescriptions. Mrs. Rao gets a WhatsApp message with a private booking link; the same link is printable at the helpdesk for patients without a phone.", screen: "whatsapp", icon: MessageCircle },
  { id: "book", time: "10:15", actor: "Patient", title: "Patient chooses when to collect", what: "From the link she sees medicine availability (all three in stock) and picks Collect now, Later today, Tomorrow or another day. She has a lab test first, so she books the 12:30 slot. Capacity is enforced per slot: the last seat can never be sold twice.", screen: "booking", icon: Smartphone },
  { id: "queue", time: "11:30", actor: "Scheduler", title: "Order enters the preparation queue early", what: "Sixty minutes before her slot the order moves from Booked to Queued with token C-014 and is assigned to Counter 2, chosen by category, workload and measured service time. Pharmacists see it under Today's Scheduled on the command centre.", screen: "dashboard", icon: ClipboardCheck },
  { id: "verify", time: "11:34", actor: "Pharmacist", title: "Verification with safety alerts", what: "Counter 2 calls the next token. The pharmacist sees her recorded Penicillin allergy, a duplicate-ingredient check and stock per line, confirms quantities and maps each line to a stock item. A critical alert would need an audited override; a question goes back to the doctor as a clarification.", screen: "counter", icon: Store },
  { id: "prepare", time: "11:40", actor: "Pharmacist", title: "Preparation reserves stock FEFO", what: "Start preparation earmarks batches first-expiry-first-out under a row lock, so two orders prepared at the same moment can never claim the same strips. Shortages are recorded and told to the patient, never substituted silently. Mark READY notifies Mrs. Rao: token C-014, Counter 2.", screen: "billing", icon: Pill },
  { id: "pay", time: "11:42", actor: "Billing", title: "Bill raised; patient pays online", what: "The pharmacy bill shows MRP with GST included per line. Mrs. Rao pays ₹1,214.00 from her tracking page through Razorpay; the result is verified server-side and the webhook settles it again idempotently. Cash, UPI, card or approved hospital credit work the same way at the counter.", screen: "tracking", icon: Receipt },
  { id: "display", time: "12:28", actor: "Waiting area", title: "Called on the display and her phone", what: "She arrives at 12:28. The counter calls C-014: the TV board shows the token and Counter 2 and announces it in English and Hindi; her phone vibrates with Please proceed to Counter 2. The board never shows names or medicines.", screen: "display", icon: Monitor },
  { id: "dispense", time: "12:31", actor: "Pharmacist", title: "Identity checked, dispensed, stock deducted", what: "The pharmacist checks the last four digits of her mobile, records counselling notes and confirms dispensing. Only now is stock deducted: the sale, GST invoice, batch ledger, dispense record and her prescription history are written in one transaction, and a second click cannot dispense twice.", screen: "dispense", icon: CheckCircle2 },
];

const SCREEN: Record<Step["screen"], { title: string; body: React.ReactNode }> = {
  doctor: { title: "Doctor Desk · e-Prescription", body: <MockRx /> },
  whatsapp: { title: "WhatsApp · Prescription received", body: <MockChat lines={["City General Hospital: your prescription PF-MAIN-20261213-0042 has reached the pharmacy. Choose when to collect your medicines: medoro.in/pharmacy/book/…", "You: tap link"]} /> },
  booking: { title: "Patient booking page", body: <MockBooking /> },
  dashboard: { title: "Pharmacist command centre", body: <MockDashboard /> },
  counter: { title: "Counter 2 · Verification", body: <MockVerify /> },
  billing: { title: "Order workstation · Preparation", body: <MockPrep /> },
  tracking: { title: "Patient tracking page", body: <MockTracking /> },
  display: { title: "Waiting-area display", body: <MockDisplay /> },
  dispense: { title: "Order workstation · Dispense", body: <MockDispense /> },
};

export function PharmaFlowJourney() {
  const [i, setI] = useState(0);
  const s = STEPS[i];
  const Icon = s.icon;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
        {STEPS.map((st, k) => {
          const I = st.icon;
          const active = k === i;
          return (
            <li key={st.id}>
              <button type="button" onClick={() => setI(k)} aria-current={active ? "step" : undefined} className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${active ? "border-[var(--s-brand)] bg-white shadow-[0_10px_30px_-18px_rgba(11,94,91,.5)]" : "border-[var(--s-line)] bg-white/60 hover:bg-white"}`}>
                <span className={`mt-0.5 flex size-8 flex-none items-center justify-center rounded-lg ${active ? "bg-[var(--s-brand)] text-white" : "bg-[var(--s-soft)] text-[var(--s-brand)]"}`}><I size={16} aria-hidden /></span>
                <span className="min-w-0">
                  <span className="block text-[12px] font-semibold uppercase tracking-wide text-[var(--s-muted)]">{st.time} · {st.actor}</span>
                  <span className="block text-[15px] font-semibold text-[var(--s-ink)]">{k + 1}. {st.title}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-col gap-4">
        <div className="rounded-2xl border border-[var(--s-line)] bg-white p-5">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--s-brand)]"><Icon size={15} aria-hidden /> Step {i + 1} of {STEPS.length}</div>
          <h3 className="m-0 mt-1 text-[22px] font-semibold text-[var(--s-ink)]">{s.title}</h3>
          <p className="m-0 mt-2 text-[15.5px] leading-[1.6] text-[var(--s-muted)]">{s.what}</p>
          <div className="mt-4 flex gap-2">
            <button type="button" disabled={i === 0} onClick={() => setI(i - 1)} className="h-10 rounded-lg border border-[var(--s-line)] px-4 text-[14px] font-medium disabled:opacity-40">Back</button>
            <button type="button" disabled={i === STEPS.length - 1} onClick={() => setI(i + 1)} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--s-brand)] px-4 text-[14px] font-semibold text-white disabled:opacity-40">Next step <ArrowRight size={15} aria-hidden /></button>
          </div>
        </div>
        <div className="site-swap overflow-hidden rounded-2xl border border-[var(--s-line)] bg-[#0c1a1a] shadow-xl">
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2 text-[12.5px] text-[#9EE8DC]"><span className="size-2 animate-pulse rounded-full bg-[#25D366]" /> {SCREEN[s.screen].title} · sample data</div>
          <div className="bg-white p-4 text-[13.5px] text-[var(--s-ink)]">{SCREEN[s.screen].body}</div>
        </div>
        <p className="m-0 text-[12.5px] text-[var(--s-muted)]">Mrs. Anjali Rao, Dr. Mehta and City General Hospital are fictional. The screens are simplified copies of the live PharmaFlow screens; the walkthrough runs in your browser.</p>
      </div>
    </div>
  );
}

const Row = ({ a, b, tone }: { a: string; b: string; tone?: "ok" | "warn" }) => <div className="flex items-center justify-between gap-3 border-b border-[var(--s-line)] py-1.5 last:border-0"><span>{a}</span><span className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${tone === "ok" ? "bg-[#E6F4EC] text-[#1E7F4F]" : tone === "warn" ? "bg-[#FDF2E1] text-[#94570A]" : "bg-[var(--s-soft)] text-[var(--s-muted)]"}`}>{b}</span></div>;

function MockRx() {
  return (<div><div className="text-[12px] text-[var(--s-muted)]">RX-2026-004812 · Anjali Rao · UHID CGH-2026-003214 · Medicine OPD</div><Row a="Metformin 500 mg · 1-0-1 · 30 days · 60 tab" b="prescribed" /><Row a="Telmisartan 40 mg · 1-0-0 · 30 days · 30 tab" b="prescribed" /><Row a="Atorvastatin 10 mg · 0-0-1 · 30 days · 30 tab" b="prescribed" /><div className="mt-3 flex items-center gap-2"><span className="rounded-lg bg-[var(--s-brand)] px-3 py-1.5 text-[13px] font-semibold text-white">Sign &amp; send to pharmacy</span><span className="text-[12px] text-[#1E7F4F]">Allergy check: Penicillin recorded, no conflict</span></div></div>);
}
function MockChat({ lines }: { lines: string[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#DCE5E2] bg-[#EFEAE2]">
      <div className="flex items-center gap-2 bg-[#075E54] px-3 py-2 text-white">
        <HospitalWhatsappDp size={28} />
        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-1 text-[12.5px] font-semibold">
            <span className="truncate">City General Hospital</span>
            <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white">
              <Check size={8} strokeWidth={3} aria-hidden />
            </span>
          </div>
          <div className="text-[10px] text-[#CBEFE8]">Official Business Account</div>
        </div>
      </div>
      <div className="flex flex-col gap-2 p-3">
        {lines.map((l, k) => {
          const out = l.startsWith("You:");
          return (
            <div
              key={k}
              className={`wa-bubble-in relative max-w-[88%] rounded-xl px-3 py-2 text-[12.5px] shadow-2xs ${
                out ? "self-end rounded-tr-none bg-[#D9FDD3]" : "self-start rounded-tl-none bg-white"
              }`}
            >
              <div>{l.replace(/^You: /, "")}</div>
              <div className="mt-0.5 flex items-center justify-end gap-1 text-[9.5px] text-[#667781]">
                <span>10:12</span>
                {out && <CheckCheck size={12} className="text-[#53BDEB]" aria-hidden />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
function MockBooking() {
  return (<div><div className="text-[12px] text-[var(--s-muted)]">City General Hospital · Main OPD Pharmacy · Anjali R.</div><Row a="Metformin 500 mg × 60" b="available" tone="ok" /><Row a="Telmisartan 40 mg × 30" b="available" tone="ok" /><Row a="Atorvastatin 10 mg × 30" b="available" tone="ok" /><div className="mt-3 grid grid-cols-2 gap-2"><span className="rounded-lg bg-[var(--s-brand)] px-3 py-2 text-center text-[13px] font-semibold text-white">Collect now · ~12 min</span><span className="rounded-lg border border-[var(--s-brand)] px-3 py-2 text-center text-[13px] font-semibold text-[var(--s-brand)]">Later today · 12:30 ✓</span><span className="rounded-lg border border-[var(--s-line)] px-3 py-2 text-center text-[13px]">Tomorrow</span><span className="rounded-lg border border-[var(--s-line)] px-3 py-2 text-center text-[13px]">Another day</span></div><div className="mt-2 text-[12px] text-[var(--s-muted)]">Confirm with the last 4 digits of your registered mobile · ••••</div></div>);
}
function MockDashboard() {
  return (<div><div className="mb-2 grid grid-cols-4 gap-1.5 text-center text-[12px]">{[["New", 7], ["Collect now", 11], ["Scheduled", 23], ["Ready", 5]].map(([l, n]) => <div key={String(l)} className="rounded-lg bg-[var(--s-soft)] py-1.5"><div className="text-[18px] font-semibold text-[var(--s-brand)]">{n}</div>{l}</div>)}</div><Row a="C-014 · Anjali R. · 12:30 · Counter 2" b="queued" tone="warn" /><Row a="G-031 · Ramesh K. · now · Counter 1" b="preparing" /><Row a="P-004 · Sunita D. · priority" b="verifying" tone="warn" /><Row a="G-029 · Imran S. · now" b="ready" tone="ok" /></div>);
}
function MockVerify() {
  return (<div><div className="mb-1 rounded-lg bg-[#FBEAE8] px-3 py-1.5 text-[12.5px] text-[#B3261E]">Allergy on record: Penicillin (severe) · no conflict with these lines · source: patient allergy record</div><Row a="Metformin 500 mg → Glycomet 500 (Batch MT-2271, exp 08/2027)" b="verified 60" tone="ok" /><Row a="Telmisartan 40 mg → Telma 40 (Batch TL-0912)" b="verified 30" tone="ok" /><Row a="Atorvastatin 10 mg → Atorva 10 (Batch AT-5520)" b="verified 30" tone="ok" /><div className="mt-2 text-[12px] text-[var(--s-muted)]">Duplicate-ingredient check: none · Controlled schedule: none · Prescription version: v1 (current)</div></div>);
}
function MockPrep() {
  return (<div><Row a="Glycomet 500 · 6 strips reserved FEFO" b="reserved" tone="ok" /><Row a="Telma 40 · 3 strips reserved" b="reserved" tone="ok" /><Row a="Atorva 10 · 3 strips reserved" b="reserved" tone="ok" /><div className="mt-3 flex items-center gap-2"><span className="rounded-lg bg-[#1E7F4F] px-3 py-1.5 text-[13px] font-semibold text-white">Mark READY &amp; notify patient</span><span className="text-[12px] text-[var(--s-muted)]">Bill: ₹1,214.00 incl. GST</span></div></div>);
}
function MockTracking() {
  return (<div className="text-center"><div className="text-[12px] text-[var(--s-muted)]">Main OPD Pharmacy</div><div className="font-mono text-[44px] font-bold leading-none text-[var(--s-brand)]">C-014</div><div className="mt-1 text-[14px] font-medium">Ready for collection · Counter 2 · 12:30</div><div className="mx-auto mt-3 max-w-[260px] rounded-xl border border-[var(--s-line)] p-3 text-left"><div className="flex justify-between"><span>Bill PH-2026-000318</span><b>₹1,214.00</b></div><div className="flex justify-between text-[#1E7F4F]"><span>Paid online</span><span>✓ verified</span></div></div><div className="mt-2 inline-flex items-center gap-1 text-[12px] text-[var(--s-muted)]"><Bell size={12} aria-hidden /> Sound &amp; vibration alerts on</div></div>);
}
function MockDisplay() {
  return (<div className="rounded-xl bg-[#0c1a1a] p-4 text-white"><div className="text-[11px] uppercase tracking-wide opacity-70">Now calling</div><div className="mt-1 flex items-center justify-between rounded-xl bg-[#0B5E5B] px-4 py-3"><span className="font-mono text-[40px] font-bold leading-none">C-014</span><span className="text-right"><span className="block text-[11px] opacity-80">Counter</span><span className="block text-[28px] font-bold leading-none">2</span></span></div><div className="mt-3 text-[11px] uppercase tracking-wide opacity-70">Ready for collection</div><div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[18px] font-bold">{["G-029", "G-030", "P-003"].map((t) => <span key={t} className="rounded-lg bg-white/10 px-2.5 py-1">{t}</span>)}</div></div>);
}
function MockDispense() {
  return (<div><Row a="Identity verified by" b="mobile ••••7821" tone="ok" /><Row a="Counselling" b="after food · recorded" /><Row a="Sale INV/MAIN/26-27/008812 · GST invoice" b="created" tone="ok" /><Row a="Batch MT-2271 −60 · TL-0912 −30 · AT-5520 −30" b="stock deducted" tone="ok" /><Row a="Prescription RX-2026-004812" b="dispensed" tone="ok" /><div className="mt-2 text-[12px] text-[var(--s-muted)]">History: received → booked → queued → verified → preparing → ready → arrived → dispensed · every step with who and when</div></div>);
}
