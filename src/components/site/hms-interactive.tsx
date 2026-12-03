"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import {
  Activity,
  BedDouble,
  Check,
  FlaskConical,
  Pill,
  ReceiptIndianRupee,
  ScanLine,
  Stethoscope,
  Users,
} from "lucide-react";
import { useT } from "@/lib/i18n-client";
import { WA } from "./brand";
import { BrowserFrame } from "./interactive";
import { HmsHeroBoardPreview, HmsPhoneCardPreview } from "./hms-decor";

export const WA_HMS = `${WA}?text=${encodeURIComponent(
  "Hi Medoro, I'd like a walkthrough and demo of Medoro HMS for our hospital.",
)}`;

const HMS_CHIP_BG = ["#DCF2E7", "#FDF2E1", "#E7F2F0"];

const HMS_CHIPS: [string, string, string][] = [
  ["✓", "OPD Token #A-14 · Cardiology", "-left-6 top-[14%] min-[1248px]:-left-10"],
  ["🧪", "LIS verified · HbA1c released", "-left-4 bottom-[18%] min-[1248px]:-left-12"],
  ["🏥", "412 / 500 beds live · Sync OK", "right-[12%] -top-5"],
];

/** HMS Hero visual: Command Centre board frame, floating status chips and patient/doctor portal phone overlay. */
export function HmsHeroShot() {
  const t = useT();
  return (
    <div className="relative">
      <BrowserFrame label={t("Medoro HMS Command Centre · Bokaro General Hospital")}>
        <HmsHeroBoardPreview t={t} />
      </BrowserFrame>
      <ul aria-hidden className="m-0 p-0 list-none max-[560px]:hidden">
        {HMS_CHIPS.map(([icon, text, pos], i) => (
          <li
            key={text}
            style={{ ["--d" as string]: i }}
            className={`site-chip absolute ${pos} flex items-center gap-2 rounded-xl bg-white/95 backdrop-blur border border-[var(--s-line)] shadow-[0_12px_28px_-12px_rgba(14,22,20,.35)] px-3 py-2 text-[13px] font-semibold text-[var(--s-ink)] whitespace-nowrap`}
          >
            <span
              className="size-7 rounded-lg flex items-center justify-center text-[15px]"
              style={{ background: HMS_CHIP_BG[i] }}
            >
              {icon}
            </span>
            {t(text)}
          </li>
        ))}
      </ul>
      <div className="site-bob absolute -right-2 min-[1248px]:-right-8 -bottom-8 w-[clamp(108px,11vw,148px)] max-[560px]:hidden">
        <div className="site-phone">
          <div>
            <HmsPhoneCardPreview t={t} />
          </div>
        </div>
      </div>
    </div>
  );
}

type HmsFeatureItem = {
  id: string;
  icon: typeof Users;
  tab: string;
  label: string;
  title: string;
  body: string;
  points: string[];
  badge: string;
  rows: [string, string, string, string][];
  metricLabel: string;
  metricValue: string;
};

