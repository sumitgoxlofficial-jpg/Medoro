"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Bot,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
  FileUp,
  Handshake,
  HeartPulse,
  LayoutDashboard,
  Plane,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import type { ExternalAdapterStatus } from "@/domain/globalcare/adapters";
import type { ScenarioProjectionOutput } from "@/domain/globalcare/finance";
import type { HospitalMatchCandidate } from "@/domain/globalcare/matching";
import type {
  GcAgentRecord,
  GcAiTaskLog,
  GcAuditEntry,
  GcCampaignRecord,
  GcCaseRecord,
  GcCommissionEntry,
  GcDocumentRecord,
  GcFollowUpRecord,
  GcInvoiceRecord,
  GcJourneyStageRecord,
  GcProposalRecord,
  GcQuotationRecord,
  GcTenantRecord,
  GcTravelVisaRecord,
} from "@/domain/globalcare/store";
import type { GcSessionContext } from "@/domain/globalcare/tenant-guard";
import type { GcAiAgentDefinition, GcAiAgentKey } from "@/domain/globalcare/types";
import { GlobalCareSubNav } from "./globalcare-nav";

type PortalView = "patient" | "operator" | "hospital" | "agent" | "admin";

type PersonaOption = {
  key: string;
  name: string;
  role: string;
  tenantSlug: string;
};

type BundleData = {
  tenant?: GcTenantRecord;
  hospitals: HospitalMatchCandidate[];
  cases: GcCaseRecord[];
  documents: GcDocumentRecord[];
  quotations: GcQuotationRecord[];
  proposals: GcProposalRecord[];
  journeys: Record<string, GcJourneyStageRecord[]>;
  travelVisas: Record<string, GcTravelVisaRecord>;
  agents: GcAgentRecord[];
  commissions: GcCommissionEntry[];
  invoices: GcInvoiceRecord[];
  followUps: GcFollowUpRecord[];
  campaigns: GcCampaignRecord[];
  aiLogs: GcAiTaskLog[];
  auditLogs: GcAuditEntry[];
};

type AdminData = {
  dbMode: "postgresql" | "sandbox_memory";
  adapters: ExternalAdapterStatus[];
  tenants: (GcTenantRecord & {
    hospitalCount: number;
    verifiedHospitalCount: number;
    caseCount: number;
    totalCollectedMinor: number;
    aiTokensUsed: number;
  })[];
  agents: (GcAiAgentDefinition & { enabled: boolean })[];
  scenarioDefault: ScenarioProjectionOutput;
  auditLogs: GcAuditEntry[];
};

const VIEW_PERSONA_DEFAULT: Record<PortalView, string> = {
  operator: "medoro_operator",
  hospital: "medoro_hospital",
  agent: "medoro_agent",
  patient: "medoro_patient",
  admin: "medoro_super_admin",
};

