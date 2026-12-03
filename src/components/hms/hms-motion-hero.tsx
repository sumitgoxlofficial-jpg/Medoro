"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BedDouble,
  Building2,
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
    pendingLabs: number;
    pendingRx: number;
    occupiedBeds: number;
    totalBedsTracked: number;
  };
}) {
  const totalConfiguredBeds = hospitals.reduce((acc, h) => acc + h.bedCapacity, 0);
  const totalDepts = hospitals.reduce((acc, h) => acc + h.departments, 0);
  const totalPatients = hospitals.reduce((acc, h) => acc + h.patients, 0);
  const totalDoctors = hospitals.reduce((acc, h) => acc + h.doctors, 0);

  const kpis = [
    {
      label: "Hospitals & Beds",
      val: hospitals.length,
      sub: `${totalConfiguredBeds} beds · ${totalDepts} departments`,
      Icon: Building2,
      ibg: "#E1F1EF",
      ifg: "#0B5E5B",
    },
    {
      label: "Registered Patients (UHID)",
      val: totalPatients,
      sub: `${liveCounts.todayOpd} OPD scheduled today`,
      Icon: Users,
      ibg: "#EAF0FC",
      ifg: "#2459C9",
    },
    {
      label: "Clinical Doctors",
      val: totalDoctors,
      sub: "Active NMC/Council profiles",
      Icon: Stethoscope,
      ibg: "#F1EEFB",
      ifg: "#5B45B0",
    },
    {
      label: "Active Inpatients (IPD/ICU)",
      val: liveCounts.activeIpd,
      sub: `${liveCounts.occupiedBeds} / ${liveCounts.totalBedsTracked} ward beds occupied`,
      Icon: BedDouble,
      ibg: "#FDF2E1",
      ifg: "#94570A",
    },
    {
      label: "Open Lab & Rx Orders",
      val: liveCounts.pendingLabs + liveCounts.pendingRx,
      sub: `${liveCounts.pendingLabs} LIS · ${liveCounts.pendingRx} Pharmacy`,
      Icon: FlaskConical,
      ibg: "#E7F6EE",
      ifg: "#18794E",
    },
  ];

  const barData = hospitals.map((h) => ({
    name: h.code,
    Beds: h.bedCapacity,
    Patients: h.patients,
    Doctors: h.doctors,
  }));

  const bedFree = Math.max(0, liveCounts.totalBedsTracked - liveCounts.occupiedBeds);
  const pieData =
    liveCounts.totalBedsTracked > 0
      ? [
          { name: "Occupied", value: liveCounts.occupiedBeds, color: "#0B5E5B" },
          { name: "Available", value: bedFree, color: "#8FD3C6" },
        ]
      : [{ name: "Configured Capacity", value: Math.max(1, totalConfiguredBeds), color: "#14B8A6" }];

  return (
    <div className="flex flex-col gap-5 max-w-[1400px]">
      <HmsWelcomeBanner
        userName={userName}
        orgName={`${orgName} (${orgCode} · ${orgType.toUpperCase()})`}
        hospitalCount={hospitals.length}
        canRegisterPatient={canRegisterPatient}
      />

      <div className="grid bg-white border border-line rounded-xl shadow-[0_1px_2px_rgba(16,24,40,.04)] overflow-hidden grid-cols-2 md:grid-cols-3 2xl:grid-cols-5">
        {kpis.map((x, i) => (
          <div
            key={x.label}
            style={{ ["--d" as string]: i, ["--accent" as string]: x.ifg }}
            className="app-up app-tile app-kpi relative overflow-hidden px-[18px] pt-4 pb-[15px] flex flex-col gap-2.5 border-r border-b border-line-soft -mr-px -mb-px min-w-0"
          >
            <x.Icon
              aria-hidden
              size={64}
              strokeWidth={1.4}
              className="app-drift pointer-events-none absolute -right-2 -bottom-3 opacity-[.07]"
              style={{ color: x.ifg, ["--dur" as string]: `${11 + (i % 3) * 2}s` }}
            />
            <div className="relative flex items-center gap-2">
              <span
                className="app-ico size-[26px] rounded-[7px] flex items-center justify-center flex-none"
                style={{ background: x.ibg, color: x.ifg }}
              >
                <x.Icon size={14} />
              </span>
              <span className="flex-1 min-w-0 text-[12.5px] text-muted font-medium leading-tight">{x.label}</span>
            </div>
            <div className="relative text-[24px] font-semibold tracking-[-.02em] leading-[1.1] tnum text-ink-strong">
              <CountUp value={x.val} format={(n) => n.toLocaleString("en-IN")} />
            </div>
            <div className="relative text-[12px] text-muted truncate">{x.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-3">
        <Card className="app-up app-card p-4 lg:col-span-2 [--d:2]">
          <CardHead
            title="Hospital Capacity & Clinical Footprint"
            sub="Configured beds, registered patients, and active doctors per campus (PostgreSQL live)"
          />
          <div className="h-[230px] w-full mt-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAE9" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#4B535B" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: "#6B737B" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 10, border: "1px solid #D5DBDA", fontSize: 12.5 }}
                />
                <Bar dataKey="Beds" fill="#0B5E5B" radius={[5, 5, 0, 0]} />
                <Bar dataKey="Patients" fill="#14B8A6" radius={[5, 5, 0, 0]} />
                <Bar dataKey="Doctors" fill="#2459C9" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="app-up app-card p-4 [--d:3]">
          <CardHead
            title="Live Bed Occupancy"
            sub={
              liveCounts.totalBedsTracked > 0
                ? `${liveCounts.occupiedBeds} occupied of ${liveCounts.totalBedsTracked} ward beds`
                : `${totalConfiguredBeds} total licensed beds`
            }
          />
          <div className="h-[190px] w-full mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={76}
                  paddingAngle={3}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #D5DBDA", fontSize: 12.5 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-4 text-[12.5px]">
            {pieData.map((p) => (
              <div key={p.name} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ background: p.color }} />
                <span className="text-muted">{p.name}:</span>
                <strong className="tnum">{p.value}</strong>
              </div>
            ))}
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