const HMS_FEATURES: HmsFeatureItem[] = [
  {
    id: "ehr",
    icon: Users,
    tab: "UHID & EHR",
    label: "Patients & Core EHR",
    title: "One UHID across OPD, emergency, lab, wards and portals.",
    body: "Register walk-in or emergency patients in seconds with duplicate detection, a printable QR health card, allergies, longitudinal history, and recorded DPDP consent.",
    points: [
      "Unique UHID generation per hospital group with QR identity pass",
      "Approved duplicate merge workflow with immutable audit trail",
      "Signed clinical history, allergy alerts and family access control",
    ],
    badge: "ABAC Protected · Core EHR",
    metricLabel: "Patient identity & consent audit",
    metricValue: "UHID · BGH-2026-00412",
    rows: [
      ["UHID Identity", "BGH-2026-00412", "Active · QR Issued", "Verified"],
      ["Allergy Flag", "Penicillin (High Severity)", "Blocked at Doctor Desk & Rx", "Enforced"],
      ["DPDP Consent", "Portal & Lab WhatsApp Opt-in", "Signed by patient", "Recorded"],
      ["Duplicate Merge", "2 candidate charts linked", "Approved by Admin", "Audited"],
    ],
  },
  {
    id: "opd",
    icon: Stethoscope,
    tab: "OPD & Desk",
    label: "OPD & Doctor Desk",
    title: "Live waiting-room tokens linked straight to the signed e-Rx.",
    body: "Run scheduled appointments and walk-in priority queues on waiting-room TV screens, then capture SOAP notes, ICD-10 diagnoses and allergy-checked e-prescriptions in one click.",
    points: [
      "Real-time waiting-room display board with priority emergency escalation",
      "Signed SOAP notes, vitals, ICD-10 coding and diagnostic order sets",
      "Automatic drug-allergy and drug-interaction check before signing e-Rx",
    ],
    badge: "Doctor Consultation Desk",
    metricLabel: "Queue turn-around & signed SOAP notes",
    metricValue: "Token #A-14 → e-Rx Signed",
    rows: [
      ["Token #A-14", "Cardiology · Dr. S. Nair", "Called · Room 204", "In Consult"],
      ["Diagnosis", "ICD-10 I10 · Essential HTN", "Signed SOAP note locked", "Verified"],
      ["e-Prescription", "Telmisartan 40 · 1-0-0 (30d)", "Allergy check passed", "Sent to Rx"],
      ["Lab Order", "HbA1c + Lipid Profile", "Routed to LIS Phlebotomy", "Queued"],
    ],
  },
  {
    id: "lis",
    icon: FlaskConical,
    tab: "LIS Lab",
    label: "Laboratory (LIS)",
    title: "Barcode samples, Westgard QC and HL7 analyzer verification.",
    body: "Track specimens from phlebotomy collection to pathology sign-off. Print barcode labels, ingest automated analyzer runs via HL7/ASTM, run Levey-Jennings QC and release verifiable PDF reports.",
    points: [
      "Sample barcoding and full chain-of-custody checkpoints",
      "Automated analyzer ingestion with delta checks and critical-value alerts",
      "Pathologist sign-off and QR-verified printable A4 lab reports",
    ],
    badge: "ISO / NABL Aligned LIS",
    metricLabel: "Specimen custody to signed report",
    metricValue: "98.4% TAT · QC Passed",
    rows: [
      ["SMP-9041 · EDTA", "CBC + ESR · Collected 09:12", "Sysmex HL7 Ingest OK", "Verified"],
      ["SMP-9042 · Serum", "HbA1c · Westgard 1-2s Pass", "Dr. M. Rao (Pathologist)", "Released"],
      ["SMP-9048 · Serum", "Troponin-I · Critical Flag", "Ward Alert Sent (ICU-04)", "Urgent"],
      ["QC Control L2", "Biochemistry Morning Run", "SD +0.42 within range", "Approved"],
    ],
  },
  {
    id: "pharmacy",
    icon: Pill,
    tab: "Pharmacy",
    label: "Hospital Pharmacy",
    title: "Zero manual re-typing from doctor e-Rx to FEFO batch dispense.",
    body: "Signed outpatient and ward prescriptions land straight in the hospital pharmacy queue. Pick the earliest-expiring sellable batch automatically and fill Schedule H1, X and NDPS registers.",
    points: [
      "Direct e-Rx queue from OPD, IPD MAR and discharge summaries",
      "FEFO batch picking blocks expired or quarantined stock automatically",
      "Controlled drug register for Schedule H1, X and NDPS medicines",
    ],
    badge: "FEFO + Controlled Registers",
    metricLabel: "Linked to OP / IPD Billing",
    metricValue: "e-Rx → Batch Picked",
    rows: [
      ["e-Rx #4182", "OPD Cardiology · 3 medicines", "FEFO batches auto-selected", "Dispensed"],
      ["Ward Indent #109", "ICU-02 · IV Antibiotics", "Billed to IPD folio #884", "Issued"],
      ["Schedule H1 Entry", "Alprazolam 0.25 · Prescriber Logged", "Register entry #H1-921", "Signed"],
      ["Quarantine Block", "Batch B2201 expired", "Blocked at server dispense", "Protected"],
    ],
  },
  {
    id: "ipd",
    icon: BedDouble,
    tab: "IPD & ICU",
    label: "IPD, ICU & Emergency",
    title: "Every ward bed, casualty triage and nurse MAR on one live board.",
    body: "Track bed availability across floors and ICUs with atomic bed locking, emergency MLC triage, early-warning vitals charts, nurse Medication Administration Records (MAR) and structured discharge.",
    points: [
      "Live bed census across general wards, isolation rooms, NICU and ICU",
      "Emergency triage with medico-legal (MLC) capture and bed escalation",
      "Scheduled nurse MAR, I/O charting, handover notes and discharge summary",
    ],
    badge: "Wards, ICU & Casualty",
    metricLabel: "Active Ward & Critical Care",
    metricValue: "82% Occupancy · MAR Live",
    rows: [
      ["ER Triage · RED", "Chest Pain · MLC Checked", "Moved to CCU Bed-03", "Admitted"],
      ["ICU Bed-04", "SpO2 97% · BP 118/76", "Nurse MAR 14:00 dose given", "Stable"],
      ["Ward 3 · Bed 12", "Post-Op Ortho · Day 2", "Physio & Diet ordered", "On Track"],
      ["Bed Lock Transfer", "Ward-2 → Step-down Bed-18", "Atomic bed swap completed", "Audited"],
    ],
  },
  {
    id: "clinicalops",
    icon: ScanLine,
    tab: "RIS, OT & Blood",
    label: "Radiology, OT & Blood Bank",
    title: "DICOM accessions, surgical safety checklists and safe crossmatch.",
    body: "Manage CT/MRI/X-Ray schedules with DICOM accession tracking, enforce WHO Sign-In/Time-Out/Sign-Out OT checklists, and track ABO/Rh donor screening, components and crossmatch issues.",
    points: [
      "RIS modality scheduling, DICOM study links and signed radiologist reports",
      "OT theatre board with WHO surgical safety checklist and anaesthesia notes",
      "Blood bank donor registry, TTI screening, component stock and crossmatch",
    ],
    badge: "Clinical Specialty Ops",
    metricLabel: "Verified Accessions & OT Safety",
    metricValue: "WHO Checklist · Crossmatch OK",
    rows: [
      ["RIS · MRI Brain", "Accession RAD-2044 · 3T MRI", "Radiologist signed report", "Finalized"],
      ["OT Suite 02", "Lap. Cholecystectomy · Dr. Kapoor", "WHO Time-Out signed", "In Theatre"],
      ["Blood Unit #B-881", "O Positive · PRBC · Screened", "Crossmatched for ICU-03", "Issued"],
      ["Equipment Sterile", "OT Instrument Tray #14", "CSSD autoclave batch OK", "Cleared"],
    ],
  },
  {
    id: "billing",
    icon: ReceiptIndianRupee,
    tab: "Billing & TPA",
    label: "Billing, Insurance & Beneficiary",
    title: "Unified OPD/IPD folios, employee schemes and cashless TPA claims.",
    body: "Combine consultations, bed charges, lab/radiology, OT consumables and pharmacy into one auditable patient folio, verify employee/dependent eligibility rules and submit TPA preauthorizations.",
    points: [
      "Configurable service tariffs for OPD, ward categories and surgical packages",
      "Employee & dependent beneficiary eligibility rules and referral approvals",
      "Cashless TPA preauthorization tracking, query resolution and settlement",
    ],
    badge: "Hospital Revenue & Schemes",
    metricLabel: "Consolidated Folio & Claims",
    metricValue: "Pre-Auth Approved · Folio Synced",
    rows: [
      ["IPD Folio #884", "4 days Ward + OT + Rx + Lab", "₹68,450 itemized", "Settled"],
      ["Beneficiary Check", "Emp ID #4412 · Spouse Eligible", "OPD + IPD Tier-A Active", "Approved"],
      ["TPA Pre-Auth", "Star Health · Claim #CLM-902", "₹55,000 sanctioned", "Cleared"],
      ["Cashier Shift Close", "UPI + Card + Cash matched", "Zero variance posted", "Audited"],
    ],
  },
  {
    id: "command",
    icon: Activity,
    tab: "Command & AI",
    label: "Command Centre & On-Prem Sync",
    title: "Hospital KPIs, CSSD/HRMS support, draft-only AI and on-premise sync.",
    body: "Monitor bed turnover, department revenue and SLA delays in real time. Ask ABAC-scoped operational AI drafts safely, manage non-pharma stores/CSSD/MRD, and sync hospital Docker nodes with cloud.",
    points: [
      "Command Centre KPIs across multi-hospital buildings and departments",
      "ABAC-scoped draft AI assistant that never leaks restricted charts or modifies records",
      "Hybrid Docker on-premise hospital node for continuous local operations",
    ],
    badge: "Medical Superintendent View",
    metricLabel: "Multi-Hospital Scale & Sync",
    metricValue: "1,000-Bed Tested · Hybrid Node",
    rows: [
      ["On-Prem Docker Node", "MAIN-HOSP-01 · 18ms local", "Bidirectional sync · 0 backlog", "Healthy"],
      ["CSSD & Diet Kitchen", "32 sterile packs · 184 meals", "Ward tray dispatch verified", "On Time"],
      ["MRD & Grievance", "Birth/Death Cert Registry", "SLA escalation compliance 99%", "Verified"],
      ["Break-Glass Audit", "Zero unreviewed overrides", "All chart accesses logged", "Compliant"],
    ],
  },
];