const MINOR = (n: number, cur = "USD") => {
  const sym = cur === "INR" ? "₹" : "$";
  return `${sym}${(n / 100).toLocaleString(cur === "INR" ? "en-IN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export function GlobalCareEnterpriseWorkbench({ initialView = "operator" }: { initialView?: PortalView }) {
  const [view, setView] = useState<PortalView>(initialView);
  const [session, setSession] = useState<GcSessionContext | null>(null);
  const [personas, setPersonas] = useState<PersonaOption[]>([]);
  const [dbMode, setDbMode] = useState<"postgresql" | "sandbox_memory">("sandbox_memory");
  const [bundle, setBundle] = useState<BundleData | null>(null);
  const [adminData, setAdminData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Interactive workflow states
  const [selectedCaseId, setSelectedCaseId] = useState<string>("");
  const [docName, setDocName] = useState("Echocardiogram_Report.pdf");
  const [docNotes, setDocNotes] = useState("EF 48%, moderate regional wall motion abnormality, creatinine 1.0 mg/dL");
  const [quoteProc, setQuoteProc] = useState("CABG Minimally Invasive Package");
  const [quoteMinorUsd, setQuoteMinorUsd] = useState("540000"); // $5,400.00
  const [selectedAiAgent, setSelectedAiAgent] = useState<GcAiAgentKey>("translation");
  const [aiLang, setAiLang] = useState("ar");
  const [aiPromptText, setAiPromptText] = useState("Generate visa invitation update in target language");
  const [newTenantName, setNewTenantName] = useState("");
  const [newTenantSlug, setNewTenantSlug] = useState("");
  const [recoveryPain, setRecoveryPain] = useState(2);
  const [recoveryFever, setRecoveryFever] = useState(false);
  const [recoveryNote, setRecoveryNote] = useState("Wound clean & dry, patient walking 20 minutes/day.");

  // Configurable Unit Economics Scenario State
  const [scEnquiries, setScEnquiries] = useState(120);
  const [scConvPct, setScConvPct] = useState(12);
  const [scAvgBill, setScAvgBill] = useState(5800);
  const [scMarginPct, setScMarginPct] = useState(8);
  const [scSaasTenants, setScSaasTenants] = useState(2);
  const [scResult, setScResult] = useState<ScenarioProjectionOutput | null>(null);

  const loadAll = useCallback(async (withSpinner = false) => {
    if (withSpinner) setLoading(true);
    try {
      const sRes = await fetch("/api/globalcare/session", { cache: "no-store" });
      const sJson = await sRes.json();
      setDbMode(sJson.dbMode ?? "sandbox_memory");
      setPersonas(sJson.availableDemoPersonas ?? []);

      let curSession: GcSessionContext | null = sJson.session ?? null;
      if (!curSession && sJson.availableDemoPersonas?.length) {
        const pKey = VIEW_PERSONA_DEFAULT[view] ?? "medoro_operator";
        const loginRes = await fetch("/api/globalcare/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ personaKey: pKey }),
        });
        const loginJson = await loginRes.json();
        curSession = loginJson.session ?? null;
      }
      setSession(curSession);

      if (curSession) {
        const cRes = await fetch("/api/globalcare/cases", { cache: "no-store" });
        if (cRes.ok) {
          const cData = (await cRes.json()) as BundleData;
          setBundle(cData);
          if (cData.cases.length > 0) {
            setSelectedCaseId((prev) =>
              cData.cases.some((x) => x.id === prev) ? prev : cData.cases[0].id,
            );
          }
        }
        const canReadAdmin =
          curSession.role === "SUPER_ADMIN" ||
          curSession.role === "ORG_ADMIN" ||
          curSession.role === "OPS_MANAGER" ||
          curSession.role === "FINANCE_MANAGER" ||
          curSession.role === "SALES_EXEC";
        if (canReadAdmin) {
          const aRes = await fetch("/api/globalcare/admin", { cache: "no-store" });
          if (aRes.ok) {
            const aData = (await aRes.json()) as AdminData;
            setAdminData(aData);
            setScResult(aData.scenarioDefault);
          }
        } else {
          setAdminData(null);
        }
      }
    } catch {
      setNotice({ kind: "err", text: "Unable to load GlobalCare workspace state." });
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadAll(false);
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadAll]);

  const switchPersona = async (personaKey: string, nextView?: PortalView) => {
    setNotice(null);
    const res = await fetch("/api/globalcare/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ personaKey }),
    });
    if (!res.ok) {
      setNotice({ kind: "err", text: "Role switch blocked." });
      return;
    }
    if (nextView) setView(nextView);
    await loadAll();
  };

  const runCaseAction = async (payload: Record<string, unknown>, okMsg: string) => {
    setNotice(null);
    const res = await fetch("/api/globalcare/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice({ kind: "err", text: json.error ?? "Action failed" });
      return;
    }
    setNotice({ kind: "ok", text: okMsg });
    await loadAll();
  };

  const activeCase = bundle?.cases.find((c) => c.id === selectedCaseId) ?? bundle?.cases[0] ?? null;
  const activeJourney = activeCase ? bundle?.journeys[activeCase.id] ?? [] : [];
  const activeTv = activeCase ? bundle?.travelVisas[activeCase.id] ?? null : null;
  const activeDocs = activeCase ? (bundle?.documents ?? []).filter((d) => d.caseId === activeCase.id) : [];
  const activeQuotes = activeCase ? (bundle?.quotations ?? []).filter((q) => q.caseId === activeCase.id) : [];

  const totalCollectedMinor = (bundle?.invoices ?? []).reduce((s, i) => s + i.paidMinor - i.refundedMinor, 0);
  const eligibleCommissionsMinor = (bundle?.commissions ?? [])
    .filter((c) => c.eligible)
    .reduce((s, c) => s + c.commissionMinor, 0);

  return (
    <div className="min-h-screen bg-[#F5F6F7] text-[#1F2328] flex flex-col">
      <GlobalCareSubNav view={view} />

      <div className="flex-1 flex flex-col lg:flex-row">
        {/* MEDORO Enterprise Sidebar Shell (#0B5E5B matching existing App Shell) */}
        <aside data-workspace="" className="w-full lg:w-[260px] bg-[#0B5E5B] text-white shrink-0 flex flex-col justify-between p-4 gap-5">
          <div className="space-y-4">
            <div>
              <Link
                href="/globalcare"
                className="inline-flex items-center gap-1.5 text-[12px] text-[#E1F1EF] hover:text-white no-underline"
              >
                <ArrowLeft size={13} /> Public Patient Portal
              </Link>
              <div className="mt-2 text-[17px] font-bold tracking-tight">GlobalCare AI Console</div>
              <div className="text-[11.5px] text-[#D1FAE5]/85">
                Tenant: {bundle?.tenant?.name ?? session?.tenantSlug ?? "Loading..."}
              </div>
            </div>

            <nav className="space-y-1">
              {(
                [
                  { id: "operator", label: "Operator OS & CRM", Icon: LayoutDashboard, persona: "medoro_operator" },
                  { id: "hospital", label: "Hospital Partner Portal", Icon: Activity, persona: "medoro_hospital" },
                  { id: "agent", label: "Agent & Partner Connect", Icon: Handshake, persona: "medoro_agent" },
                  { id: "patient", label: "Patient Journey Portal", Icon: UserCheck, persona: "medoro_patient" },
                  { id: "admin", label: "MEDORO Super Admin", Icon: ShieldCheck, persona: "medoro_super_admin" },
                ] as const
              ).map((nav) => {
                const Icon = nav.Icon;
                const active = view === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => switchPersona(nav.persona, nav.id)}
                    className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium cursor-pointer transition-colors text-left ${
                      active ? "bg-white text-[#0B5E5B] font-semibold" : "text-white/90 hover:bg-white/10"
                    }`}
                  >
                    <Icon size={15} aria-hidden />
                    <span>{nav.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Tenant Isolation Switcher */}
            {personas.length > 0 && (
              <div className="border-t border-white/15 pt-3 space-y-1.5">
                <div className="text-[11px] uppercase tracking-[0.12em] text-[#D1FAE5]/80 font-semibold">
                  Role / Multi-Tenant Switcher
                </div>
                {personas.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() =>
                      switchPersona(
                        p.key,
                        p.role === "PATIENT"
                          ? "patient"
                          : p.role === "AGENT_PARTNER"
                            ? "agent"
                            : p.role === "CLINICAL_REVIEWER" || p.role === "HOSPITAL_ADMIN"
                              ? "hospital"
                              : p.role === "SUPER_ADMIN"
                                ? "admin"
                                : "operator",
                      )
                    }
                    className={`w-full text-left rounded-md px-2.5 py-1.5 text-[11.5px] cursor-pointer transition-colors ${
                      session?.email === p.key || session?.role === p.role && session.tenantSlug === p.tenantSlug
                        ? "bg-white/20 text-white font-semibold"
                        : "text-white/80 hover:bg-white/10"
                    }`}
                  >
                    <div>{p.name}</div>
                    <div className="text-[10.5px] text-white/65">
                      {p.role} · {p.tenantSlug}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-black/20 p-3 text-[11.5px] space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[#A7F3D0]">
              <Database size={13} /> Storage Status
            </div>
            <div className="text-white/85">
              {dbMode === "postgresql"
                ? "PostgreSQL Connected (Live Schema)"
                : "Sandbox Local Mode (PostgreSQL offline)"}
            </div>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <main data-workspace="" className="flex-1 p-5 lg:p-7 space-y-5 max-w-[1380px]">
          {/* Header Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E8EB] rounded-xl p-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="m-0 text-[20px] font-bold text-[#101418]">
                  {view === "operator"
                    ? "Medical Tourism Operator Operating System"
                    : view === "hospital"
                      ? "Hospital Partner Portal & Clinical Quotation Desk"
                      : view === "agent"
                        ? "International Agent & Referral Partner Connect"
                        : view === "patient"
                          ? "International Patient Case & Recovery Timeline"
                          : "MEDORO Super Admin Control Center"}
                </h1>
                <Badge tone="teal">{session?.role ?? "GUEST"}</Badge>
                <Badge tone="blue">{session?.tenantSlug ?? "medoro-direct"}</Badge>
              </div>
              <p className="m-0 mt-0.5 text-[12.5px] text-[#64748B]">
                Strict tenant data isolation · Zero cross-tenant leakage · Human-authorized clinical &amp; settlement actions
              </p>
            </div>
          </div>

          {notice && (
            <div
              className={`rounded-xl border p-3.5 text-[13px] flex items-center gap-2 ${
                notice.kind === "ok"
                  ? "bg-[#E6F4EC] border-[#1E7F4F]/30 text-[#1E7F4F]"
                  : "bg-[#FBEAE8] border-[#B3261E]/30 text-[#B3261E]"
              }`}
            >
              {notice.kind === "ok" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              <span>{notice.text}</span>
            </div>
          )}

          {loading ? (
            <Card className="p-8 text-center text-[14px] text-[#64748B]">Loading tenant workspace...</Card>
          ) : (
            <>
              {/* Top KPI Summary Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-4">
                  <div className="text-[12px] text-[#64748B]">Tenant Scoped Cases</div>
                  <div className="text-[24px] font-bold text-[#101418] mt-1">{bundle?.cases.length ?? 0}</div>
                  <div className="text-[11.5px] text-[#0B5E5B] mt-0.5">Active across 21-stage workflow</div>
                </Card>
                <Card className="p-4">
                  <div className="text-[12px] text-[#64748B]">Verified Hospitals ({session?.tenantSlug})</div>
                  <div className="text-[24px] font-bold text-[#101418] mt-1">
                    {(bundle?.hospitals ?? []).filter((h) => h.verificationStatus === "verified").length} /{" "}
                    {bundle?.hospitals.length ?? 0}
                  </div>
                  <div className="text-[11.5px] text-[#94570A] mt-0.5">Unverified hospitals blocked from routing</div>
                </Card>
                <Card className="p-4">
                  <div className="text-[12px] text-[#64748B]">Net Collections (Model A + B)</div>
                  <div className="text-[24px] font-bold text-[#101418] mt-1">{MINOR(totalCollectedMinor)}</div>
                  <div className="text-[11.5px] text-[#64748B] mt-0.5">Audited integer ledger</div>
                </Card>
                <Card className="p-4">
                  <div className="text-[12px] text-[#64748B]">Eligible Agent Commissions</div>
                  <div className="text-[24px] font-bold text-[#0B5E5B] mt-1">{MINOR(eligibleCommissionsMinor)}</div>
                  <div className="text-[11.5px] text-[#64748B] mt-0.5">Requires signed agreement &amp; collected net fees</div>
                </Card>
              </div>

              {/* VIEW: OPERATOR OS OR PATIENT WORKBENCH */}
              {(view === "operator" || view === "patient") && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Left: Case Pipeline Selector + 21-Stage Tracker */}
                  <div className="lg:col-span-5 space-y-4">
                    <Card>
                      <CardHead
                        title={view === "patient" ? "My Medical Cases" : "Patient Case Pipeline"}
                        sub="Select case to inspect consent, reports, quotes & 21 stages"
                      />
                      <div className="divide-y divide-[#E6E8EB]">
                        {(bundle?.cases ?? []).map((c) => {
                          const sel = c.id === activeCase?.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setSelectedCaseId(c.id)}
                              className={`w-full text-left px-4 py-3 cursor-pointer transition-colors ${
                                sel ? "bg-[#F2F9F8]" : "hover:bg-[#F8F9FA]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[13.5px] text-[#101418]">
                                  {c.caseNumber} · {c.patientName}
                                </span>
                                <Badge tone="teal">{c.stage}</Badge>
                              </div>
                              <div className="text-[12px] text-[#64748B] mt-0.5">
                                {c.countryCode} · {c.specialtySlug} · Score {c.leadScore} · Consent:{" "}
                                <strong>{c.hospitalShareConsent ? "Granted" : "Missing"}</strong>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </Card>

                    {/* 21-Stage Journey Timeline */}
                    {activeCase && (
                      <Card>
                        <CardHead title="End-to-End 21-Stage Journey" sub={`Coordinator: ${activeCase.assignedCoordinatorName}`} />
                        <div className="px-4 pb-4 max-h-[340px] overflow-y-auto space-y-1.5">
                          {activeJourney.map((st) => (
                            <div
                              key={st.stageCode}
                              className="flex items-center justify-between gap-2 text-[12px] py-1.5 border-b border-[#E6E8EB]/60"
                            >
                              <span className="font-medium text-[#1F2328]">
                                {st.orderIndex}. {st.stageCode.replace(/_/g, " ")}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <Badge tone={st.status === "completed" ? "green" : st.status === "in_progress" ? "amber" : "gray"}>
                                  {st.status}
                                </Badge>
                                {view === "operator" && st.status !== "completed" && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      runCaseAction(
                                        { action: "advance_stage", caseId: activeCase.id, stageCode: st.stageCode, status: "completed" },
                                        `Marked ${st.stageCode} completed`,
                                      )
                                    }
                                    className="text-[11px] font-semibold text-[#0B5E5B] underline cursor-pointer bg-transparent border-0"
                                  >
                                    Complete
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </Card>
                    )}
                  </div>

                  {/* Right: Documents / Hospital Distribution / Quotes / Visa / Recovery */}
                  <div className="lg:col-span-7 space-y-4">
                    {activeCase && (
                      <>
                        {/* Upload Medical Report + AI Extraction */}
                        <Card className="p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-semibold text-[14px] text-[#101418] flex items-center gap-1.5">
                              <FileUp size={16} className="text-[#0B5E5B]" /> Medical Records &amp; AI Extraction
                            </div>
                            <Badge tone="amber">All extracted fields require clinician review</Badge>
                          </div>

                          <div className="space-y-2">
                            {activeDocs.map((d) => (
                              <div key={d.id} className="rounded-lg border border-[#E6E8EB] bg-[#F8F9FA] p-2.5 text-[12.5px]">
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-[#101418]">{d.fileName}</span>
                                  <Badge tone={d.verifiedByClinician ? "green" : "amber"}>
                                    {d.verifiedByClinician ? "Clinician Verified" : "AI-Extracted · Unverified"}
                                  </Badge>
                                </div>
                                <div className="text-[11.5px] text-[#64748B] mt-0.5">
                                  Category: {d.docCategory} · OCR: {d.ocrStatus}
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                            <input
                              value={docName}
                              onChange={(e) => setDocName(e.target.value)}
                              className="h-9 rounded-lg border border-[#C7CDD1] px-2.5 text-[12.5px]"
                              placeholder="Report file name"
                            />
                            <input
                              value={docNotes}
                              onChange={(e) => setDocNotes(e.target.value)}
                              className="sm:col-span-2 h-9 rounded-lg border border-[#C7CDD1] px-2.5 text-[12.5px]"
                              placeholder="Optional diagnostic text / summary"
                            />
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              runCaseAction(
                                { action: "upload_doc", caseId: activeCase.id, fileName: docName, rawText: docNotes },
                                `Uploaded & AI-indexed ${docName}`,
                              )
                            }
                          >
                            Upload Report &amp; Run AI Extraction Agent
                          </Button>
                        </Card>

                        {/* Consent-Gated Hospital Distribution + Proposal Acceptance */}
                        <Card className="p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="font-semibold text-[14px] text-[#101418] flex items-center gap-1.5">
                              <Building2 size={16} className="text-[#0B5E5B]" /> Hospital Matching, Quotations &amp; Proposal
                            </div>
                            <Badge tone={activeCase.hospitalShareConsent ? "green" : "red"}>
                              {activeCase.hospitalShareConsent ? "Consent Verified" : "Sharing Blocked"}
                            </Badge>
                          </div>

                          {view === "operator" && (
                            <div className="flex flex-wrap gap-2">
                              {(bundle?.hospitals ?? []).map((h) => (
                                <Button
                                  key={h.id}
                                  size="sm"
                                  variant={activeCase.assignedHospitalIds.includes(h.id) ? "soft" : "outline"}
                                  onClick={() =>
                                    runCaseAction(
                                      { action: "distribute_case", caseId: activeCase.id, hospitalId: h.id },
                                      `Distributed case to ${h.displayName}`,
                                    )
                                  }
                                >
                                  Send Case to {h.displayName.split(" ")[0]} ({h.verificationStatus})
                                </Button>
                              ))}
                            </div>
                          )}

                          <div className="space-y-2">
                            {activeQuotes.map((q) => (
                              <div key={q.id} className="rounded-xl border border-[#C7CDD1] p-3 text-[12.5px]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <span className="font-bold text-[#101418]">{q.hospitalName}</span>
                                    <span className="text-[#64748B]"> · {q.doctorName}</span>
                                  </div>
                                  <Badge tone={q.quoteStatus === "accepted" ? "green" : "blue"}>
                                    {q.quoteStatus} · {q.priceNature === "confirmed_hospital_quote" ? "Hospital Confirmed" : "Provisional Estimate"}
                                  </Badge>
                                </div>
                                <div className="mt-1 font-semibold text-[#0B5E5B]">
                                  {q.procedureName}: {MINOR(q.totalMinMinor, q.currency)} – {MINOR(q.totalMaxMinor, q.currency)} ({q.expectedStayDays}d inpatient / {q.expectedRecoveryDays}d recovery)
                                </div>
                                <div className="text-[11.5px] text-[#64748B] mt-1">
                                  Exclusions: {q.exclusions.join("; ")}
                                </div>
                                {q.quoteStatus !== "accepted" && (
                                  <div className="mt-2">
                                    <Button
                                      size="sm"
                                      variant="primary"
                                      onClick={() =>
                                        runCaseAction(
                                          {
                                            action: "accept_proposal",
                                            caseId: activeCase.id,
                                            quotationIds: activeQuotes.map((x) => x.id),
                                            acceptedQuoteId: q.id,
                                            financeModel: "hospital_direct",
                                          },
                                          `Accepted proposal from ${q.hospitalName}; initialized Visa Invite, Invoice & Recovery Plan.`,
                                        )
                                      }
                                    >
                                      Accept Proposal &amp; Confirm Booking (Model A)
                                    </Button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </Card>

                        {/* Travel, Visa & Recovery */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {activeTv && (
                            <Card className="p-4 space-y-2.5 text-[12.5px]">
                              <div className="font-semibold text-[14px] text-[#101418] flex items-center gap-1.5">
                                <Plane size={15} className="text-[#0B5E5B]" /> Visa, Hotel &amp; Airport Desk
                              </div>
                              <div>
                                e-Medical Visa Status: <Badge tone="blue">{activeTv.visaStatus}</Badge>
                              </div>
                              <div>Invitation Ref: <strong>{activeTv.hospitalInviteRef ?? "Pending"}</strong></div>
                              <div>Hotel: {activeTv.hotelName ?? "Unassigned"}</div>
                              <div>Pickup: {activeTv.pickupStatus} · Lang: {activeTv.interpreterLanguage}</div>
                              {view === "operator" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    runCaseAction(
                                      {
                                        action: "update_travel_visa",
                                        caseId: activeCase.id,
                                        pickupStatus: "assigned",
                                        driverName: "Rajesh Sharma (Innova Crysta)",
                                      },
                                      "Assigned airport pickup driver & interpreter alert.",
                                    )
                                  }
                                >
                                  Assign Airport Pickup Driver
                                </Button>
                              )}
                            </Card>
                          )}

                          <Card className="p-4 space-y-2.5 text-[12.5px]">
                            <div className="font-semibold text-[14px] text-[#101418] flex items-center gap-1.5">
                              <HeartPulse size={15} className="text-[#0B5E5B]" /> Post-Treatment Recovery Check-In
                            </div>
                            <div className="flex items-center gap-2">
                              <label className="text-[12px]">
                                Pain (0–10):
                                <input
                                  type="number"
                                  min={0}
                                  max={10}
                                  value={recoveryPain}
                                  onChange={(e) => setRecoveryPain(Number(e.target.value))}
                                  className="ml-1.5 w-14 h-7 rounded border border-[#C7CDD1] px-2"
                                />
                              </label>
                              <label className="inline-flex items-center gap-1 text-[12px] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={recoveryFever}
                                  onChange={(e) => setRecoveryFever(e.target.checked)}
                                />
                                Fever / Alert
                              </label>
                            </div>
                            <input
                              value={recoveryNote}
                              onChange={(e) => setRecoveryNote(e.target.value)}
                              className="w-full h-8 rounded border border-[#C7CDD1] px-2.5 text-[12px]"
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                runCaseAction(
                                  {
                                    action: "update_followup",
                                    caseId: activeCase.id,
                                    painScore: recoveryPain,
                                    fever: recoveryFever,
                                    recoveryNotes: recoveryNote,
                                  },
                                  "Submitted recovery check-in to treating clinician queue.",
                                )
                              }
                            >
                              Submit Recovery Check-In
                            </Button>
                          </Card>
                        </div>

                        {/* AI Coordinator & 14-Agent Workbench */}
                        {view === "operator" && (
                          <Card className="p-4 space-y-3">
                            <div className="font-semibold text-[14px] text-[#101418] flex items-center gap-1.5">
                              <Bot size={16} className="text-[#0B5E5B]" /> 14-Agent AI Automation Runner (Audited + Non-Clinical)
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <select
                                value={selectedAiAgent}
                                onChange={(e) => setSelectedAiAgent(e.target.value as GcAiAgentKey)}
                                className="h-9 rounded-lg border border-[#C7CDD1] px-2.5 text-[12.5px]"
                              >
                                {(adminData?.agents ?? []).map((a) => (
                                  <option key={a.key} value={a.key}>
                                    {a.displayName}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={aiLang}
                                onChange={(e) => setAiLang(e.target.value)}
                                className="h-9 rounded-lg border border-[#C7CDD1] px-2.5 text-[12.5px]"
                              >
                                <option value="en">EN</option>
                                <option value="ar">AR (Arabic)</option>
                                <option value="bn">BN (Bengali)</option>
                                <option value="fr">FR (French)</option>
                                <option value="ru">RU (Russian)</option>
                                <option value="hi">HI (Hindi)</option>
                              </select>
                              <input
                                value={aiPromptText}
                                onChange={(e) => setAiPromptText(e.target.value)}
                                className="flex-1 min-w-[200px] h-9 rounded-lg border border-[#C7CDD1] px-2.5 text-[12.5px]"
                              />
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() =>
                                  runCaseAction(
                                    {
                                      action: "run_ai_agent",
                                      agentKey: selectedAiAgent,
                                      caseId: activeCase.id,
                                      payload: { targetLanguage: aiLang, templateKey: "visa_update", question: aiPromptText },
                                    },
                                    `Executed ${selectedAiAgent} AI task with audit logging.`,
                                  )
                                }
                              >
                                Run AI Agent
                              </Button>
                            </div>
                          </Card>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* VIEW: HOSPITAL PARTNER PORTAL */}
              {view === "hospital" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <Card className="lg:col-span-5 p-4 space-y-3">
                    <CardHead title="Hospital Verification Registry" sub="Only verified NABH/JCI hospitals receive cases" className="px-0 pt-0" />
                    {(bundle?.hospitals ?? []).map((h) => (
                      <div key={h.id} className="rounded-xl border border-[#E6E8EB] p-3 text-[12.5px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#101418]">{h.displayName}</span>
                          <Badge tone={h.verificationStatus === "verified" ? "green" : "amber"}>
                            {h.verificationStatus}
                          </Badge>
                        </div>
                        <div className="text-[#64748B] mt-0.5">
                          {h.city} · Accreditation: {h.accreditationBody ?? "Unverified"} {h.accreditationRef ?? ""}
                        </div>
                      </div>
                    ))}
                  </Card>

                  <Card className="lg:col-span-7 p-5 space-y-4">
                    <CardHead
                      title="Submit Structured Hospital Quotation"
                      sub="Clinical authorization required · Provisional estimates marked explicitly"
                      className="px-0 pt-0"
                    />
                    {activeCase ? (
                      <div className="space-y-3">
                        <div className="rounded-lg bg-[#F2F9F8] p-3 text-[13px]">
                          Assigned Case: <strong>{activeCase.caseNumber}</strong> · {activeCase.patientName} ({activeCase.countryCode}) —{" "}
                          {activeCase.procedureRequested}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
                          <label className="flex flex-col gap-1">
                            Procedure Plan Title
                            <input
                              value={quoteProc}
                              onChange={(e) => setQuoteProc(e.target.value)}
                              className="h-9 rounded-lg border border-[#C7CDD1] px-2.5"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            Procedure Charges (USD cents minor, e.g. 540000 = $5,400)
                            <input
                              value={quoteMinorUsd}
                              onChange={(e) => setQuoteMinorUsd(e.target.value)}
                              className="h-9 rounded-lg border border-[#C7CDD1] px-2.5"
                            />
                          </label>
                        </div>
                        <Button
                          variant="primary"
                          onClick={() =>
                            runCaseAction(
                              {
                                action: "submit_quote",
                                caseId: activeCase.id,
                                hospitalId: session?.hospitalId ?? "hosp-indraprastha-heart",
                                doctorName: "Dr. R. Subramanian",
                                procedureName: quoteProc,
                                consultationMinor: 15000,
                                investigationsMinor: 40000,
                                procedureMinor: Number(quoteMinorUsd) || 540000,
                                roomIcuMinor: 85000,
                                medicinesConsumablesMinor: 55000,
                                expectedStayDays: 7,
                                expectedRecoveryDays: 14,
                                priceNature: "provisional_estimate",
                                authorizedBy: session?.name ?? "Hospital Clinical Desk",
                              },
                              "Submitted itemized hospital quotation for operator review.",
                            )
                          }
                        >
                          Submit Authorized Hospital Quotation
                        </Button>
                      </div>
                    ) : (
                      <div className="text-[13px] text-[#64748B]">No patient cases assigned to this hospital yet.</div>
                    )}
                  </Card>
                </div>
              )}

              {/* VIEW: INTERNATIONAL AGENT & REFERRAL PARTNER PORTAL */}
              {view === "agent" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <Card className="lg:col-span-5 p-5 space-y-3">
                    <CardHead title="Partner Profile & Referral Tracking" sub="Agreement & territory eligibility" className="px-0 pt-0" />
                    {(bundle?.agents ?? []).map((a) => (
                      <div key={a.id} className="rounded-xl border border-[#E6E8EB] p-3.5 text-[12.5px] space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#101418]">{a.name} ({a.organizationName})</span>
                          <Badge tone={a.verificationStatus === "verified" ? "green" : "amber"}>{a.verificationStatus}</Badge>
                        </div>
                        <div>Country / Territory: {a.countryCode} · {a.territory}</div>
                        <div>Agreement Signed: <strong>{a.agreementSigned ? `Yes (${a.agreementRef})` : "No — commission held"}</strong></div>
                        <div>Tracked Link: <code className="bg-[#F5F6F7] px-1.5 py-0.5 rounded">/globalcare?ref={a.referralSlug}</code></div>
                        <div>Configured Commission Rate: <strong>{(a.rateBps / 100).toFixed(2)}%</strong> of net collected coordination fees</div>
                      </div>
                    ))}
                  </Card>

                  <Card className="lg:col-span-7 p-5 space-y-3">
                    <CardHead
                      title="Commission Eligibility Ledger"
                      sub="Verified agreements + net non-refunded collections only"
                      className="px-0 pt-0"
                    />
                    <table className="w-full text-left border-collapse text-[12.5px]">
                      <thead>
                        <tr className="border-b border-[#E6E8EB] text-[#64748B]">
                          <th className="py-2">Invoice</th>
                          <th className="py-2">Eligible Base</th>
                          <th className="py-2">Commission</th>
                          <th className="py-2">Status / Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(bundle?.commissions ?? []).map((c) => (
                          <tr key={c.id} className="border-b border-[#E6E8EB]/60">
                            <td className="py-2 font-medium">{c.invoiceId.slice(0, 12)}</td>
                            <td className="py-2">{MINOR(c.eligibleBaseMinor, c.currency)}</td>
                            <td className="py-2 font-bold text-[#0B5E5B]">{MINOR(c.commissionMinor, c.currency)}</td>
                            <td className="py-2">
                              <Badge tone={c.eligible ? "green" : "amber"}>{c.payoutStatus}</Badge>
                              {c.ineligibleReason && <div className="text-[11px] text-[#94570A]">{c.ineligibleReason}</div>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Card>
                </div>
              )}

              {/* VIEW: MEDORO SUPER ADMIN CONTROL CENTER & ANALYTICS */}
              {view === "admin" && adminData && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Multi-Tenant SaaS Organizations & Provisioning */}
                    <Card className="lg:col-span-6 p-5 space-y-3">
                      <CardHead title="Multi-Tenant SaaS Operators" sub="Strict database tenantId boundary across all operators" className="px-0 pt-0" />
                      {adminData.tenants.map((t) => (
                        <div key={t.id} className="rounded-xl border border-[#E6E8EB] p-3 text-[12.5px] flex items-center justify-between gap-3">
                          <div>
                            <div className="font-bold text-[#101418]">{t.name}</div>
                            <div className="text-[#64748B]">
                              Slug: <code>{t.slug}</code> · Mode: {t.operatingMode} · Hospitals: {t.verifiedHospitalCount}/{t.hospitalCount} · Cases: {t.caseCount}
                            </div>
                          </div>
                          <Badge tone={t.planTier === "enterprise" ? "purple" : "teal"}>{t.planTier}</Badge>
                        </div>
                      ))}

                      <div className="pt-2 border-t border-[#E6E8EB] flex flex-wrap gap-2">
                        <input
                          value={newTenantName}
                          onChange={(e) => setNewTenantName(e.target.value)}
                          placeholder="New Facilitator SaaS Org Name"
                          className="flex-1 h-9 rounded-lg border border-[#C7CDD1] px-2.5 text-[12.5px]"
                        />
                        <input
                          value={newTenantSlug}
                          onChange={(e) => setNewTenantSlug(e.target.value)}
                          placeholder="slug-id"
                          className="w-36 h-9 rounded-lg border border-[#C7CDD1] px-2.5 text-[12.5px]"
                        />
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={async () => {
                            const res = await fetch("/api/globalcare/admin", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                action: "provision_tenant",
                                name: newTenantName || "CareBridge Africa SaaS",
                                slug: newTenantSlug || `carebridge-${Date.now().toString().slice(-4)}`,
                                planTier: "growth",
                              }),
                            });
                            if (res.ok) {
                              setNotice({ kind: "ok", text: "Provisioned new isolated multi-tenant SaaS organization." });
                              setNewTenantName("");
                              setNewTenantSlug("");
                              await loadAll();
                            }
                          }}
                        >
                          + Provision SaaS Tenant
                        </Button>
                      </div>
                    </Card>

                    {/* Configurable Unit-Economics Scenario Calculator */}
                    <Card className="lg:col-span-6 p-5 space-y-3">
                      <CardHead
                        title="Configurable Business & SaaS Scenario Modeler"
                        sub="Competitor margins & CAC are undisclosed; configure transparent assumptions"
                        className="px-0 pt-0"
                      />
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[12px]">
                        <label className="flex flex-col gap-1">
                          Monthly Enquiries
                          <input type="number" value={scEnquiries} onChange={(e) => setScEnquiries(Number(e.target.value))} className="h-8 rounded border border-[#C7CDD1] px-2" />
                        </label>
                        <label className="flex flex-col gap-1">
                          Conversion %
                          <input type="number" value={scConvPct} onChange={(e) => setScConvPct(Number(e.target.value))} className="h-8 rounded border border-[#C7CDD1] px-2" />
                        </label>
                        <label className="flex flex-col gap-1">
                          Assumed Avg Bill ($)
                          <input type="number" value={scAvgBill} onChange={(e) => setScAvgBill(Number(e.target.value))} className="h-8 rounded border border-[#C7CDD1] px-2" />
                        </label>
                        <label className="flex flex-col gap-1">
                          Coord. Margin %
                          <input type="number" value={scMarginPct} onChange={(e) => setScMarginPct(Number(e.target.value))} className="h-8 rounded border border-[#C7CDD1] px-2" />
                        </label>
                        <label className="flex flex-col gap-1">
                          SaaS Tenants Active
                          <input type="number" value={scSaasTenants} onChange={(e) => setScSaasTenants(Number(e.target.value))} className="h-8 rounded border border-[#C7CDD1] px-2" />
                        </label>
                        <div className="flex items-end">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              const res = await fetch("/api/globalcare/admin", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "compute_scenario",
                                  monthlyQualifiedEnquiries: scEnquiries,
                                  conversionRatePct: scConvPct,
                                  assumedAvgHospitalBillUsd: scAvgBill,
                                  assumedCoordinationMarginPct: scMarginPct,
                                  assumedAgentSharePct: 15,
                                  assumedPaidAcquisitionCacUsd: 210,
                                  saasTenantsActive: scSaasTenants,
                                  avgSaasMrrUsd: 799,
                                }),
                              });
                              const j = await res.json();
                              if (j.projection) setScResult(j.projection);
                            }}
                          >
                            Recalculate Model
                          </Button>
                        </div>
                      </div>
                      {scResult && (
                        <div className="rounded-xl bg-[#F2F9F8] border border-[#0B5E5B]/20 p-3 text-[12.5px] space-y-1">
                          <div>
                            Projected Monthly Contribution: <strong className="text-[#0B5E5B]">${scResult.projectedNetOperatorContributionUsd.toLocaleString("en-US")}/mo</strong>{" "}
                            ({scResult.projectedMonthlyBookings} cases + ${scResult.projectedSaaSMrrUsd.toLocaleString("en-US")} SaaS MRR)
                          </div>
                          <div className="text-[11px] text-[#64748B]">{scResult.disclaimer}</div>
                        </div>
                      )}
                    </Card>
                  </div>

                  {/* External Adapters Honest Status & AI 14-Agent Controls */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <Card className="lg:col-span-6 p-5 space-y-2.5">
                      <CardHead
                        title="External Integration Adapters & Honest Readiness"
                        sub="Never fakes live GDS flights or unconfigured external APIs"
                        className="px-0 pt-0"
                      />
                      {adminData.adapters.map((ad) => (
                        <div key={ad.id} className="rounded-lg border border-[#E6E8EB] p-2.5 text-[12px] flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-[#101418]">{ad.name}</div>
                            <div className="text-[#64748B]">{ad.notes}</div>
                          </div>
                          <Badge tone={ad.status === "configured_live" ? "green" : "amber"}>
                            {ad.activeModeLabel}
                          </Badge>
                        </div>
                      ))}
                    </Card>

                    <Card className="lg:col-span-6 p-5 space-y-2">
                      <CardHead title="14 AI Agents Governance & Controls" sub="Toggle tenant agents · human clinical/legal gates enforced" className="px-0 pt-0" />
                      <div className="max-h-[340px] overflow-y-auto space-y-1.5">
                        {adminData.agents.map((ag) => (
                          <div key={ag.key} className="flex items-center justify-between gap-2 rounded-lg border border-[#E6E8EB] px-3 py-2 text-[12px]">
                            <div>
                              <div className="font-semibold text-[#101418]">{ag.displayName}</div>
                              <div className="text-[#64748B] text-[11px]">{ag.scope}</div>
                            </div>
                            <Button
                              size="sm"
                              variant={ag.enabled ? "soft" : "outline"}
                              onClick={async () => {
                                await fetch("/api/globalcare/admin", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    action: "toggle_ai_agent",
                                    agentKey: ag.key,
                                    enabled: !ag.enabled,
                                  }),
                                });
                                await loadAll();
                              }}
                            >
                              {ag.enabled ? "Enabled" : "Disabled"}
                            </Button>
                          </div>
                        ))}
                      </div>
                    </Card>
                  </div>

                  {/* Marketing Country Attribution Chart */}
                  <Card className="p-5">
                    <CardHead title="International Country Acquisition & Conversion Analytics" sub="Attributed UTM enquiries & bookings" className="px-0 pt-0" />
                    <div className="h-[220px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={bundle?.campaigns ?? []}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E6E8EB" />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="leadsCount" fill="#0B5E5B" name="Qualified Leads" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="bookingsCount" fill="#2459C9" name="Confirmed Bookings" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>
                </div>
              )}

              {/* Shared Finance Invoices & Audit Stream */}
              {(view === "operator" || view === "admin") && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <Card className="lg:col-span-6 p-4 space-y-2.5">
                    <CardHead
                      title="Finance & Settlement Ledger (Model A vs Model B)"
                      sub="Hospital-direct bills cleanly isolated from coordination fees"
                      className="px-0 pt-0"
                    />
                    {(bundle?.invoices ?? []).map((inv) => (
                      <div key={inv.id} className="rounded-lg border border-[#E6E8EB] p-3 text-[12px] flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-[#101418]">
                            {inv.invoiceNo} · {inv.financeModel}
                          </div>
                          <div className="text-[#64748B]">
                            Total Tracked: {MINOR(inv.totalMinor, inv.currency)} · Paid: {MINOR(inv.paidMinor, inv.currency)} · Status: {inv.status}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            runCaseAction(
                              {
                                action: "record_payment",
                                invoiceId: inv.id,
                                collectedDeltaMinor: Math.max(0, inv.totalMinor - inv.paidMinor) || 10000,
                                agentId: inv.agentId,
                              },
                              `Recorded collection & re-evaluated agent commission for ${inv.invoiceNo}`,
                            )
                          }
                        >
                          <CreditCard size={13} /> Record Collection
                        </Button>
                      </div>
                    ))}
                  </Card>

                  <Card className="lg:col-span-6 p-4 space-y-2">
                    <CardHead title="Traceable Audit & AI Governance Log" sub="Immutable action record per tenant" className="px-0 pt-0" />
                    <div className="max-h-[240px] overflow-y-auto space-y-1.5 text-[11.5px]">
                      {(bundle?.auditLogs ?? []).map((log) => (
                        <div key={log.id} className="rounded border border-[#E6E8EB] px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <span>
                            <strong className="text-[#0B5E5B]">{log.action}</strong> · {log.entity} ({log.actorRole})
                          </span>
                          <span className="text-[#64748B] shrink-0 flex items-center gap-1">
                            <Clock size={11} /> {log.createdAt.slice(11, 19)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
