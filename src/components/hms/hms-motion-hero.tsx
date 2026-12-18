"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BedDouble,
  CalendarClock,
  ClipboardList,
  FlaskConical,
  HeartPulse,
  Monitor,
  Pill,
  Receipt,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserPlus,
  UserRound,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card, CardHead } from "@/components/ui/card";
import { CountUp } from "@/components/welcome-banner";
import { useBrowserValue } from "@/lib/react-state";

export type HmsScreenId =
  | "overview"
  | "opd"
  | "opd_display"
  | "doctor_desk"
  | "lis"
  | "pharmacy"
  | "pharmaflow"
  | "ipd"
  | "clinical_ops"
  | "billing"
  | "services"
  | "command_centre"
  | "patients"
  | "doctors"
  | "admin"
  | "patient_portal"
  | "doctor_portal";

export const HMS_SCREEN_ICONS: Record<HmsScreenId, LucideIcon> = {
  overview: HeartPulse,
  opd: CalendarClock,
  opd_display: Monitor,
  doctor_desk: ClipboardList,
  lis: FlaskConical,
  pharmacy: Pill,
  pharmaflow: Pill,
  ipd: BedDouble,
  clinical_ops: ScanLine,
  billing: Receipt,
  services: Wrench,
  command_centre: Activity,
  patients: Users,
  doctors: Stethoscope,
  admin: ShieldCheck,
  patient_portal: UserRound,
  doctor_portal: Stethoscope,
};

const ROUTE_HERO_META: { prefix: string; id: HmsScreenId; title: string; sub: string }[] = [
  { prefix: "/hms/opd/display", id: "opd_display", title: "Live OPD Queue Display", sub: "Real-time waiting room token board and priority call status" },
  { prefix: "/hms/opd", id: "opd", title: "OPD & Appointment Queue", sub: "Online booking, walk-in tokens, priority escalation & estimated wait times" },
  { prefix: "/hms/doctor-desk", id: "doctor_desk", title: "Doctor Consultation Desk", sub: "Signed SOAP notes, ICD-10 diagnoses, allergy-checked e-Rx & diagnostic orders" },
  { prefix: "/hms/lis", id: "lis", title: "Laboratory Information System (LIS)", sub: "Specimen barcoding, chain-of-custody, Westgard QC, HL7/ASTM ingest & verified reports" },
  { prefix: "/hms/pharmacy", id: "pharmacy", title: "Hospital Pharmacy", sub: "Signed e-Rx queue, drug interactions, FEFO batch dispensing & H1/X/NDPS register" },
  { prefix: "/hms/ipd", id: "ipd", title: "IPD, ICU, Emergency & Nursing", sub: "Ward & ICU bed locking, casualty MLC triage, vitals alerts, MAR & discharge planning" },
  { prefix: "/hms/clinical-ops", id: "clinical_ops", title: "Radiology (RIS/PACS), OT & Blood Bank", sub: "DICOM accession reporting, WHO surgical checklist & ABO/Rh blood crossmatch" },
  { prefix: "/hms/billing", id: "billing", title: "Billing, Insurance & Beneficiaries", sub: "OPD/IPD invoices, digital receipts, configurable eligibility rules & TPA claims" },
  { prefix: "/hms/services", id: "services", title: "Hospital Stores, HRMS & Support", sub: "Non-pharma stores, CSSD, diet, biomedical waste, MRD birth/death & grievances" },
  { prefix: "/hms/command-centre", id: "command_centre", title: "Command Centre & AI Intelligence", sub: "Real-time clinical metrics, draft-only ABAC RAG AI & hybrid on-premise sync" },
  { prefix: "/hms/patients", id: "patients", title: "Patients & Core EHR", sub: "UHID identity, duplicate merge approvals, QR ID, allergies, history & consents" },
  { prefix: "/hms/doctors", id: "doctors", title: "Doctors & Duty Schedules", sub: "NMC/State council credentials, department rosters & OPD slot schedules" },
  { prefix: "/hms/admin", id: "admin", title: "Hospital Admin, IAM & Audit", sub: "Multi-hospital hierarchy, ABAC hospital scopes, break-glass & immutable audit log" },
  { prefix: "/hms/portal/patient", id: "patient_portal", title: "Patient Portal", sub: "Quick access to digital health cards, reports & consultation history" },
  { prefix: "/hms/portal/doctor", id: "doctor_portal", title: "Doctor Portal", sub: "Assigned clinic worklists & recent patient charts" },
];

