"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  CalendarDays,
  Clock3,
  FlaskConical,
  MessageCircle,
  ScanLine,
  ShieldCheck,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";
import { AUTOMATION_SCENARIOS, buildSampleWeek, type AutomationScenarioId, type SampleDay } from "./automation-demo-data";

const SCENARIO_ICONS: Record<AutomationScenarioId, LucideIcon> = {
  booking: Stethoscope,
  queue: Clock3,
  reminders: Bell,
  lab: FlaskConical,
  imaging: ScanLine,
  reports: ShieldCheck,
};

const SAMPLE_SLOTS = ["09:30 AM", "10:30 AM", "11:15 AM", "02:00 PM"];
const SAMPLE_CLINICIANS = ["Clinician A · General medicine", "Clinician B · Orthopaedics"];

type SlotPreview = { clinician: string; day: string; slot: string };

export function HmsAutomationDemo() {
  const [activeScenario, setActiveScenario] = useState<AutomationScenarioId>("booking");
  const [days, setDays] = useState<SampleDay[]>([]);
  const [selectedDay, setSelectedDay] = useState("");
  const [selectedSlot, setSelectedSlot] = useState(SAMPLE_SLOTS[1]);
  const [selectedClinician, setSelectedClinician] = useState(SAMPLE_CLINICIANS[0]);
  const [preview, setPreview] = useState<SlotPreview | null>(null);

  useEffect(() => {
    const sampleDays = buildSampleWeek(new Date());
    setDays(sampleDays);
    setSelectedDay(sampleDays[0].id);
  }, []);

  const scenario = AUTOMATION_SCENARIOS.find((item) => item.id === activeScenario) ?? AUTOMATION_SCENARIOS[0];
  const selectedDayLabel = days.find((day) => day.id === selectedDay);

  function chooseScenario(id: AutomationScenarioId) {
    setActiveScenario(id);
    setPreview(null);
  }

  function previewBooking() {
    if (!selectedDayLabel) return;
    setActiveScenario("booking");
    setPreview({ clinician: selectedClinician, day: `${selectedDayLabel.label} ${selectedDayLabel.month}`, slot: selectedSlot });
  }

  return (
    <div className="grid gap-4 min-[980px]:grid-cols-[230px_minmax(0,1.1fr)_minmax(260px,.9fr)]">
      <nav aria-label="Sample WhatsApp scenarios" className="rounded-2xl border border-[var(--s-line)] bg-white p-3">
        <p className="m-0 px-2 pb-2 text-[12px] font-semibold uppercase tracking-[.08em] text-[var(--s-muted)]">Choose a scenario</p>
        <ul className="m-0 list-none p-0">
          {AUTOMATION_SCENARIOS.map((item) => {
            const Icon = SCENARIO_ICONS[item.id];
            const active = item.id === activeScenario;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseScenario(item.id)}
                  className={`mb-1 flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-3 text-left transition-colors ${active ? "bg-[#E7F2F0] text-[var(--s-brand)]" : "text-[var(--s-ink)] hover:bg-[var(--s-soft)]"}`}
                >
                  <Icon size={18} aria-hidden className="mt-0.5 flex-none" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[14px] font-semibold">{item.label}</span>
                    <span className="text-[12px] leading-[1.4] text-[var(--s-muted)]">{item.description}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <section aria-label={`Sample conversation: ${scenario.label}`} className="overflow-hidden rounded-2xl border border-[#C7D9D3] bg-[#EAF3EE] shadow-[0_20px_50px_-36px_rgba(14,22,20,.55)]">
        <header className="flex items-center gap-3 bg-[#075E54] px-4 py-3 text-white">
          <span className="flex size-9 items-center justify-center rounded-full bg-white/15"><MessageCircle size={18} aria-hidden /></span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[14px] font-semibold">Sample Care Clinic</span>
            <span className="text-[12px] text-white/75">WhatsApp-style preview · sample data</span>
          </span>
          <span className="ml-auto rounded-full border border-white/25 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#B8F2D5]">Demo</span>
        </header>
        <div className="min-h-[330px] space-y-3 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,.62),transparent_40%),linear-gradient(135deg,#eaf3ee,#e2eee8)] p-4">
          {scenario.messages.map((message, index) => {
            const fromClinic = message.sender === "clinic";
            return (
              <div key={`${scenario.id}-${index}`} className={`flex ${fromClinic ? "justify-start" : "justify-end"}`}>
                <p className={`m-0 max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-[1.55] shadow-sm ${fromClinic ? "rounded-tl-sm bg-white text-[#1E302C]" : "rounded-tr-sm bg-[#D9FDD3] text-[#17392C]"}`}>
                  {message.text}
                  <span className="mt-1 block text-right text-[10px] text-[#63756D]">{message.time} · sample</span>
                </p>
              </div>
            );
          })}
          {preview ? (
            <>
              <div className="flex justify-end">
                <p className="m-0 max-w-[88%] rounded-2xl rounded-tr-sm bg-[#D9FDD3] px-3.5 py-2.5 text-[13px] leading-[1.55] text-[#17392C] shadow-sm">
                  I would like to request {preview.day} at {preview.slot} with {preview.clinician}.
                  <span className="mt-1 block text-right text-[10px] text-[#63756D]">now · local preview</span>
                </p>
              </div>
              <div className="flex justify-start">
                <p className="m-0 max-w-[88%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-[13px] leading-[1.55] text-[#1E302C] shadow-sm">
                  Preview only: no message was sent and no appointment was reserved.
                  <span className="mt-1 block text-right text-[10px] text-[#63756D]">now · local preview</span>
                </p>
              </div>
            </>
          ) : null}
        </div>
        <div className="border-t border-[#C7D9D3] bg-white px-4 py-2.5 text-[12px] text-[var(--s-muted)]">
          Sample conversation only. No patient information is collected or sent.
        </div>
      </section>

      <aside className="rounded-2xl border border-[var(--s-line)] bg-white p-4">
        <div className="flex items-center gap-2">
          <CalendarDays size={18} aria-hidden className="text-[var(--s-brand)]" />
          <h3 className="m-0 text-[15px] font-semibold text-[var(--s-ink)]">Sample availability</h3>
        </div>
        <p className="mb-3 mt-1 text-[12px] leading-[1.5] text-[var(--s-muted)]">Select a day and time. These sample slots are not connected to a clinic calendar.</p>
        <fieldset className="m-0 mb-4 border-0 p-0">
          <legend className="mb-2 text-[12px] font-semibold text-[var(--s-ink-2)]">Sample clinician</legend>
          <div className="grid gap-2">
            {SAMPLE_CLINICIANS.map((clinician) => (
              <button
                key={clinician}
                type="button"
                aria-pressed={selectedClinician === clinician}
                onClick={() => { setSelectedClinician(clinician); setPreview(null); }}
                className={`min-h-10 cursor-pointer rounded-lg border px-2 text-left text-[11px] font-semibold transition-colors ${selectedClinician === clinician ? "border-[var(--s-brand)] bg-[#E7F2F0] text-[var(--s-brand)]" : "border-[var(--s-line)] text-[var(--s-ink-2)] hover:border-[var(--s-brand)]"}`}
              >
                {clinician}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 text-[12px] font-semibold text-[var(--s-ink-2)]">Choose a day</legend>
          <div className="grid grid-cols-4 gap-1.5">
            {days.length ? days.map((day) => (
              <button
                key={day.id}
                type="button"
                aria-pressed={selectedDay === day.id}
                onClick={() => { setSelectedDay(day.id); setPreview(null); }}
                className={`min-h-12 cursor-pointer rounded-lg border px-1 text-center text-[11px] font-semibold transition-colors ${selectedDay === day.id ? "border-[var(--s-brand)] bg-[#E7F2F0] text-[var(--s-brand)]" : "border-[var(--s-line)] text-[var(--s-ink-2)] hover:border-[var(--s-brand)]"}`}
              >
                {day.label}
              </button>
            )) : <span className="col-span-4 rounded-lg bg-[var(--s-soft)] px-3 py-2 text-[12px] text-[var(--s-muted)]">Preparing sample dates…</span>}
          </div>
        </fieldset>
        <fieldset className="m-0 mt-4 border-0 p-0">
          <legend className="mb-2 text-[12px] font-semibold text-[var(--s-ink-2)]">Choose a time</legend>
          <div className="grid grid-cols-2 gap-2">
            {SAMPLE_SLOTS.map((slot) => (
              <button
                key={slot}
                type="button"
                aria-pressed={selectedSlot === slot}
                onClick={() => { setSelectedSlot(slot); setPreview(null); }}
                className={`inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-[12px] font-semibold transition-colors ${selectedSlot === slot ? "border-[var(--s-brand)] bg-[#E7F2F0] text-[var(--s-brand)]" : "border-[var(--s-line)] text-[var(--s-ink-2)] hover:border-[var(--s-brand)]"}`}
              >
                <Clock3 size={13} aria-hidden />{slot}
              </button>
            ))}
          </div>
        </fieldset>
        <button
          type="button"
          onClick={previewBooking}
          disabled={!selectedDayLabel}
          className="mt-4 h-11 w-full cursor-pointer rounded-lg bg-[var(--s-brand)] px-3 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--s-brand-ink)] disabled:cursor-wait disabled:opacity-60"
        >
          Preview booking request
        </button>
        <p aria-live="polite" className="mb-0 mt-2 text-[11px] leading-[1.45] text-[var(--s-muted)]">
          {preview ? "Added to the sample chat only. Nothing was sent or booked." : "This control updates the sample chat locally; it does not reserve a real slot."}
        </p>
      </aside>
    </div>
  );
}
