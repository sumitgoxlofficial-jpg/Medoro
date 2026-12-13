"use client";

import { useState } from "react";
import {
  Activity,
  ArrowRight,
  Bell,
  Calendar,
  Check,
  CheckCheck,
  Clock,
  FileCheck2,
  FlaskConical,
  Hospital,
  Lock,
  MessageCircle,
  Scan,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import {
  ADMIN_DASHBOARD_SAMPLE,
  DEFAULT_BOOKING_WEEK,
  DIAGNOSTIC_AVAILABILITY,
  DOCTOR_CATALOG,
} from "./automation-demo-data";
import { HmsAutomationDemo } from "./hms-automation-demo";
import {
  AdminAnalyticsGraphic,
  HeroSignalBridgeArt,
  LiveArchitectureGraphic,
} from "./hms-automation-graphics";

export function AutomationHeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[650px]">
      <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[minmax(0,268px)_auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,256px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,275px)_auto_minmax(0,1fr)]">
        {/* Realistic Hero Smartphone */}
        <div className="site-up site-bob mx-auto w-full max-w-[285px] rounded-[28px] bg-[#101917] p-[7px] shadow-[0_28px_64px_-18px_rgba(0,0,0,0.65)] ring-1 ring-white/15 sm:rounded-[34px] sm:p-[9px]">
          <div className="overflow-hidden rounded-[22px] bg-[#EFEAE2] text-[#111B21] sm:rounded-[26px]">
            {/* WhatsApp Header */}
            <div className="flex items-center justify-between bg-[#075E54] px-3 py-2.5 text-white">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[12px] font-bold text-[#075E54]">
                  M
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-[12.5px] font-semibold">Medoro City Hospital</span>
                    <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white">
                      <Check size={8} strokeWidth={3} aria-hidden />
                    </span>
                  </div>
                  <p className="m-0 text-[10px] text-[#BEE6DF]">online</p>
                </div>
              </div>
              <Lock size={12} className="opacity-80" aria-hidden />
            </div>

            {/* Hero Messages */}
            <div
              className="space-y-2 p-2.5 text-[11px]"
              style={{
                backgroundColor: "#EFEAE2",
                backgroundImage:
                  "url(\"data:image/svg+xml,%3Csvg width='72' height='72' viewBox='0 0 72 72' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%230B5E5B' stroke-opacity='0.065' stroke-width='1.2'%3E%3Cpath d='M16 12v6M13 15h6M54 18a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM54 48v8M50 52h8'/%3E%3C/g%3E%3C/svg%3E\")",
              }}
            >
              <div className="site-swap relative rounded-xl rounded-tl-none bg-white p-2.5 shadow-2xs">
                <div className="flex items-center justify-between gap-1 text-[10.5px] font-semibold text-[#0B5E5B]">
                  <span>Appointment Confirmed</span>
                  <span className="rounded bg-[#E7F2F0] px-1.5 py-0.5 font-mono text-[9.5px]">Queue A-012</span>
                </div>
                <p className="mt-1 mb-0 font-semibold text-[#0E1614]">Dr. Ananya Sharma · Cardiology</p>
                <p className="m-0 text-[#556260]">15 Dec 2026 · 10:30 AM · MED-20261215-001</p>
                <div className="mt-1 flex justify-end text-[9px] text-[#667781]">10:15 AM</div>
              </div>

              <div className="site-swap rounded-xl rounded-tl-none bg-white p-2.5 shadow-2xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#0B5E5B]">
                  <FlaskConical size={12} aria-hidden /> Diagnostic Slot Locked
                </div>
                <p className="mt-0.5 mb-0 text-[#36403E]">CBC · 09:00 AM · Ref LAB-20261215-024</p>
              </div>

              <div className="site-swap ml-auto w-fit rounded-xl rounded-tr-none bg-[#D9FDD3] px-2.5 py-1.5 shadow-2xs">
                <span>View Report · LAB-20261215-024</span>
                <span className="ml-1.5 inline-flex align-middle text-[#53BDEB]">
                  <CheckCheck size={12} aria-hidden />
                </span>
              </div>

              <div className="site-swap rounded-xl rounded-tl-none bg-white p-2.5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#0E1614]">Report Ready ✓</span>
                  <span className="rounded bg-[#0B5E5B] px-1.5 py-0.5 text-[9.5px] font-semibold text-white">
                    Protected Link
                  </span>
                </div>
                <p className="mt-0.5 mb-0 text-[10.5px] text-[#556260]">Verify OTP to unlock CBC PDF</p>
              </div>
            </div>

            {/* Hero Mini WhatsApp Composer Bar */}
            <div className="flex items-center gap-1.5 px-2 pb-2 pt-1" style={{ backgroundColor: "#EFEAE2" }} aria-hidden>
              <div className="flex h-7 flex-1 items-center rounded-full bg-white px-2.5 text-[10px] text-[#667781] shadow-2xs">
                Message
              </div>
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#00A884] text-white shadow-xs">
                <Check size={11} />
              </div>
            </div>
          </div>
        </div>

        {/* Animated SVG Data Flow Bridge */}
        <HeroSignalBridgeArt />

        {/* Connected Medoro HMS Live Sync Card */}
        <div className="site-up min-w-0 space-y-3" style={{ ["--d" as string]: 1 }}>
          <div className="rounded-2xl border border-white/15 bg-[#0F2C2A]/95 p-4 text-white shadow-2xl backdrop-blur-xs">
            <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
              <div className="flex items-center gap-2 text-[12.5px] font-semibold">
                <Hospital size={15} className="text-[#8FD3C6]" aria-hidden />
                Medoro HMS Core
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#134E4A] px-2 py-0.5 font-mono text-[10px] text-[#8FD3C6]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#25D366]" /> SYNCED
              </span>
            </div>

            <div className="mt-3 space-y-2.5 text-[12px]">
              <div className="rounded-xl bg-white/7 p-2.5">
                <div className="flex items-center justify-between text-[11px] text-[#9EE8DC]">
                  <span>Doctor Schedule</span>
                  <span>10:30 AM Locked</span>
                </div>
                <div className="mt-0.5 font-semibold">Dr. Ananya Sharma · Cardiology</div>
              </div>

              <div className="rounded-xl bg-white/7 p-2.5">
                <div className="flex items-center justify-between text-[11px] text-[#9EE8DC]">
                  <span>Live OPD Queue</span>
                  <span>3 Ahead · ~25m</span>
                </div>
                <div className="mt-0.5 flex items-baseline justify-between">
                  <span className="font-semibold">Now Serving: A-009</span>
                  <span className="font-mono text-[#7CE5D5]">Token A-012</span>
                </div>
              </div>

              <div className="rounded-xl bg-white/7 p-2.5">
                <div className="flex items-center justify-between text-[11px] text-[#9EE8DC]">
                  <span>Diagnostics LIS / RIS</span>
                  <span>Report Signed</span>
                </div>
                <div className="mt-0.5 font-semibold">CBC + MRI Slot · LAB-20261215-024</div>
              </div>
            </div>
          </div>

          <div className="site-chip flex items-center justify-between rounded-xl border border-[#25D366]/30 bg-[#0A2622]/95 px-3.5 py-2 text-[11.5px] text-[#BFF5EA] shadow-lg">
            <span>Webhook Latency</span>
            <span className="font-mono font-semibold text-[#25D366]">&lt; 120ms · HMAC ✓</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AutomationExperienceShell() {
  const [bookedSlots, setBookedSlots] = useState<string[]>(["doc-ananya:2026-12-15:11:30 AM"]);
  const [recentBookingBanner, setRecentBookingBanner] = useState<string | null>(null);

  function handleLockSlot(slotKey: string, label: string) {
    setBookedSlots((prev) => (prev.includes(slotKey) ? prev : [...prev, slotKey]));
    setRecentBookingBanner(label);
  }

  return (
    <div className="space-y-16">
      <section aria-labelledby="whatsapp-demo-title">
        <div className="mb-8 flex flex-col gap-3 max-w-[780px]">
          <span className="text-[13px] font-semibold tracking-wider text-[#0B5E5B] uppercase">
            Interactive WhatsApp Patient Experience
          </span>
          <h2 id="whatsapp-demo-title" className="site-display m-0 text-[clamp(30px,4vw,46px)] text-[#0E1614]">
            Try the real WhatsApp hospital journey directly on your screen.
          </h2>
          <p className="m-0 text-[16.5px] leading-[1.6] text-[#556260]">
            Select any scenario below or tap buttons inside the phone. Every booking, token update and report trigger flows through synchronized Medoro HMS APIs with real slot locking.
          </p>
        </div>

        <HmsAutomationDemo onSlotLocked={handleLockSlot} externalBookedKeys={bookedSlots} />
      </section>

      <LiveAvailabilityShowcase
        bookedSlots={bookedSlots}
        recentBanner={recentBookingBanner}
        onBookSlot={handleLockSlot}
      />
    </div>
  );
}

export function LiveAvailabilityShowcase({
  bookedSlots,
  recentBanner,
  onBookSlot,
}: {
  bookedSlots: string[];
  recentBanner: string | null;
  onBookSlot: (slotKey: string, label: string) => void;
}) {
  const days = DEFAULT_BOOKING_WEEK;
  const [tab, setTab] = useState<"doctors" | "diagnostics">("doctors");
  const [selectedDay, setSelectedDay] = useState(days[0]);
  const [diagnosticBookings, setDiagnosticBookings] = useState<Record<string, number>>({});

  return (
    <section
      id="availability"
      aria-labelledby="availability-title"
      className="scroll-mt-24 rounded-2xl border border-[#DCE5E2] bg-[#F7FAF9] p-4 sm:rounded-3xl sm:p-10"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDE6E3] pb-6">
        <div className="max-w-[680px]">
          <span className="text-[13px] font-semibold tracking-wider text-[#0B5E5B] uppercase">
            Live Hospital Availability Sync
          </span>
          <h2 id="availability-title" className="site-display mt-2 mb-2 text-[clamp(28px,3.6vw,40px)] text-[#0E1614]">
            Real-time doctor schedules &amp; diagnostic slot capacity.
          </h2>
          <p className="m-0 text-[15.5px] text-[#556260]">
            Click any open slot below to reserve it. Confirmed slots become unavailable immediately across both this roster and the WhatsApp bot.
          </p>
        </div>

        <div className="flex rounded-xl border border-[#D4E0DC] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab("doctors")}
            className={`rounded-lg px-4 py-2 text-[13.5px] font-semibold transition-colors ${
              tab === "doctors" ? "bg-[#0B5E5B] text-white" : "text-[#36403E] hover:text-[#0B5E5B]"
            }`}
          >
            Doctor Availability
          </button>
          <button
            type="button"
            onClick={() => setTab("diagnostics")}
            className={`rounded-lg px-4 py-2 text-[13.5px] font-semibold transition-colors ${
              tab === "diagnostics" ? "bg-[#0B5E5B] text-white" : "text-[#36403E] hover:text-[#0B5E5B]"
            }`}
          >
            Diagnostic Availability
          </button>
        </div>
      </div>

      {/* Calendar Date Strip */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <span className="mr-1 inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-[#36403E]">
            <Calendar size={15} className="text-[#0B5E5B]" aria-hidden /> Date:
          </span>
          {days.map((d) => {
            const active = d.id === selectedDay.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDay(d)}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-left transition-all ${
                  active
                    ? "border-[#0B5E5B] bg-[#0B5E5B] text-white shadow-xs"
                    : "border-[#D7E1DE] bg-white text-[#36403E] hover:border-[#0B5E5B]"
                }`}
              >
                <div className={`text-[10.5px] uppercase ${active ? "text-[#B6ECE3]" : "text-[#556260]"}`}>
                  {d.weekday}
                </div>
                <div className="text-[13px] font-semibold">
                  {d.dayNumber} {d.month}
                </div>
              </button>
            );
          })}
        </div>

        {recentBanner && (
          <div className="inline-flex items-center gap-2 rounded-full border border-[#B5DDD6] bg-[#E7F2F0] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#084744]">
            <Check size={14} aria-hidden /> Locked: {recentBanner}
          </div>
        )}
      </div>

      {tab === "doctors" ? (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {DOCTOR_CATALOG.slice(0, 4).map((doc) => {
            const initials = doc.name
              .replace(/^Dr\.\s+/, "")
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2);
            const openCount = doc.slots.filter(
              (s) => !bookedSlots.includes(`${doc.id}:${selectedDay.isoDate}:${s}`),
            ).length;

            return (
              <div key={doc.id} className="site-lift rounded-2xl border border-[#DCE5E2] bg-white p-4 shadow-2xs sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#E7F2F0] text-[15px] font-bold text-[#0B5E5B]">
                      {initials}
                    </div>
                    <div>
                      <h3 className="m-0 text-[16.5px] font-semibold text-[#0E1614]">{doc.name}</h3>
                      <p className="m-0 text-[13px] font-medium text-[#0B5E5B]">{doc.department}</p>
                      <p className="m-0 text-[12px] text-[#556260]">
                        {doc.qualification} · {doc.consultationMinutes} min slot · {doc.roomNo}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#F1F6F5] px-2.5 py-1 text-[11.5px] font-semibold text-[#084744]">
                    {openCount} open
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {doc.slots.map((slot) => {
                    const key = `${doc.id}:${selectedDay.isoDate}:${slot}`;
                    const isBooked = bookedSlots.includes(key);
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={isBooked}
                        onClick={() => onBookSlot(key, `${doc.name} (${selectedDay.dayNumber} ${selectedDay.month} · ${slot})`)}
                        className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold transition-all ${
                          isBooked
                            ? "cursor-not-allowed border-[#E5E8E7] bg-[#F4F6F5] text-[#8A9794] line-through"
                            : "border-[#C7DFDA] bg-[#F8FCFB] text-[#084744] hover:border-[#0B5E5B] hover:bg-[#0B5E5B] hover:text-white"
                        }`}
                      >
                        {slot} {isBooked ? "· Booked" : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {DIAGNOSTIC_AVAILABILITY.map((diag) => (
            <div key={diag.id} className="flex flex-col justify-between rounded-2xl border border-[#DCE5E2] bg-white p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[#E7F2F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#084744]">
                    {diag.department}
                  </span>
                  <span className="text-[11.5px] text-[#556260]">{diag.tat}</span>
                </div>
                <h3 className="mt-3 mb-1 text-[17px] font-semibold text-[#0E1614]">{diag.name}</h3>
                <p className="m-0 text-[12.5px] text-[#556260]">{diag.centre}</p>
                <p className="mt-2 mb-4 text-[12px] text-[#36403E]">{diag.prepNote}</p>
              </div>

              <div className="space-y-2 border-t border-[#EBF0EE] pt-3">
                {diag.slots.map((slot) => {
                  const key = `${diag.id}:${selectedDay.isoDate}:${slot.time}`;
                  const extra = diagnosticBookings[key] ?? 0;
                  const used = Math.min(slot.capacity, slot.booked + extra);
                  const full = used >= slot.capacity;
                  return (
                    <div key={slot.time} className="flex items-center justify-between gap-2 rounded-lg bg-[#F7FAF9] px-3 py-2 text-[12.5px]">
                      <div>
                        <span className="font-semibold text-[#0E1614]">{slot.time}</span>
                        <span className="ml-2 text-[11.5px] text-[#556260]">
                          {slot.capacity - used} of {slot.capacity} left
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={full}
                        onClick={() => {
                          setDiagnosticBookings((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
                          onBookSlot(key, `${diag.name} · ${slot.time}`);
                        }}
                        className={`rounded-md px-2.5 py-1 text-[11.5px] font-semibold ${
                          full
                            ? "cursor-not-allowed bg-[#E5EAE8] text-[#7D8A87]"
                            : "bg-[#0B5E5B] text-white hover:bg-[#084744]"
                        }`}
                      >
                        {full ? "Full" : "Reserve"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE5E2] bg-white px-4 py-3 text-[12.5px] text-[#556260]">
        <span className="flex items-center gap-2">
          <ShieldCheck size={16} className="text-[#0B5E5B]" aria-hidden />
          In production, slots execute atomic PostgreSQL transaction locks against DoctorSchedule &amp; OpdAppointment with UTC/IST consistency.
        </span>
        <span className="font-semibold text-[#084744]">Concurrency-safe slot engine</span>
      </div>
    </section>
  );
}

export function HmsAdminDashboardPreview() {
  const [moduleTab, setModuleTab] = useState<"appointments" | "diagnostics" | "whatsapp" | "queue">("appointments");

  return (
    <div className="rounded-3xl border border-[#D4E0DC] bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E7ECEA] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F2F0] px-3 py-1 text-[11.5px] font-semibold text-[#084744]">
            Medoro HMS Command Preview · Sample Hospital Metrics
          </span>
          <h3 className="mt-2 mb-0 text-[22px] font-semibold text-[#0E1614]">
            Unified Hospital Administration &amp; Automation Console
          </h3>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#DCE5E2] bg-[#F5F7F6] p-1">
          {[
            ["appointments", "Appointments"],
            ["diagnostics", "Diagnostics"],
            ["whatsapp", "WhatsApp Engine"],
            ["queue", "Live Queues"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setModuleTab(id as typeof moduleTab)}
              className={`rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all ${
                moduleTab === id ? "bg-white text-[#0B5E5B] shadow-2xs" : "text-[#556260] hover:text-[#0E1614]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6">
        <AdminAnalyticsGraphic />
      </div>

      {moduleTab === "appointments" && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {[
              ["Total Appointments", ADMIN_DASHBOARD_SAMPLE.appointments.total],
              ["Today’s OPD", ADMIN_DASHBOARD_SAMPLE.appointments.today],
              ["Confirmed", ADMIN_DASHBOARD_SAMPLE.appointments.confirmed],
              ["Pending", ADMIN_DASHBOARD_SAMPLE.appointments.pending],
              ["Cancelled", ADMIN_DASHBOARD_SAMPLE.appointments.cancelled],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-2xl border border-[#E5ECEA] bg-[#F9FBFA] p-4">
                <div className="text-[12px] text-[#556260]">{label}</div>
                <div className="site-num mt-1 text-[28px] font-bold text-[#0E1614]">{val}</div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E5ECEA]">
            <table className="w-full border-collapse text-left text-[13.5px]">
              <thead>
                <tr className="bg-[#F5F7F6] text-[#556260]">
                  <th className="px-4 py-3 font-semibold">Clinician</th>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold">WhatsApp Booked</th>
                  <th className="px-4 py-3 font-semibold">Checked In</th>
                  <th className="px-4 py-3 font-semibold">Next Available Slot</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF3F2]">
                {ADMIN_DASHBOARD_SAMPLE.appointments.byDoctor.map((d) => (
                  <tr key={d.doctor}>
                    <td className="px-4 py-3 font-semibold text-[#0E1614]">{d.doctor}</td>
                    <td className="px-4 py-3 text-[#556260]">{d.dept}</td>
                    <td className="site-num px-4 py-3 font-semibold text-[#0B5E5B]">{d.booked}</td>
                    <td className="site-num px-4 py-3">{d.checkedIn}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-[#E7F2F0] px-2.5 py-1 text-[12px] font-semibold text-[#084744]">
                        {d.nextSlot}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {moduleTab === "diagnostics" && (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ["Total Test Bookings", ADMIN_DASHBOARD_SAMPLE.diagnostics.total, FlaskConical],
            ["Blood Tests / Pathology", ADMIN_DASHBOARD_SAMPLE.diagnostics.bloodTests, Activity],
            ["Radiology (MRI / X-Ray / CT)", ADMIN_DASHBOARD_SAMPLE.diagnostics.radiology, Scan],
            ["Pending Collection", ADMIN_DASHBOARD_SAMPLE.diagnostics.pending, Clock],
            ["Completed Studies", ADMIN_DASHBOARD_SAMPLE.diagnostics.completed, Check],
            ["Reports Pending Sign-off", ADMIN_DASHBOARD_SAMPLE.diagnostics.reportsPending, FileCheck2],
            ["Reports Delivered via WA", ADMIN_DASHBOARD_SAMPLE.diagnostics.reportsDelivered, ShieldCheck],
          ].map(([label, val, Icon]) => {
            const Ico = Icon as typeof FlaskConical;
            return (
              <div key={String(label)} className="rounded-2xl border border-[#E5ECEA] bg-[#F9FBFA] p-4">
                <div className="flex items-center justify-between text-[#556260]">
                  <span className="text-[12px]">{String(label)}</span>
                  <Ico size={15} className="text-[#0B5E5B]" aria-hidden />
                </div>
                <div className="site-num mt-1.5 text-[28px] font-bold text-[#0E1614]">{String(val)}</div>
              </div>
            );
          })}
        </div>
      )}

      {moduleTab === "whatsapp" && (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ["Messages Sent", ADMIN_DASHBOARD_SAMPLE.whatsapp.sent],
            ["Messages Delivered", ADMIN_DASHBOARD_SAMPLE.whatsapp.delivered],
            ["OPD Confirmations", ADMIN_DASHBOARD_SAMPLE.whatsapp.aptConfirmations],
            ["Reminder Notifications", ADMIN_DASHBOARD_SAMPLE.whatsapp.remindersSent],
            ["Diagnostic Confirmations", ADMIN_DASHBOARD_SAMPLE.whatsapp.diagnosticConfirmations],
            ["Encrypted Report Links", ADMIN_DASHBOARD_SAMPLE.whatsapp.reportsDelivered],
            ["Failed Message Alerts", ADMIN_DASHBOARD_SAMPLE.whatsapp.failedAlerts],
          ].map(([label, val]) => (
            <div key={String(label)} className="rounded-2xl border border-[#E5ECEA] bg-[#F9FBFA] p-4">
              <div className="flex items-center justify-between text-[12px] text-[#556260]">
                <span>{String(label)}</span>
                <MessageCircle size={14} className="text-[#0B5E5B]" aria-hidden />
              </div>
              <div className="site-num mt-1.5 text-[28px] font-bold text-[#0E1614]">{val}</div>
            </div>
          ))}
        </div>
      )}

      {moduleTab === "queue" && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {ADMIN_DASHBOARD_SAMPLE.queue.map((q) => (
            <div key={q.dept} className="rounded-2xl border border-[#E5ECEA] bg-[#F9FBFA] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[15px] font-semibold text-[#0E1614]">{q.dept}</span>
                <span className="rounded-full bg-[#E7F2F0] px-2.5 py-0.5 font-mono text-[12px] font-semibold text-[#084744]">
                  Now Serving: {q.currentToken}
                </span>
              </div>
              <p className="mt-1 mb-3 text-[13px] text-[#556260]">{q.doctor}</p>
              <div className="flex items-center justify-between border-t border-[#E5ECEA] pt-3 text-[13px]">
                <span>
                  Waiting: <strong className="text-[#0E1614]">{q.waiting} patients</strong>
                </span>
                <span>
                  Avg Wait: <strong className="text-[#0B5E5B]">{q.avgWaitMin} mins</strong>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Patient opens WhatsApp",
    desc: "No app download, password or portal registration required.",
    Icon: MessageCircle,
  },
  {
    step: "02",
    title: "Chooses OPD or Diagnostic test",
    desc: "Picks department, specialist, blood test or MRI/X-Ray modality.",
    Icon: Stethoscope,
  },
  {
    step: "03",
    title: "Medoro checks live availability",
    desc: "Queries authoritative DoctorSchedule and LIS/RIS slot capacity in real time.",
    Icon: Calendar,
  },
  {
    step: "04",
    title: "Booking & queue token issued",
    desc: "Generates Booking ID and live token (e.g. A-012) with atomic lock.",
    Icon: CheckCheck,
  },
  {
    step: "05",
    title: "Reminders, queues & reports",
    desc: "Automates 24h/2h alerts, live waiting updates and expiring report links.",
    Icon: Bell,
  },
] as const;

export function AutomationWorkflowSteps() {
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-5">
        {WORKFLOW_STEPS.map((w, i) => {
          const Icon = w.Icon;
          return (
            <div
              key={w.step}
              data-reveal
              style={{ ["--d" as string]: i }}
              className="relative flex flex-col justify-between rounded-2xl border border-white/15 bg-white/6 p-5 text-white transition-transform duration-300 hover:-translate-y-0.5"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] font-semibold text-[#8FD3C6]">STEP {w.step}</span>
                  <Icon size={17} className="text-[#8FD3C6]" aria-hidden />
                </div>
                <h3 className="mt-3 mb-2 text-[17px] font-semibold leading-snug">{w.title}</h3>
                <p className="m-0 text-[13.5px] leading-relaxed text-[#B8CCC8]">{w.desc}</p>
              </div>
              {i < WORKFLOW_STEPS.length - 1 && (
                <div className="mt-4 hidden items-center justify-end text-[#8FD3C6]/60 md:flex" aria-hidden>
                  <ArrowRight size={16} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <LiveArchitectureGraphic />
    </div>
  );
}