/** Animated Medoro SaaS Welcome Banner for /hms overview with medical vector graphic & sweep CTA. */
export function HmsWelcomeBanner({
  userName,
  orgName,
  hospitalCount,
  canRegisterPatient,
}: {
  userName: string;
  orgName: string;
  hospitalCount: number;
  canRegisterPatient: boolean;
}) {
  const part = useBrowserValue<"morning" | "afternoon" | "evening" | null>(() => {
    const h = new Date().getHours();
    return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
  }, null);
  const first = userName.trim().split(/\s+/)[0] ?? "Doctor";
  const greeting =
    part === "morning"
      ? `Good morning, ${first}`
      : part === "afternoon"
        ? `Good afternoon, ${first}`
        : part === "evening"
          ? `Good evening, ${first}`
          : `Welcome, ${first}`;

  return (
    <div className="app-up app-welcome relative overflow-hidden rounded-xl text-white px-[clamp(16px,2.4vw,24px)] py-[clamp(14px,2vw,18px)] flex items-center gap-4">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="app-glow" />
      </div>
      <svg viewBox="0 0 130 90" className="relative flex-none w-[92px] h-auto max-[520px]:hidden" aria-hidden>
        <rect x="8" y="60" width="114" height="22" rx="6" fill="#14B8A6" />
        <rect x="8" y="60" width="114" height="6" rx="3" fill="#5EEAD4" />
        <g className="app-bob">
          <rect x="16" y="14" width="56" height="40" rx="7" fill="#fff" />
          <path
            d="M22 36h8l4-10 6 18 5-12 4 4h15"
            stroke="#0B5E5B"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="app-line"
          />
          <circle cx="64" cy="22" r="3" fill="#22A06B" />
        </g>
        <g className="app-bob [animation-delay:-1.5s]">
          <circle cx="96" cy="34" r="16" fill="#F5C451" />
          <path d="M96 26v16M88 34h16" stroke="#94570A" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      </svg>
      <div className="relative flex flex-col gap-0.5 min-w-0 flex-1">
        <strong className="text-[clamp(17px,1.6vw,21px)] font-semibold truncate">
          {greeting} <span className="app-wave inline-block" aria-hidden>👋</span>
        </strong>
        <span className="text-[13.5px] text-white/80 truncate">
          {orgName} · {hospitalCount} active hospital {hospitalCount === 1 ? "unit" : "units"} connected to PostgreSQL.
        </span>
      </div>
      {canRegisterPatient ? (
        <Link
          href="/hms/patients"
          className="app-sweep relative overflow-hidden flex-none inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-white text-[#0B5E5B] text-[14px] font-semibold no-underline transition-transform duration-300 hover:-translate-y-0.5 hover:text-[#0B5E5B] max-[420px]:px-3"
        >
          <UserPlus size={16} aria-hidden />
          <span>Register Patient</span>
          <ArrowRight size={15} aria-hidden className="max-[420px]:hidden" />
        </Link>
      ) : null}
    </div>
  );
}

/** Teal animated gradient hero strip matching Medoro Pharma's TabHero across every HMS portal route. */
export function HmsRouteHero({ pathname }: { pathname: string }) {
  if (pathname === "/hms") return null;
  const meta = ROUTE_HERO_META.find((r) => pathname === r.prefix || pathname.startsWith(r.prefix + "/"));
  if (!meta) return null;
  const Icon = HMS_SCREEN_ICONS[meta.id];
  const slim = pathname.startsWith("/hms/doctor-desk") || pathname.startsWith("/hms/opd/display");

  return (
    <div
      key={meta.id}
      className={`app-up app-welcome relative overflow-hidden rounded-xl text-white flex items-center gap-3 mb-5 ${
        slim ? "px-4 py-2.5" : "px-[clamp(16px,2.4vw,22px)] py-3.5"
      }`}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="app-glow" />
      </div>
      <Icon
        aria-hidden
        size={slim ? 70 : 96}
        strokeWidth={1.2}
        className="app-drift pointer-events-none absolute right-6 -bottom-6 text-white/10 [--dur:13s]"
      />
      <svg aria-hidden viewBox="0 0 10 10" className="app-twinkle absolute right-[28%] top-2 size-2.5">
        <path d="M5 0l1.2 3.8L10 5 6.2 6.2 5 10 3.8 6.2 0 5l3.8-1.2z" fill="#F5C451" />
      </svg>
      <svg
        aria-hidden
        viewBox="0 0 10 10"
        className="app-twinkle absolute right-[40%] bottom-2 size-2 [animation-delay:-1.4s]"
      >
        <path d="M5 0l1.2 3.8L10 5 6.2 6.2 5 10 3.8 6.2 0 5l3.8-1.2z" fill="#5EEAD4" />
      </svg>
      <span
        className={`app-bob relative flex-none rounded-xl bg-white/15 border border-white/20 flex items-center justify-center ${
          slim ? "size-9" : "size-11"
        }`}
      >
        <Icon size={slim ? 18 : 22} aria-hidden />
      </span>
      <span className="relative flex flex-col leading-tight min-w-0">
        <strong className={slim ? "text-[15px]" : "text-[17px]"}>{meta.title}</strong>
        <span className="text-[13px] text-white/80 truncate">{meta.sub}</span>
      </span>
    </div>
  );
}

