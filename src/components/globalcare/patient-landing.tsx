"use client";

import { useMemo, useState } from "react";
import { CareGlobe } from "./care-globe";
import "./patient-landing.css";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  Download,
  FileText,
  HeartHandshake,
  HeartPulse, Bone, Ribbon, Brain, Eye, Droplet, Activity, Smile, Baby, Sparkle,
  Plane,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,

} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import type { CountryProfile, CurrencySnapshot, EstimateResult } from "@/domain/globalcare/estimator";
import { calculateTreatmentAndTripEstimate } from "@/domain/globalcare/estimator";
import { recommendVerifiedHospitals, type HospitalMatchCandidate } from "@/domain/globalcare/matching";
import { GC_SPECIALTIES } from "@/domain/globalcare/types";

interface Props {
  initialHospitals: HospitalMatchCandidate[];
  countries: CountryProfile[];
  currencies: CurrencySnapshot[];
}

const fmtNum = (n: number, cur = "USD") => n.toLocaleString(cur === "INR" ? "en-IN" : "en-US");

export function GlobalCarePatientLanding({ initialHospitals, countries, currencies }: Props) {
  // Interactive Discovery & Transparent Recommendation State
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSpecialty, setSelectedSpecialty] = useState("cardiac");
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("English");
  const [compareIds, setCompareIds] = useState<string[]>([
    initialHospitals[0]?.id ?? "",
    initialHospitals[1]?.id ?? "",
  ].filter(Boolean));

  // Interactive AI Treatment & Complete Trip Cost Estimator (Guest Accessible)
  const activeSpecObj = useMemo(
    () => GC_SPECIALTIES.find((s) => s.slug === selectedSpecialty) ?? GC_SPECIALTIES[0],
    [selectedSpecialty],
  );
  const [selectedProcedure, setSelectedProcedure] = useState(GC_SPECIALTIES[0].exampleProcedures[0]);
  const [countryCode, setCountryCode] = useState("BD");
  const [estCity, setEstCity] = useState("New Delhi");
  const [budgetTier, setBudgetTier] = useState<"economy" | "standard" | "premium" | "custom">("standard");
  const [attendants, setAttendants] = useState(1);
  const [hospitalDays, setHospitalDays] = useState(GC_SPECIALTIES[0].typicalStayDays[1]);
  const [customNightUsd, setCustomNightUsd] = useState(65);
  const [includeFlights, setIncludeFlights] = useState(true);
  const [includeInterpreter, setIncludeInterpreter] = useState(true);
  const [currency, setCurrency] = useState("USD");
  const [contingencyPct, setContingencyPct] = useState(10);
  const [recoveryDays, setRecoveryDays] = useState(14);
  const [savedEstimates, setSavedEstimates] = useState<{ id: string; summary: string; currency: string; totalRange: string }[]>([]);
  const [attachedEstimateSummary, setAttachedEstimateSummary] = useState<string | null>(null);

  const selectSpecialtySafely = (slug: string) => {
    const spec = GC_SPECIALTIES.find((s) => s.slug === slug) ?? GC_SPECIALTIES[0];
    setSelectedSpecialty(slug);
    setSelectedProcedure(spec.exampleProcedures[0] ?? "");
    setHospitalDays(spec.typicalStayDays[1]);
    setRecoveryDays(spec.typicalRecoveryDays);
  };

  // Patient Enquiry & Consent Submission State
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [procedureNotes, setProcedureNotes] = useState("");
  const [shareConsent, setShareConsent] = useState(true);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{ caseNumber: string; leadScore: number; stage: string } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const estimate: EstimateResult = useMemo(
    () =>
      calculateTreatmentAndTripEstimate({
        countryCode,
        specialtySlug: selectedSpecialty,
        procedureName: selectedProcedure,
        city: estCity,
        budgetTier,
        attendants,
        hospitalDaysOverride: hospitalDays,
        accommodationPerNightUsdOverride: budgetTier === "custom" ? customNightUsd : undefined,
        includeFlights,
        includeInterpreter,
        currency,
        contingencyPercent: contingencyPct,
        recoveryDaysOverride: recoveryDays,
      }),
    [countryCode, selectedSpecialty, selectedProcedure, estCity, budgetTier, attendants, hospitalDays, customNightUsd, includeFlights, includeInterpreter, currency, contingencyPct, recoveryDays],
  );

  const filteredSpecialties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return GC_SPECIALTIES;
    return GC_SPECIALTIES.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.exampleProcedures.some((p) => p.toLowerCase().includes(q)),
    );
  }, [searchQuery]);

  const recommendations = useMemo(
    () =>
      recommendVerifiedHospitals(initialHospitals, {
        specialtySlug: selectedSpecialty,
        preferredCity: selectedCity || undefined,
        preferredLanguage: selectedLanguage,
      }),
    [initialHospitals, selectedSpecialty, selectedCity, selectedLanguage],
  );

  const comparedHospitals = useMemo(
    () => initialHospitals.filter((h) => compareIds.includes(h.id)),
    [initialHospitals, compareIds],
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : [...prev.slice(1), id],
    );
  };

  const downloadPdfUrl =
    `/api/globalcare/estimate?country=${encodeURIComponent(countryCode)}` +
    `&specialty=${encodeURIComponent(selectedSpecialty)}` +
    `&procedure=${encodeURIComponent(selectedProcedure)}` +
    `&city=${encodeURIComponent(estCity)}` +
    `&tier=${budgetTier}&attendants=${attendants}` +
    `&hospitalDays=${hospitalDays}&recoveryDays=${recoveryDays}` +
    `${budgetTier === "custom" ? `&accommodationUsd=${customNightUsd}` : ""}` +
    `&includeFlights=${includeFlights}&includeInterpreter=${includeInterpreter}` +
    `&contingency=${contingencyPct}&currency=${currency}&format=pdf`;

  const handleSaveEstimateAndAttach = () => {
    const rangeStr = `${estimate.currency.symbol}${fmtNum(estimate.totalTarget[0], estimate.currency.currency)}–${estimate.currency.symbol}${fmtNum(estimate.totalTarget[1], estimate.currency.currency)}`;
    const summary = `${selectedProcedure} (${countryCode} -> ${estCity}, ${estimate.totalDaysInIndia}d, ${rangeStr} ${estimate.currency.currency})`;
    const item = {
      id: `EST-${Date.now().toString().slice(-4)}`,
      summary,
      currency: estimate.currency.currency,
      totalRange: rangeStr,
    };
    setSavedEstimates((prev) => [item, ...prev.slice(0, 2)]);
    setAttachedEstimateSummary(summary);
    setProcedureNotes((prev) =>
      prev.trim()
        ? prev
        : `Saved Estimate ${item.id}: ${summary}. Requesting verified hospital treatment proposals.`,
    );
    document.getElementById("submit-case")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSubmitEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/globalcare/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_enquiry",
          tenantId: "tenant-medoro-direct",
          fullName,
          email,
          phone,
          countryCode,
          preferredLanguage: selectedLanguage.slice(0, 2).toLowerCase(),
          preferredCurrency: currency,
          specialtySlug: selectedSpecialty,
          procedureRequested:
            procedureNotes.trim() ||
            GC_SPECIALTIES.find((s) => s.slug === selectedSpecialty)?.exampleProcedures[0] ||
            "Specialist consultation & quotation",
          cityPreference: estCity,
          budgetTier,
          clinicalHistory: procedureNotes,
          hospitalShareConsent: shareConsent,
          marketingConsent,
          utmCampaign: "global_portal_organic",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Unable to submit case enquiry");
      setSubmitResult({
        caseNumber: json.medicalCase.caseNumber,
        leadScore: json.medicalCase.leadScore,
        stage: json.medicalCase.stage,
      });
      setFullName("");
      setEmail("");
      setPhone("");
      setProcedureNotes("");
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to submit case");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="gc-page">
      <section className="gc-hero">
        <svg className="gc-sky" aria-hidden="true" viewBox="0 0 1440 680" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="gc-stars" width="367" height="271" patternUnits="userSpaceOnUse">
              {Array.from({ length: 42 }, (_, i) => (
                <circle key={i} cx={(i * 137 + i * i) % 367} cy={(i * 73 + i * i * 3) % 271}
                  r={i % 7 === 0 ? 1.35 : 0.75} opacity={0.16 + (i % 6) * 0.09} fill="#208f80" />
              ))}
            </pattern>
          </defs>
          <rect x="-200" y="-120" width="1840" height="920" fill="url(#gc-stars)" />
          {["M-80 540 Q580 910 1540 35", "M-80 630 Q730 870 1530 145", "M230 -70 Q1010 325 1510 18"].map((d) => (
            <g key={d} fill="none" stroke="#008575">
              <path d={d} opacity=".14" />
              <path className="gc-trail" d={d} pathLength="1000" strokeLinecap="round" strokeWidth="2" />
            </g>
          ))}
        </svg>
        <div className="gc-intro">
          <div className="gc-copy">
            <div className="gc-kicker"><Plane size={17} /> International patient services</div>
            <h1>Medical care in India, <em>planned from home.</em></h1>
            <p>Compare verified hospitals, estimate your treatment and travel costs, and plan your recovery with MEDORO GlobalCare.</p>
            <div className="gc-actions">
              <a href="#estimator"><Calculator size={18} /> Estimate my costs</a>
              <a href="#hospitals">Explore hospitals <ArrowRight size={17} /></a>
            </div>
            <small><ShieldCheck size={16} /> Free estimates without signing up</small>
          </div>
          <CareGlobe />
        </div>
      </section>
      <nav className="gc-steps" aria-label="Plan your care">
        {["Choose treatment", "Plan your budget", "Compare hospitals", "Submit your case"].map((label, i) => (
          <a key={label} href={["#specialties", "#estimator", "#hospitals", "#submit-case"][i]}>
            <span>0{i+1}</span>{label}<ArrowRight size={16} />
          </a>
        ))}
      </nav>
      <section id="specialties" className="max-w-[1320px] mx-auto px-6 max-[640px]:px-4">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
          <div>
            <div className="gc-kicker">01 / Treatments
              <svg className="gc-pulse" viewBox="0 0 160 32" aria-hidden="true">
                <path pathLength="100" d="M0 17 H32 Q39 5 46 17 H60 L66 24 74 2 81 30 88 17 H104 Q113 3 122 17 H160" />
              </svg>
            </div>
            <h2>What care do you need?</h2>
            <p className="text-sm text-slate-600 mt-2">Choose a specialty to update your estimate and hospital matches.</p>
          </div>
          <label className="gc-search">
            <Search size={18} />
            <input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search treatments or specialties" aria-label="Search treatments or medical specialties" />
          </label>
        </div>
        {!filteredSpecialties.length && <p role="status">No matching specialties. Try another treatment or <button className="underline" onClick={() => setSearchQuery("")}>clear the search</button>.</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {filteredSpecialties.map((s) => {
            const Icon = [HeartPulse, Bone, Ribbon, Brain, Eye, Droplet, Activity, Smile, Baby, Sparkle][GC_SPECIALTIES.indexOf(s)] ?? Activity;
            const active = s.slug === selectedSpecialty;
            return (
              <button
                key={s.slug}
                aria-pressed={active}
                type="button"
                onClick={() => selectSpecialtySafely(s.slug)}
                className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                  active
                    ? "border-[#0B5E5B] bg-[#F2F9F8] shadow-xs"
                    : "border-[#E2E4E1] bg-white hover:border-[#0B5E5B]/50"
                }`}
              >
                <Icon size={24} strokeWidth={1.65} className="mb-4 text-teal-700" />
                <div className={`text-[13.5px] font-bold ${active ? "text-[#0B5E5B]" : "text-[#101418]"}`}>
                  {s.name}
                </div>
                <div className="mt-1 text-[12px] text-[#64748B] line-clamp-2">
                  {s.exampleProcedures.join(" · ")}
                </div>
                <div className="mt-2 text-[11.5px] font-medium text-[#3F4752]">
                  Typical inpatient stay: {s.typicalStayDays[0]}–{s.typicalStayDays[1]} days
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. AI Treatment + Complete Trip Cost Estimator (Guest Accessible, Real-Time + PDF Export) */}
      <section id="estimator" className="bg-[#F8F7F4] border-b border-[#E2E4E1] py-12">
        <div className="max-w-[1320px] mx-auto px-6 max-[640px]:px-4">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#0B5E5B]">
                <Sparkles size={14} aria-hidden /> 02 / Cost estimator
              </div>
              <h2 className="m-0 mt-1 text-[30px] font-bold text-[#101418]">
                Plan your treatment and travel budget
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="md" onClick={handleSaveEstimateAndAttach}>
                Save &amp; request a plan
              </Button>
              <a
                href={downloadPdfUrl}
                className="inline-flex items-center gap-2 rounded-xl bg-[#101418] hover:bg-[#0B5E5B] text-white px-4 py-2.5 text-[13.5px] font-semibold no-underline transition-colors"
              >
                <Download size={15} aria-hidden />
                Download PDF Estimate
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Controls Column */}
            <Card className="lg:col-span-5 p-5 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
                  Treatment Specialty
                  <select
                    aria-label="Treatment Specialty"
                    value={selectedSpecialty}
                    onChange={(e) => selectSpecialtySafely(e.target.value)}
                    className="h-10 rounded-lg border border-[#C7CDD1] bg-white px-3 text-[13.5px] text-[#101418]"
                  >
                    {GC_SPECIALTIES.map((s) => (
                      <option key={s.slug} value={s.slug}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
                  Specific Procedure
                  <select
                    aria-label="Specific Procedure"
                    value={selectedProcedure}
                    onChange={(e) => setSelectedProcedure(e.target.value)}
                    className="h-10 rounded-lg border border-[#C7CDD1] bg-white px-3 text-[13.5px] text-[#101418]"
                  >
                    {activeSpecObj.exampleProcedures.map((proc) => (
                      <option key={proc} value={proc}>
                        {proc}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
                  Origin Country
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="h-10 rounded-lg border border-[#C7CDD1] bg-white px-3 text-[13.5px] text-[#101418]"
                  >
                    {countries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
                  Preferred Indian City
                  <select
                    value={estCity}
                    onChange={(e) => setEstCity(e.target.value)}
                    className="h-10 rounded-lg border border-[#C7CDD1] bg-white px-3 text-[13.5px] text-[#101418]"
                  >
                    {["New Delhi", "Gurugram", "Mumbai", "Chennai", "Bengaluru", "Hyderabad", "Kolkata"].map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
                  Budget / Stay Scenario
                  <select
                    value={budgetTier}
                    onChange={(e) => setBudgetTier(e.target.value as typeof budgetTier)}
                    className="h-10 rounded-lg border border-[#C7CDD1] bg-white px-3 text-[13.5px] text-[#101418]"
                  >
                    <option value="economy">Economy Scenario</option>
                    <option value="standard">Standard Balanced</option>
                    <option value="premium">Premium Recovery Suite</option>
                    <option value="custom">Custom Parameters</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
                  Display Currency
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="h-10 rounded-lg border border-[#C7CDD1] bg-white px-3 text-[13.5px] text-[#101418]"
                  >
                    {currencies.map((cur) => (
                      <option key={cur.currency} value={cur.currency}>
                        {cur.currency} ({cur.symbol.trim()})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
                  Accompanying Attendants: {attendants}
                  <input
                    type="range"
                    min={0}
                    max={4}
                    value={attendants}
                    onChange={(e) => setAttendants(Number(e.target.value))}
                    className="accent-[#0B5E5B]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
                  Hospital Inpatient Stay: {hospitalDays} days
                  <input
                    type="range"
                    min={1}
                    max={30}
                    value={hospitalDays}
                    onChange={(e) => setHospitalDays(Number(e.target.value))}
                    className="accent-[#0B5E5B]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
                  Outpatient Recovery Stay: {recoveryDays} days
                  <input
                    type="range"
                    min={3}
                    max={35}
                    value={recoveryDays}
                    onChange={(e) => setRecoveryDays(Number(e.target.value))}
                    className="accent-[#0B5E5B]"
                  />
                </label>

                {budgetTier === "custom" && (
                  <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
                    Custom Hotel Rate: ${customNightUsd}/night
                    <input
                      type="range"
                      min={20}
                      max={400}
                      step={5}
                      value={customNightUsd}
                      onChange={(e) => setCustomNightUsd(Number(e.target.value))}
                      className="accent-[#0B5E5B]"
                    />
                  </label>
                )}

                <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
                  Contingency Reserve: {contingencyPct}%
                  <input
                    type="range"
                    min={0}
                    max={25}
                    step={5}
                    value={contingencyPct}
                    onChange={(e) => setContingencyPct(Number(e.target.value))}
                    className="accent-[#0B5E5B]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-[13px] text-[#1F2328]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeFlights}
                    onChange={(e) => setIncludeFlights(e.target.checked)}
                    className="accent-[#0B5E5B]"
                  />
                  Include indicative flights
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeInterpreter}
                    onChange={(e) => setIncludeInterpreter(e.target.checked)}
                    className="accent-[#0B5E5B]"
                  />
                  Include medical interpreter
                </label>
              </div>

              {/* Assumptions & FX Disclosure */}
              <div className="rounded-xl border border-[#E2E4E1] bg-[#F8FAF9] p-3.5 text-[12px] text-[#4B5563] space-y-1.5">
                <div className="font-semibold text-[#101418] flex items-center gap-1.5">
                  <AlertTriangle size={14} className="text-[#94570A]" aria-hidden />
                  Calculation Basis &amp; Transparency
                </div>
                {estimate.assumptions.map((a) => (
                  <p key={a} className="m-0 leading-[1.45]">
                    • {a}
                  </p>
                ))}
              </div>
            </Card>

            {/* Itemized Cost Breakdown */}
            <Card className="lg:col-span-7 overflow-hidden">
              <div className="bg-[#101418] text-white p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-[11.5px] uppercase tracking-[0.14em] text-[#A7F3D0] font-semibold">
                    Total Estimated Medical + Travel Budget ({estimate.currency.currency})
                  </div>
                  <div key={estimate.totalTarget.join("-") + currency} className="gc-total text-[28px] font-bold mt-0.5 tabular-nums">
                    {estimate.currency.symbol}
                    {fmtNum(estimate.totalTarget[0], estimate.currency.currency)} – {estimate.currency.symbol}
                    {fmtNum(estimate.totalTarget[1], estimate.currency.currency)}
                  </div>
                  <div className="text-[12px] text-white/75 mt-0.5">
                    INR Equivalent: ₹{fmtNum(estimate.totalInr[0], "INR")} – ₹{fmtNum(estimate.totalInr[1], "INR")} ·{" "}
                    {estimate.totalDaysInIndia} total days ({estimate.hospitalDays} inpatient + {estimate.recoveryDays} recovery)
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 text-right text-[12px]">
                  <span className="rounded-full bg-white/15 px-3 py-1">
                    Medical: {estimate.currency.symbol}
                    {fmtNum(estimate.medicalSubtotalTarget[0], estimate.currency.currency)}–{estimate.currency.symbol}
                    {fmtNum(estimate.medicalSubtotalTarget[1], estimate.currency.currency)}
                  </span>
                  <span className="rounded-full bg-white/10 px-3 py-1">
                    Travel &amp; Stay: {estimate.currency.symbol}
                    {fmtNum(estimate.nonMedicalSubtotalTarget[0], estimate.currency.currency)}–{estimate.currency.symbol}
                    {fmtNum(estimate.nonMedicalSubtotalTarget[1], estimate.currency.currency)}
                  </span>
                </div>
              </div>

              <div className="gc-stay">
                <div><strong>{estimate.hospitalDays} inpatient days</strong>
                  <span>{estimate.recoveryDays} recovery days</span>
                </div>
                <div className="gc-duration" aria-hidden="true">
                  <i style={{ flexGrow: estimate.hospitalDays }} />
                  <i style={{ flexGrow: estimate.recoveryDays }} />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[#E2E4E1] bg-[#F8F7F4] text-[#4B5563]">
                      <th className="py-2.5 px-4 font-semibold">Expense Category</th>
                      <th className="py-2.5 px-3 font-semibold">Segment</th>
                      <th className="py-2.5 px-3 font-semibold">Source Type</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Range ({estimate.currency.currency})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {estimate.lines.map((line) => (
                      <tr key={line.key} className="border-b border-[#E2E4E1]/70 hover:bg-[#F8FAF9]">
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-[#101418]">{line.label}</div>
                          <div className="text-[11.5px] text-[#64748B]">{line.basisNote}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge tone={line.category === "medical" ? "teal" : line.category === "contingency" ? "amber" : "blue"}>
                            {line.category === "medical" ? "Medical" : line.category === "contingency" ? "Reserve" : "Travel / Stay"}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-[11.5px] text-[#64748B]">
                          {line.priceSource === "hospital_catalogue_range" ? "Specialty Range" : "Indicative Estimate"}
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold tabular-nums text-[#101418]">
                          {estimate.currency.symbol}
                          {fmtNum(line.lowTarget, estimate.currency.currency)} – {estimate.currency.symbol}
                          {fmtNum(line.highTarget, estimate.currency.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="p-3.5 bg-[#FFFBEB] border-t border-[#FDE68A] text-[12px] text-[#92400E]">
                {estimate.disclaimer}
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* 4. Transparent Verified Hospital Recommendation & Side-by-Side Comparison */}
      <section id="hospitals" className="max-w-[1320px] mx-auto px-6 max-[640px]:px-4 py-12 border-b border-[#E2E4E1]">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#0B5E5B]">
              03 / Verified hospitals
            </div>
            <h2 className="m-0 mt-1 text-[28px] font-bold text-[#101418]">
              Compare hospitals in India
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter hospitals by city"
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="h-9 rounded-lg border border-[#C7CDD1] bg-white px-3 text-[13px]"
            >
              <option value="">All Indian Cities</option>
              <option value="New Delhi">New Delhi</option>
              <option value="Chennai">Chennai</option>
              <option value="Bengaluru">Bengaluru</option>
            </select>
            <select
              aria-label="Filter by desk language"
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              className="h-9 rounded-lg border border-[#C7CDD1] bg-white px-3 text-[13px]"
            >
              {["English", "Arabic", "Bengali", "French", "Russian", "Hindi"].map((lang) => (
                <option key={lang} value={lang}>
                  Desk Language: {lang}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="gc-hospital-scene" aria-hidden="true">
          <div />
          <svg viewBox="0 0 500 140" preserveAspectRatio="none">
            <path d="M-10 110 C145 125 160 10 262 65 S420 110 510 20" pathLength="100" />
          </svg>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {recommendations.map((rec) => {
            const isComp = compareIds.includes(rec.hospital.id);
            return (
              <Card key={rec.hospital.id} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Badge tone="green">Verified · {rec.hospital.accreditationBody}</Badge>
                    <span className="gc-score">
                      <svg viewBox="0 0 40 40" aria-hidden="true">
                        <circle cx="20" cy="20" r="17" />
                        <circle cx="20" cy="20" r="17" pathLength="100" strokeDasharray={`${rec.score} 100`} />
                      </svg>
                      Match {rec.score}/100
                    </span>
                  </div>
                  <h3 className="mt-2.5 mb-1 text-[17px] font-bold text-[#101418]">
                    {rec.hospital.displayName}
                  </h3>
                  <div className="text-[12.5px] text-[#64748B]">
                    {rec.hospital.city}, {rec.hospital.state} · Ref: {rec.hospital.accreditationRef ?? "Verified"}
                  </div>

                  {rec.indicativeRangeInr && (
                    <div className="mt-3 rounded-lg bg-[#F8FAF9] border border-[#E2E4E1] p-2.5 text-[12.5px]">
                      <div className="font-semibold text-[#101418]">{rec.matchingPackage?.procedureName}</div>
                      <div className="text-[#0B5E5B] font-bold mt-0.5">
                        Indicative Package: ₹{fmtNum(rec.indicativeRangeInr[0], "INR")} – ₹{fmtNum(rec.indicativeRangeInr[1], "INR")}
                      </div>
                    </div>
                  )}

                  <ul className="mt-3 mb-0 pl-4 text-[12px] text-[#4B5563] space-y-1">
                    {rec.matchReasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E2E4E1]">
                  <Button
                    variant={isComp ? "primary" : "outline"}
                    size="sm"
                    onClick={() => toggleCompare(rec.hospital.id)}
                  >
                    {isComp ? "Selected for Comparison" : "+ Compare Hospital"}
                  </Button>
                  <a href="#submit-case" className="text-[12.5px] font-semibold text-[#0B5E5B] no-underline hover:underline">
                    Request Proposal →
                  </a>
                </div>
              </Card>
            );
          })}
        </div>

        {comparedHospitals.length > 0 && (
          <Card className="mt-6 overflow-x-auto">
            <CardHead title="Side-by-Side Hospital Comparison" sub="Verified capabilities, languages, SLA & accreditation credentials" />
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-y border-[#E2E4E1] bg-[#F8F7F4]">
                  <th className="py-2.5 px-4 font-semibold">Criterion</th>
                  {comparedHospitals.map((h) => (
                    <th key={h.id} className="py-2.5 px-4 font-semibold text-[#101418]">
                      {h.displayName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-[#E2E4E1]">
                  <td className="py-2 px-4 font-medium text-[#64748B]">Accreditation Verification</td>
                  {comparedHospitals.map((h) => (
                    <td key={h.id} className="py-2 px-4">{h.accreditationBody} ({h.accreditationRef})</td>
                  ))}
                </tr>
                <tr className="border-b border-[#E2E4E1]">
                  <td className="py-2 px-4 font-medium text-[#64748B]">Avg Quote Response Time</td>
                  {comparedHospitals.map((h) => (
                    <td key={h.id} className="py-2 px-4">{h.avgResponseHours} hours (SLA {h.responseSlaHours}h)</td>
                  ))}
                </tr>
                <tr className="border-b border-[#E2E4E1]">
                  <td className="py-2 px-4 font-medium text-[#64748B]">Languages Supported</td>
                  {comparedHospitals.map((h) => (
                    <td key={h.id} className="py-2 px-4">{h.languagesSupported.join(", ")}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-4 font-medium text-[#64748B]">Dedicated Intl Beds</td>
                  {comparedHospitals.map((h) => (
                    <td key={h.id} className="py-2 px-4">{h.intlBedsCount} beds</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </Card>
        )}
      </section>

      {/* 5. Medical Visa Guidance, Recovery & Case Submission with Consent */}
      <section id="submit-case" className="max-w-[1320px] mx-auto px-6 max-[640px]:px-4 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div>
            <div className="gc-kicker">04 / Visa and aftercare</div>
            <h2 className="mt-2 mb-2 text-[26px] font-bold text-[#101418]">
              From your first visit to recovery at home
            </h2>
            <p className="m-0 text-[14.5px] leading-[1.6] text-[#4B5563]">
              Once a verified hospital confirms clinical review and you accept a proposal, MEDORO GlobalCare coordinates your invitation letter checklist for India&apos;s official{" "}
              <code className="text-[12.5px] bg-[#F5F6F7] px-1.5 py-0.5 rounded">indianvisaonline.gov.in</code> portal, airport transfers, proximity accommodation, and post-discharge recovery follow-ups back home.
            </p>
          </div>

          <div className="gc-photo" aria-hidden="true" />
          <div className="space-y-3">
            {[
              { icon: Plane, title: "Hospital Visa Invitation Letters", body: "Tracks e-Medical & Medical Attendant eligibility checklists (MEDORO does not represent a govt visa authority)." },
              { icon: FileText, title: "AI Report Indexing (Human-Verified)", body: "Documents uploaded are classified chronologically and marked AI-extracted until reviewed by an authorized clinician." },
              { icon: HeartHandshake, title: "Continuous Post-Return Recovery", body: "Discharge handover to your local physician, scheduled teleconsultations, physiotherapy plans & clinical warning escalation." },
              { icon: ShieldAlert, title: "Compliance & DPDP Privacy", body: "Medical reports are never distributed to partner hospitals or agents without your explicit logged consent." },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="gc-milestone flex items-start gap-3 rounded-xl border border-[#E2E4E1] bg-[#F8FAF9] p-3.5">
                  <Icon size={18} className="text-[#0B5E5B] shrink-0 mt-0.5" aria-hidden />
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#101418]">{item.title}</div>
                    <div className="text-[12px] text-[#64748B] mt-0.5 leading-[1.45]">{item.body}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Case Submission Form */}
        <Card className="lg:col-span-7 p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#0B5E5B]">
                Start Case &amp; Request Hospital Proposals
              </div>
              <h3 className="m-0 text-[20px] font-bold text-[#101418]">
                Submit Patient Treatment Enquiry
              </h3>
            </div>
            <Building2 size={20} className="text-[#0B5E5B]" aria-hidden />
          </div>

          {savedEstimates.length > 0 && (
            <div className="mb-4 rounded-xl border border-[#0B5E5B]/30 bg-[#F2F9F8] p-3 text-[12.5px]">
              <div className="font-semibold text-[#0B5E5B]">Saved Guest Estimates:</div>
              <div className="mt-1 flex flex-wrap gap-2">
                {savedEstimates.map((se) => (
                  <span key={se.id} className="rounded-lg bg-white border border-[#C7CDD1] px-2.5 py-1 text-[12px]">
                    <strong>{se.id}:</strong> {se.summary}
                  </span>
                ))}
              </div>
            </div>
          )}

          {attachedEstimateSummary && (
            <div className="mb-4 rounded-xl border border-[#0B5E5B]/30 bg-[#F2F9F8] p-3 text-[12.5px] text-[#0B5E5B]">
              <strong>Attached Indicative Estimate:</strong> {attachedEstimateSummary}
            </div>
          )}

          {submitResult && (
            <div className="mb-4 rounded-xl border border-[#1E7F4F]/30 bg-[#E6F4EC] p-4 text-[13.5px] text-[#101418]">
              <div className="flex items-center gap-2 font-bold text-[#1E7F4F]">
                <CheckCircle2 size={17} /> Case Registered: {submitResult.caseNumber}
              </div>
              <p className="m-0 mt-1 text-[12.5px]">
                AI Lead Qualification Score: <strong>{submitResult.leadScore}</strong> · Current Stage: <strong>{submitResult.stage}</strong>. Visit the{" "}
                <Link href="/globalcare/portal?view=patient" className="text-[#0B5E5B] font-semibold underline">
                  Patient &amp; Operator Portal
                </Link>{" "}
                to upload medical reports and track verified hospital quotes.
              </p>
            </div>
          )}

          {submitError && (
            <div className="mb-4 rounded-xl border border-[#B3261E]/30 bg-[#FBEAE8] p-3 text-[13px] text-[#B3261E]">
              {submitError}
            </div>
          )}

          <form onSubmit={handleSubmitEnquiry} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
              Patient Full Name *
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Tariq Mahmud Rahman"
                className="h-10 rounded-lg border border-[#C7CDD1] px-3 text-[13.5px] text-[#101418]"
              />
            </label>

            <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
              Email Address *
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="patient@example.org"
                className="h-10 rounded-lg border border-[#C7CDD1] px-3 text-[13.5px] text-[#101418]"
              />
            </label>

            <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
              WhatsApp / Contact Number
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+880-1711-000000"
                className="h-10 rounded-lg border border-[#C7CDD1] px-3 text-[13.5px] text-[#101418]"
              />
            </label>

            <label className="flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
              Medical Specialty
              <select
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value)}
                className="h-10 rounded-lg border border-[#C7CDD1] bg-white px-3 text-[13.5px]"
              >
                {GC_SPECIALTIES.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="sm:col-span-2 flex flex-col gap-1 text-[12.5px] font-medium text-[#3F4752]">
              Procedure / Clinical History Summary *
              <textarea
                required
                rows={3}
                value={procedureNotes}
                onChange={(e) => setProcedureNotes(e.target.value)}
                placeholder="Describe current symptoms, doctor diagnosis from home country, or desired procedure evaluation..."
                className="rounded-lg border border-[#C7CDD1] p-3 text-[13.5px] text-[#101418]"
              />
            </label>

            <div className="sm:col-span-2 space-y-2 rounded-xl border border-[#E2E4E1] bg-[#F8F7F4] p-3.5 text-[12.5px] text-[#3F4752]">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shareConsent}
                  onChange={(e) => setShareConsent(e.target.checked)}
                  className="mt-1 accent-[#0B5E5B]"
                />
                <span>
                  <strong>Explicit Hospital Sharing Consent (DPDP Act):</strong> I authorize MEDORO GlobalCare coordinators to share my uploaded clinical summary solely with selected NABH/JCI verified hospitals for quotation &amp; doctor review.
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="mt-1 accent-[#0B5E5B]"
                />
                <span>Optional: Send educational recovery guides &amp; visa checklist updates via WhatsApp/Email.</span>
              </label>
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
              <Button type="submit" variant="primary" size="lg" disabled={submitting}>
                {submitting ? "Creating Protected Case..." : "Submit Case & Open Journey Tracker"}
              </Button>
              <Link href="/globalcare/portal?view=operator" className="text-[13px] font-semibold text-[#0B5E5B] no-underline hover:underline">
                View Demo in Operator Portal →
              </Link>
            </div>
          </form>
        </Card>
      </section>
      <nav className="gc-portals" aria-label="GlobalCare Modules">
        <strong>GlobalCare portals</strong>
        {Object.entries({patient:"Patient dashboard",operator:"Operator OS",hospital:"Hospital portal",agent:"Partner Connect",admin:"Super Admin"}).map(([view,label]) => (
          <Link key={view} href={`/globalcare/portal?view=${view}`}>{label} <ArrowRight size={14} /></Link>
        ))}
      </nav>
    </div>
  );
}