export function HmsFeatureTabs() {
  const t = useT();
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const go = (i: number) => {
    const n = (i + HMS_FEATURES.length) % HMS_FEATURES.length;
    setActive(n);
    refs.current[n]?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    const k = e.key;
    if (k === "ArrowDown" || k === "ArrowRight") {
      e.preventDefault();
      go(active + 1);
    } else if (k === "ArrowUp" || k === "ArrowLeft") {
      e.preventDefault();
      go(active - 1);
    } else if (k === "Home") {
      e.preventDefault();
      go(0);
    } else if (k === "End") {
      e.preventDefault();
      go(HMS_FEATURES.length - 1);
    }
  };

  return (
    <div className="grid grid-cols-12 gap-x-6 gap-y-6">
      <div
        role="tablist"
        aria-label={t("Medoro HMS modules")}
        onKeyDown={onKey}
        className="col-span-12 min-[1000px]:col-span-4 flex min-[1000px]:flex-col gap-1 overflow-x-auto min-[1000px]:overflow-visible -mx-4 px-4 min-[1000px]:mx-0 min-[1000px]:px-0 pb-1 [scrollbar-width:none] min-[1000px]:sticky min-[1000px]:top-24 self-start"
      >
        {HMS_FEATURES.map((f, i) => {
          const on = i === active;
          return (
            <button
              key={f.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              id={`hms-tab-${f.id}`}
              role="tab"
              type="button"
              aria-selected={on}
              aria-controls={`hms-panel-${f.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(i)}
              className={`group relative flex-none flex items-center gap-3 text-left cursor-pointer rounded-lg transition-colors h-11 px-3.5 min-[1000px]:h-auto min-[1000px]:py-3.5 min-[1000px]:px-4 border min-[1000px]:border-0 ${
                on
                  ? "bg-[var(--s-brand-tint)] border-[var(--s-brand)] text-[var(--s-ink)]"
                  : "border-[var(--s-line)] text-[var(--s-ink-2)] hover:bg-[var(--s-soft)] hover:text-[var(--s-ink)]"
              }`}
            >
              <span
                aria-hidden
                className={`hidden min-[1000px]:block absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full transition-colors ${
                  on ? "bg-[var(--s-brand)]" : "bg-transparent"
                }`}
              />
              <f.icon size={18} aria-hidden className={on ? "text-[var(--s-brand)]" : "text-[var(--s-muted)]"} />
              <span className="text-[15px] font-semibold whitespace-nowrap">
                <span className="min-[1000px]:hidden">{t(f.tab)}</span>
                <span className="hidden min-[1000px]:inline">{t(f.label)}</span>
              </span>
              <span aria-hidden className="hidden min-[1000px]:block ml-auto site-num text-[12px] text-[var(--s-muted)]">
                {String(i + 1).padStart(2, "0")}
              </span>
            </button>
          );
        })}
      </div>

      <div className="col-span-12 min-[1000px]:col-span-8 min-w-0">
        {HMS_FEATURES.map((f, i) => (
          <div
            key={f.id}
            id={`hms-panel-${f.id}`}
            role="tabpanel"
            aria-labelledby={`hms-tab-${f.id}`}
            hidden={i !== active}
            tabIndex={0}
            className={`${i === active ? "site-swap" : ""} flex flex-col gap-6`}
          >
            <div className="flex flex-col gap-3 max-w-[680px]">
              <h3 className="site-display m-0 text-[clamp(26px,3vw,36px)] text-[var(--s-ink)]">{t(f.title)}</h3>
              <p className="m-0 text-[17px] text-[var(--s-ink-2)]">{t(f.body)}</p>
            </div>
            <ul className="m-0 p-0 list-none grid gap-x-6 gap-y-2.5 min-[720px]:grid-cols-3">
              {f.points.map((p) => (
                <li key={p} className="flex gap-2.5 items-start text-[15px] text-[var(--s-ink-2)] border-t border-[var(--s-line)] pt-3">
                  <Check size={16} aria-hidden className="text-[var(--s-brand)] mt-[3px] flex-none" />
                  {t(p)}
                </li>
              ))}
            </ul>
            <BrowserFrame label={`${t(f.label)} · Medoro HMS`}>
              <div className="bg-[#F6F9F8] p-5 flex flex-col gap-4">
                <div className="rounded-xl bg-gradient-to-r from-[#0B5E5B] to-[#0E7C77] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="size-10 rounded-lg bg-white/15 flex items-center justify-center flex-none">
                      <f.icon size={20} aria-hidden />
                    </span>
                    <div className="flex flex-col min-w-0">
                      <strong className="text-[15.5px] font-semibold truncate">{t(f.label)}</strong>
                      <span className="text-[12.5px] text-white/80 truncate">{t(f.badge)}</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end text-right">
                    <span className="text-[11px] uppercase tracking-[.06em] text-[#8FD3C6]">{t(f.metricLabel)}</span>
                    <span className="site-num text-[14px] font-semibold">{f.metricValue}</span>
                  </div>
                </div>

                <div className="rounded-xl bg-white border border-[var(--s-line)] overflow-hidden">
                  <div className="grid grid-cols-12 gap-2 px-4 py-2.5 bg-[var(--s-soft)] border-b border-[var(--s-line)] text-[12px] font-semibold uppercase tracking-[.05em] text-[var(--s-muted)]">
                    <span className="col-span-4 min-[640px]:col-span-3">{t("Record / Unit")}</span>
                    <span className="col-span-5 min-[640px]:col-span-4">{t("Clinical Workflow")}</span>
                    <span className="hidden min-[640px]:block min-[640px]:col-span-3">{t("Verification")}</span>
                    <span className="col-span-3 min-[640px]:col-span-2 text-right">{t("Status")}</span>
                  </div>
                  {f.rows.map(([c1, c2, c3, c4]) => (
                    <div
                      key={c1}
                      className="grid grid-cols-12 gap-2 items-center px-4 py-3 border-b last:border-b-0 border-[var(--s-line-2)] text-[13.5px]"
                    >
                      <span className="col-span-4 min-[640px]:col-span-3 font-semibold text-[var(--s-ink)] truncate">
                        {c1}
                      </span>
                      <span className="col-span-5 min-[640px]:col-span-4 text-[var(--s-ink-2)] truncate">{c2}</span>
                      <span className="hidden min-[640px]:block min-[640px]:col-span-3 text-[var(--s-muted)] truncate">
                        {c3}
                      </span>
                      <span className="col-span-3 min-[640px]:col-span-2 text-right">
                        <span className="inline-flex items-center rounded-full bg-[#DCF2E7] text-[#146C43] px-2.5 py-0.5 text-[12px] font-semibold whitespace-nowrap">
                          {c4}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </BrowserFrame>
          </div>
        ))}
      </div>
    </div>
  );
}