type OverviewHospital = {
  id: string;
  code: string;
  name: string;
  city: string | null;
  state: string | null;
  bedCapacity: number;
  active: boolean;
  departments: number;
  patients: number;
  doctors: number;
};

/** Interactive Medoro-style animated overview cards + Recharts graphics for /hms. */
export function HmsOverviewDashboard({
  userName,
  orgName,
  orgCode,
  orgType,
  canRegisterPatient,
  hospitals,
  liveCounts,
  departmentFlow = [],
}: {
  userName: string;
  orgName: string;
  orgCode: string;
  orgType: string;
  canRegisterPatient: boolean;
  hospitals: OverviewHospital[];
  liveCounts: {
    activeIpd: number;
    todayOpd: number;
    yesterdayOpd?: number;
    pendingLabs: number;
    urgentLabs?: number;
    pendingRx: number;
    occupiedBeds: number;
    totalBedsTracked: number;
    generalOccupiedBeds?: number;
    icuOccupiedBeds?: number;
    readyBeds?: number;
  };
  departmentFlow?: { code: string; name: string; visits: number }[];
}) {
  const totalConfiguredBeds = hospitals.reduce((acc, h) => acc + h.bedCapacity, 0);
  const effectiveBeds = liveCounts.totalBedsTracked > 0 ? liveCounts.totalBedsTracked : totalConfiguredBeds;
  const occPct = effectiveBeds > 0 ? Math.round((liveCounts.occupiedBeds / effectiveBeds) * 100) : 0;
  const primaryHospital = hospitals[0];

  const yesterdayOpd = liveCounts.yesterdayOpd ?? 0;
  const opdDelta =
    yesterdayOpd > 0
      ? `${liveCounts.todayOpd >= yesterdayOpd ? "+" : ""}${Math.round(((liveCounts.todayOpd - yesterdayOpd) / yesterdayOpd) * 100)}%`
      : "Live";

  const urgentLabs = liveCounts.urgentLabs ?? 0;
  const generalOccupied = liveCounts.generalOccupiedBeds ?? liveCounts.occupiedBeds;
  const icuOccupied = liveCounts.icuOccupiedBeds ?? 0;
  const readyBeds = liveCounts.readyBeds ?? Math.max(0, effectiveBeds - liveCounts.occupiedBeds);

  const kpis = [
    {
      label: "Today's OPD",
      displayVal: liveCounts.todayOpd.toLocaleString("en-IN"),
      numericVal: liveCounts.todayOpd,
      badge: opdDelta,
      c: "#0B5E5B",
      bg: "#E7F2F0",
    },
    {
      label: "Beds Occupied",
      displayVal: `${liveCounts.occupiedBeds} / ${effectiveBeds}`,
      numericVal: null,
      badge: `${occPct}%`,
      c: "#2459C9",
      bg: "#EAF0FC",
    },
    {
      label: "LIS Pending",
      displayVal: liveCounts.pendingLabs.toLocaleString("en-IN"),
      numericVal: liveCounts.pendingLabs,
      badge: `${urgentLabs} urgent`,
      c: "#94570A",
      bg: "#FDF2E1",
    },
    {
      label: "e-Rx Queue",
      displayVal: liveCounts.pendingRx.toLocaleString("en-IN"),
      numericVal: liveCounts.pendingRx,
      badge: "FEFO",
      c: "#18794E",
      bg: "#DCF2E7",
    },
  ];

  const barColors = ["#0B5E5B", "#14B8A6", "#0B5E5B", "#14B8A6", "#F5C451", "#0B5E5B"];
  const flowData =
    departmentFlow.length > 0
      ? departmentFlow.map((d, i) => ({
          name: d.code,
          fullName: d.name,
          Patients: d.visits,
          color: barColors[i % barColors.length],
        }))
      : hospitals.map((h, i) => ({
          name: h.code,
          fullName: h.name,
          Patients: h.patients,
          color: barColors[i % barColors.length],
        }));

  const pieData =
    effectiveBeds > 0
      ? [
          { name: "General Wards", value: generalOccupied, color: "#0B5E5B" },
          { name: "ICU / NICU", value: icuOccupied, color: "#F5C451" },
          { name: "Ready Beds", value: readyBeds, color: "#CFE6E3" },
        ]
      : [{ name: "Ready Beds", value: 1, color: "#CFE6E3" }];

  const firstName = userName.trim().split(/\s+/)[0] ?? "Doctor";

  return (
    <div className="flex flex-col gap-5 max-w-[1400px]">
      {/* Header banner matching the Medoro HMS Command Centre hero */}
      <div className="app-up relative overflow-hidden rounded-xl bg-gradient-to-r from-[#0B5E5B] to-[#0E7C77] text-white px-5 py-4 flex items-center justify-between gap-4 shadow-[0_2px_10px_rgba(11,94,91,.16)]">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="app-glow" />
        </div>
        <div className="relative flex flex-col min-w-0 gap-0.5">
          <strong className="text-[clamp(16px,1.5vw,20px)] font-semibold truncate">
            {primaryHospital ? `${primaryHospital.name} · ${primaryHospital.code}` : `${orgName} (${orgCode})`}
          </strong>
          <span className="text-[13px] text-white/80 truncate">
            {firstName} · ABAC {orgType.toUpperCase()} Multi-Hospital · {effectiveBeds} Ward &amp; ICU Beds Live · {liveCounts.activeIpd} Active IPD
          </span>
        </div>
        {canRegisterPatient ? (
          <Link
            href="/hms/patients"
            className="app-sweep relative overflow-hidden flex-none inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-white text-[#0B5E5B] text-[13.5px] font-semibold no-underline transition-transform duration-200 hover:-translate-y-0.5 hover:text-[#0B5E5B]"
          >
            <UserPlus size={15} aria-hidden />
            <span>+ UHID</span>
          </Link>
        ) : null}
      </div>

      {/* 4 KPI tiles matching the exact screenshot row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((k, i) => (
          <div
            key={k.label}
            style={{ ["--d" as string]: i }}
            className="app-up app-tile rounded-xl bg-white border border-[#E2E8E6] px-4 py-3.5 flex flex-col gap-2 shadow-[0_1px_2px_rgba(16,24,40,.04)]"
          >
            <span className="text-[12.5px] font-medium text-[#5B6865] truncate">{k.label}</span>
            <div className="flex items-baseline justify-between gap-2">
              <strong className="text-[24px] font-bold tracking-[-.02em] leading-[1.1] tnum text-[#0E1614] whitespace-nowrap">
                {k.numericVal !== null ? <CountUp value={k.numericVal} format={(n) => n.toLocaleString("en-IN")} /> : k.displayVal}
              </strong>
              <span
                className="rounded-md px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap"
                style={{ background: k.bg, color: k.c }}
              >
                {k.badge}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* 2-column Department Patient Flow + Ward & ICU Split */}
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <Card className="app-up app-card p-4 [--d:2]">
          <div className="flex items-center justify-between gap-2 mb-1">
            <strong className="text-[14px] font-semibold text-[#0E1614]">Department Patient Flow</strong>
            <span className="text-[12px] text-[#5B6865] font-medium">Today</span>
          </div>
          <div className="h-[220px] w-full mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={flowData} margin={{ top: 8, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9EEEC" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#5B6865" }} axisLine={{ stroke: "#E9EEEC" }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#6B737B" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #D5DBDA", fontSize: 12.5 }} />
                <Bar dataKey="Patients" radius={[6, 6, 0, 0]} maxBarSize={38}>
                  {flowData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="app-up app-card p-4 flex flex-col justify-between [--d:3]">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-[14px] font-semibold text-[#0E1614]">Ward &amp; ICU Split</strong>
            <span className="text-[12px] text-[#5B6865]">{effectiveBeds} total beds</span>
          </div>
          <div className="flex items-center gap-4 my-auto py-3 flex-wrap sm:flex-nowrap">
            <div className="relative w-[156px] h-[156px] flex-none">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={68}
                    startAngle={90}
                    endAngle={-270}
                    stroke="none"
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #D5DBDA", fontSize: 12.5 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                {effectiveBeds > 0 && (
                  <svg aria-hidden="true" className="absolute inset-0 text-teal" viewBox="0 0 156 156" fill="none">
                    <circle cx="78" cy="78" r="41" stroke="currentColor" strokeWidth="3" opacity=".12" />
                    <circle className="workspace-ring" cx="78" cy="78" r="41" stroke="currentColor"
                      strokeWidth="3" strokeLinecap="round" pathLength="100" transform="rotate(-90 78 78)"
                      strokeDasharray="100" strokeDashoffset={100 - Math.min(100, Math.max(0, occPct))} />
                  </svg>
                )}
                <strong className="text-[20px] font-bold text-[#0E1614] tnum">{occPct}%</strong>
              </div>
            </div>
            <div className="flex flex-col gap-2.5 text-[13px] min-w-0">
              {pieData.map((p) => (
                <div key={p.name} className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full flex-none" style={{ background: p.color }} />
                  <span className="text-[#0E1614] truncate">
                    {p.name} · <strong className="tnum">{p.value}</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <Card className="app-up app-card [--d:4]">
        <CardHead
          title="Hospital Units"
          sub="Each hospital carries isolated buildings, wards, departments, and ABAC staff scopes."
        />
        <div className="overflow-auto">
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="bg-subtle text-left text-[12px] text-muted border-b border-line">
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Hospital</th>
                <th className="px-4 py-2.5">Location</th>
                <th className="px-4 py-2.5">Beds</th>
                <th className="px-4 py-2.5">Departments</th>
                <th className="px-4 py-2.5">Patients</th>
                <th className="px-4 py-2.5">Doctors</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {hospitals.map((h) => (
                <tr key={h.id} className="border-b border-row hover:bg-page/60 transition-colors">
                  <td className="px-4 py-2.5 font-mono font-semibold">{h.code}</td>
                  <td className="px-4 py-2.5 font-medium">{h.name}</td>
                  <td className="px-4 py-2.5 text-muted">{[h.city, h.state].filter(Boolean).join(", ") || "—"}</td>
                  <td className="px-4 py-2.5 tnum">{h.bedCapacity}</td>
                  <td className="px-4 py-2.5 tnum">{h.departments}</td>
                  <td className="px-4 py-2.5 tnum">{h.patients}</td>
                  <td className="px-4 py-2.5 tnum">{h.doctors}</td>
                  <td className="px-4 py-2.5">
                    <Badge tone={h.active ? "green" : "gray"}>{h.active ? "Active" : "Inactive"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <Link href="/hms/opd" className="no-underline">
          <Card className="app-up app-card p-4 hover:border-teal transition-colors [--d:5]">
            <div className="flex items-center gap-2 font-semibold text-ink-strong">
              <CalendarClock size={18} className="text-teal" /> OPD Queue & Doctor Desk
            </div>
            <p className="text-[12.5px] text-muted mt-1">
              Token queues, waiting room boards, signed SOAP notes, diagnoses, and allergy-checked e-Rx.
            </p>
          </Card>
        </Link>
        <Link href="/hms/ipd" className="no-underline">
          <Card className="app-up app-card p-4 hover:border-teal transition-colors [--d:6]">
            <div className="flex items-center gap-2 font-semibold text-ink-strong">
              <BedDouble size={18} className="text-teal" /> IPD, ICU & Emergency
            </div>
            <p className="text-[12.5px] text-muted mt-1">
              Bed allocation map, casualty MLC triage, nursing MAR/vitals alerts & discharge workflows.
            </p>
          </Card>
        </Link>
        <Link href="/hms/command-centre" className="no-underline">
          <Card className="app-up app-card p-4 hover:border-teal transition-colors [--d:7]">
            <div className="flex items-center gap-2 font-semibold text-ink-strong">
              <Sparkles size={18} className="text-teal app-sparkle" /> Command Centre & AI
            </div>
            <p className="text-[12.5px] text-muted mt-1">
              Real-time transaction analytics, draft-only ABAC RAG assistant & hybrid server sync nodes.
            </p>
          </Card>
        </Link>
      </div>
    </div>
  );
}
