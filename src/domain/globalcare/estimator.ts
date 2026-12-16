import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { z } from "zod";
import { GC_COMPLIANCE_NOTICE, GC_SPECIALTIES } from "./types";

export const EstimateRequestSchema = z.object({
  countryCode: z.string().min(2).max(8).default("BD"),
  specialtySlug: z.string().min(2).max(48).default("cardiac"),
  procedureName: z.string().max(140).optional(),
  city: z.string().min(2).max(60).default("New Delhi"),
  budgetTier: z.enum(["economy", "standard", "premium", "custom"]).default("standard"),
  attendants: z.number().int().min(0).max(5).default(1),
  hospitalDaysOverride: z.number().int().min(1).max(60).optional(),
  recoveryDaysOverride: z.number().int().min(0).max(90).optional(),
  accommodationPerNightUsdOverride: z.number().int().min(20).max(600).optional(),
  hospitalPackageInrRange: z.tuple([z.number().positive(), z.number().positive()]).optional(),
  hospitalDisplayName: z.string().max(120).optional(),
  includeFlights: z.boolean().default(true),
  includeInterpreter: z.boolean().default(true),
  contingencyPercent: z.number().min(0).max(30).default(10),
  currency: z.string().min(3).max(4).default("USD"),
});

export type EstimateInput = z.infer<typeof EstimateRequestSchema>;

export interface CountryProfile {
  code: string;
  name: string;
  region: string;
  visaEligible: boolean;
  flightLowUsd: number;
  flightHighUsd: number;
  visaFeeUsd: number;
  languages: string[];
  defaultCurrency: string;
}

export interface CurrencySnapshot {
  currency: string;
  symbol: string;
  inrPerUnit: number;
  source: string;
  isLiveFeed: boolean;
  updatedAt: string;
}

export const INDICATIVE_COUNTRIES: CountryProfile[] = [
  { code: "BD", name: "Bangladesh", region: "South Asia", visaEligible: true, flightLowUsd: 160, flightHighUsd: 340, visaFeeUsd: 80, languages: ["Bengali", "English"], defaultCurrency: "BDT" },
  { code: "NP", name: "Nepal", region: "South Asia", visaEligible: false, flightLowUsd: 140, flightHighUsd: 290, visaFeeUsd: 0, languages: ["Nepali", "Hindi", "English"], defaultCurrency: "INR" },
  { code: "NG", name: "Nigeria", region: "West Africa", visaEligible: true, flightLowUsd: 780, flightHighUsd: 1380, visaFeeUsd: 100, languages: ["English"], defaultCurrency: "NGN" },
  { code: "KE", name: "Kenya", region: "East Africa", visaEligible: true, flightLowUsd: 540, flightHighUsd: 980, visaFeeUsd: 100, languages: ["English", "Swahili"], defaultCurrency: "KES" },
  { code: "TZ", name: "Tanzania", region: "East Africa", visaEligible: true, flightLowUsd: 560, flightHighUsd: 1020, visaFeeUsd: 100, languages: ["Swahili", "English"], defaultCurrency: "USD" },
  { code: "ET", name: "Ethiopia", region: "East Africa", visaEligible: true, flightLowUsd: 510, flightHighUsd: 920, visaFeeUsd: 80, languages: ["Amharic", "English"], defaultCurrency: "USD" },
  { code: "AE", name: "United Arab Emirates", region: "Middle East", visaEligible: true, flightLowUsd: 320, flightHighUsd: 680, visaFeeUsd: 100, languages: ["Arabic", "English"], defaultCurrency: "AED" },
  { code: "OM", name: "Oman", region: "Middle East", visaEligible: true, flightLowUsd: 290, flightHighUsd: 590, visaFeeUsd: 100, languages: ["Arabic", "English"], defaultCurrency: "OMR" },
  { code: "IQ", name: "Iraq", region: "Middle East", visaEligible: true, flightLowUsd: 440, flightHighUsd: 880, visaFeeUsd: 100, languages: ["Arabic", "Kurdish", "English"], defaultCurrency: "USD" },
  { code: "GB", name: "United Kingdom", region: "Europe", visaEligible: true, flightLowUsd: 650, flightHighUsd: 1250, visaFeeUsd: 125, languages: ["English"], defaultCurrency: "GBP" },
  { code: "US", name: "United States", region: "North America", visaEligible: true, flightLowUsd: 890, flightHighUsd: 1680, visaFeeUsd: 160, languages: ["English"], defaultCurrency: "USD" },
  { code: "SA", name: "Saudi Arabia", region: "Middle East", visaEligible: true, flightLowUsd: 340, flightHighUsd: 720, visaFeeUsd: 100, languages: ["Arabic", "English"], defaultCurrency: "USD" },
  { code: "LK", name: "Sri Lanka", region: "South Asia", visaEligible: true, flightLowUsd: 180, flightHighUsd: 380, visaFeeUsd: 80, languages: ["Sinhala", "Tamil", "English"], defaultCurrency: "USD" },
  { code: "UZ", name: "Uzbekistan", region: "Central Asia", visaEligible: true, flightLowUsd: 420, flightHighUsd: 780, visaFeeUsd: 100, languages: ["Russian", "Uzbek", "English"], defaultCurrency: "USD" },
  { code: "DE", name: "Germany", region: "Europe", visaEligible: true, flightLowUsd: 620, flightHighUsd: 1180, visaFeeUsd: 115, languages: ["German", "English"], defaultCurrency: "EUR" },
  { code: "OTHER", name: "Other International Origin", region: "Global", visaEligible: true, flightLowUsd: 620, flightHighUsd: 1200, visaFeeUsd: 100, languages: ["English"], defaultCurrency: "USD" },
];

export const INDICATIVE_CURRENCIES: CurrencySnapshot[] = [
  { currency: "USD", symbol: "$", inrPerUnit: 84.0, source: "Indicative reference snapshot (configure live FX provider for real-time rates)", isLiveFeed: false, updatedAt: "2026-12-16" },
  { currency: "INR", symbol: "₹", inrPerUnit: 1.0, source: "Base INR tariff currency", isLiveFeed: false, updatedAt: "2026-12-16" },
  { currency: "AED", symbol: "AED ", inrPerUnit: 22.87, source: "Indicative reference snapshot", isLiveFeed: false, updatedAt: "2026-12-16" },
  { currency: "GBP", symbol: "£", inrPerUnit: 106.4, source: "Indicative reference snapshot", isLiveFeed: false, updatedAt: "2026-12-16" },
  { currency: "EUR", symbol: "€", inrPerUnit: 91.2, source: "Indicative reference snapshot", isLiveFeed: false, updatedAt: "2026-12-16" },
  { currency: "BDT", symbol: "৳", inrPerUnit: 0.70, source: "Indicative reference snapshot", isLiveFeed: false, updatedAt: "2026-12-16" },
  { currency: "KES", symbol: "KES ", inrPerUnit: 0.65, source: "Indicative reference snapshot", isLiveFeed: false, updatedAt: "2026-12-16" },
  { currency: "NGN", symbol: "₦", inrPerUnit: 0.052, source: "Indicative reference snapshot", isLiveFeed: false, updatedAt: "2026-12-16" },
  { currency: "OMR", symbol: "OMR ", inrPerUnit: 218.2, source: "Indicative reference snapshot", isLiveFeed: false, updatedAt: "2026-12-16" },
];

export interface EstimateLineItem {
  key: string;
  label: string;
  category: "medical" | "non_medical" | "contingency";
  lowInr: number;
  highInr: number;
  lowTarget: number;
  highTarget: number;
  basisNote: string;
  priceSource: "hospital_catalogue_range" | "indicative_estimate";
}

export interface EstimateResult {
  input: EstimateInput;
  country: CountryProfile;
  specialtyName: string;
  currency: CurrencySnapshot;
  hospitalDays: number;
  recoveryDays: number;
  totalDaysInIndia: number;
  lines: EstimateLineItem[];
  medicalSubtotalInr: [number, number];
  nonMedicalSubtotalInr: [number, number];
  totalInr: [number, number];
  medicalSubtotalTarget: [number, number];
  nonMedicalSubtotalTarget: [number, number];
  totalTarget: [number, number];
  assumptions: string[];
  disclaimer: string;
  calculatedAt: string;
}

const TIER_MULTIPLIER: Record<EstimateInput["budgetTier"], { med: number; stayLowUsd: number; stayHighUsd: number; foodPerPersonUsd: number; cityFactor: number }> = {
  economy: { med: 0.88, stayLowUsd: 32, stayHighUsd: 48, foodPerPersonUsd: 12, cityFactor: 0.95 },
  standard: { med: 1.0, stayLowUsd: 55, stayHighUsd: 88, foodPerPersonUsd: 20, cityFactor: 1.0 },
  premium: { med: 1.24, stayLowUsd: 110, stayHighUsd: 185, foodPerPersonUsd: 35, cityFactor: 1.08 },
  custom: { med: 1.0, stayLowUsd: 65, stayHighUsd: 105, foodPerPersonUsd: 22, cityFactor: 1.0 },
};

const CITY_FACTOR: Record<string, number> = {
  "New Delhi": 1.02,
  Gurugram: 1.05,
  Mumbai: 1.08,
  Bengaluru: 1.0,
  Chennai: 0.94,
  Hyderabad: 0.92,
  Kolkata: 0.88,
};

const PROCEDURE_FACTOR: Record<string, number> = {
  "Coronary Artery Bypass (CABG)": 1.0,
  "Heart Valve Replacement": 1.12,
  Angioplasty: 0.62,
  "Total Knee Replacement": 0.94,
  "Total Hip Replacement": 1.02,
  "Arthroscopic Reconstruction": 0.56,
  "Surgical Oncology Resection": 1.05,
  "Chemotherapy Cycle Plan": 0.58,
  "Precision Radiotherapy": 0.82,
  "Microdiscectomy & Spine Fusion": 0.96,
  "Craniotomy Tumor Resection": 1.15,
  "DBS Evaluation": 1.18,
  "Cataract Phacoemulsification": 0.65,
  "Retinal Vitrectomy": 1.05,
  "Corneal Care": 0.85,
  "Robotic Prostatectomy": 1.12,
  "Complex PCNL Stone Removal": 0.58,
  "Chronic Kidney Protocol": 0.72,
  "Hepatobiliary Resection": 1.08,
  "ERCP & Complex Stenting": 0.55,
  "Cirrhosis Management": 0.78,
  "Full-Arch Implant Restoration": 1.04,
  "Zygomatic Implants": 1.14,
  "Jaw Reconstruction": 0.92,
  "IVF / ICSI Cycle": 0.92,
  "Laparoscopic Myomectomy": 0.78,
  "Fertility Preservation": 0.68,
  "Microvascular Reconstruction": 1.06,
  "Craniofacial Repair": 1.12,
  "Bariatric Contouring": 0.94,
};

function convertInr(inr: number, rate: CurrencySnapshot): number {
  return Math.round(inr / Math.max(0.001, rate.inrPerUnit));
}

export function calculateTreatmentAndTripEstimate(raw: unknown): EstimateResult {
  const input = EstimateRequestSchema.parse(raw);
  const country = INDICATIVE_COUNTRIES.find((c) => c.code === input.countryCode) ?? INDICATIVE_COUNTRIES[0];
  const spec = GC_SPECIALTIES.find((s) => s.slug === input.specialtySlug) ?? GC_SPECIALTIES[0];
  const currency = INDICATIVE_CURRENCIES.find((c) => c.currency === input.currency) ?? INDICATIVE_CURRENCIES[0];

  const tier = TIER_MULTIPLIER[input.budgetTier];
  const cityMult = CITY_FACTOR[input.city] ?? tier.cityFactor;
  const procName = input.procedureName?.trim() || spec.exampleProcedures[0];
  const procMult = PROCEDURE_FACTOR[procName] ?? 1.0;
  const usdToInr = 84.0;

  const baseRangeInr = input.hospitalPackageInrRange ?? spec.baseInrRange;
  const hospitalDays = input.hospitalDaysOverride ?? spec.typicalStayDays[1];
  const recoveryDays = input.recoveryDaysOverride ?? spec.typicalRecoveryDays;
  const totalDays = hospitalDays + recoveryDays;
  const travellers = 1 + input.attendants;

  // Medical components scaled from verified specialty/hospital tariff ranges & specific procedure factor
  const procLowInr = Math.round(baseRangeInr[0] * 0.68 * tier.med * cityMult * procMult);
  const procHighInr = Math.round(baseRangeInr[1] * 0.68 * tier.med * cityMult * procMult);
  const consultLowInr = Math.round(3500 * tier.med);
  const consultHighInr = Math.round(7500 * tier.med);
  const diagLowInr = Math.round(baseRangeInr[0] * 0.14 * tier.med * procMult);
  const diagHighInr = Math.round(baseRangeInr[1] * 0.14 * tier.med * procMult);
  const admitLowInr = Math.round(baseRangeInr[0] * 0.18 * tier.med * (hospitalDays / spec.typicalStayDays[1]));
  const admitHighInr = Math.round(baseRangeInr[1] * 0.18 * tier.med * (hospitalDays / spec.typicalStayDays[1]));

  // Non-medical & travel components (indicative travel & stay estimates)
  const flightLowInr = input.includeFlights ? Math.round(country.flightLowUsd * travellers * usdToInr) : 0;
  const flightHighInr = input.includeFlights ? Math.round(country.flightHighUsd * travellers * usdToInr) : 0;

  const nightLowUsd = input.accommodationPerNightUsdOverride ?? tier.stayLowUsd;
  const nightHighUsd = input.accommodationPerNightUsdOverride ? Math.round(input.accommodationPerNightUsdOverride * 1.15) : tier.stayHighUsd;
  const hotelNights = Math.max(0, totalDays - Math.floor(hospitalDays * 0.4));
  const stayLowInr = Math.round(nightLowUsd * hotelNights * usdToInr);
  const stayHighInr = Math.round(nightHighUsd * hotelNights * usdToInr);

  const postRecoveryNights = recoveryDays;
  const postLowInr = Math.round(nightLowUsd * postRecoveryNights * 0.85 * usdToInr);
  const postHighInr = Math.round(nightHighUsd * postRecoveryNights * 0.85 * usdToInr);

  const foodLowInr = Math.round(tier.foodPerPersonUsd * travellers * totalDays * 0.85 * usdToInr);
  const foodHighInr = Math.round(tier.foodPerPersonUsd * travellers * totalDays * 1.15 * usdToInr);

  const pickupLowInr = Math.round(45 * usdToInr);
  const pickupHighInr = Math.round(80 * usdToInr);
  const transportLowInr = Math.round(14 * totalDays * usdToInr);
  const transportHighInr = Math.round(28 * totalDays * usdToInr);

  const visaLowInr = Math.round(country.visaFeeUsd * travellers * usdToInr);
  const visaHighInr = Math.round(country.visaFeeUsd * travellers * 1.15 * usdToInr);

  const interpLowInr = input.includeInterpreter ? Math.round(35 * Math.min(hospitalDays + 3, totalDays) * usdToInr) : 0;
  const interpHighInr = input.includeInterpreter ? Math.round(60 * Math.min(hospitalDays + 4, totalDays) * usdToInr) : 0;

  const attendantLowInr = input.attendants > 0 ? Math.round(22 * input.attendants * hospitalDays * usdToInr) : 0;
  const attendantHighInr = input.attendants > 0 ? Math.round(38 * input.attendants * hospitalDays * usdToInr) : 0;

  const rawLines: Omit<EstimateLineItem, "lowTarget" | "highTarget">[] = [
    { key: "medical_treatment", label: "Medical treatment & procedure charges", category: "medical", lowInr: procLowInr, highInr: procHighInr, basisNote: `${input.hospitalDisplayName ? `${input.hospitalDisplayName} · ` : ""}${procName} in ${input.city}`, priceSource: "hospital_catalogue_range" },
    { key: "doctor_consultation", label: "Specialist & surgeon consultations", category: "medical", lowInr: consultLowInr, highInr: consultHighInr, basisNote: "Pre-admission & specialist board review", priceSource: "hospital_catalogue_range" },
    { key: "diagnostics", label: "Diagnostic tests & imaging workup", category: "medical", lowInr: diagLowInr, highInr: diagHighInr, basisNote: "Pre-op pathology, ECG/MRI/CT workup", priceSource: "hospital_catalogue_range" },
    { key: "hospital_admission", label: "Hospital room / ICU & nursing stay", category: "medical", lowInr: admitLowInr, highInr: admitHighInr, basisNote: `${hospitalDays} inpatient days (${input.budgetTier} tier)`, priceSource: "hospital_catalogue_range" },
    { key: "flights", label: "Round-trip international airfare", category: "non_medical", lowInr: flightLowInr, highInr: flightHighInr, basisNote: input.includeFlights ? `${country.name} to ${input.city} (${travellers} travellers) · indicative` : "Excluded by patient", priceSource: "indicative_estimate" },
    { key: "accommodation", label: "Guest house / hotel accommodation", category: "non_medical", lowInr: stayLowInr, highInr: stayHighInr, basisNote: `${hotelNights} hotel nights (${input.budgetTier} proximity tier) · indicative`, priceSource: "indicative_estimate" },
    { key: "food", label: "Meals & daily nutrition", category: "non_medical", lowInr: foodLowInr, highInr: foodHighInr, basisNote: `${travellers} persons × ${totalDays} days`, priceSource: "indicative_estimate" },
    { key: "airport_pickup", label: "Airport arrival & departure transfers", category: "non_medical", lowInr: pickupLowInr, highInr: pickupHighInr, basisNote: "Dedicated wheelchair-ready airport pick-up & drop", priceSource: "indicative_estimate" },
    { key: "local_transport", label: "Local hospital-hotel shuttle transport", category: "non_medical", lowInr: transportLowInr, highInr: transportHighInr, basisNote: `${totalDays} days daily follow-up cab allowance`, priceSource: "indicative_estimate" },
    { key: "visa", label: "e-Medical & Attendant visa fees", category: "non_medical", lowInr: visaLowInr, highInr: visaHighInr, basisNote: country.visaEligible ? "Indicative govt fee estimate; MEDORO does not issue visas" : "Visa-exempt bilateral agreement (verify current rules)", priceSource: "indicative_estimate" },
    { key: "interpreter", label: "Dedicated medical interpreter support", category: "non_medical", lowInr: interpLowInr, highInr: interpHighInr, basisNote: input.includeInterpreter ? `Supported languages: ${country.languages.join(", ")}` : "Not requested", priceSource: "indicative_estimate" },
    { key: "attendant", label: "Attendant hospital logistics & pass", category: "non_medical", lowInr: attendantLowInr, highInr: attendantHighInr, basisNote: `${input.attendants} companion(s) during inpatient stay`, priceSource: "indicative_estimate" },
    { key: "post_stay", label: "Post-treatment recovery stay", category: "non_medical", lowInr: postLowInr, highInr: postHighInr, basisNote: `${recoveryDays} supervised outpatient recovery days before flight clearance`, priceSource: "indicative_estimate" },
  ];

  const medLow = rawLines.filter((l) => l.category === "medical").reduce((s, l) => s + l.lowInr, 0);
  const medHigh = rawLines.filter((l) => l.category === "medical").reduce((s, l) => s + l.highInr, 0);
  const nonMedLow = rawLines.filter((l) => l.category === "non_medical").reduce((s, l) => s + l.lowInr, 0);
  const nonMedHigh = rawLines.filter((l) => l.category === "non_medical").reduce((s, l) => s + l.highInr, 0);

  const contingencyLow = Math.round(((medLow + nonMedLow) * input.contingencyPercent) / 100);
  const contingencyHigh = Math.round(((medHigh + nonMedHigh) * input.contingencyPercent) / 100);

  const lines: EstimateLineItem[] = [
    ...rawLines,
    {
      key: "contingency",
      label: `Additional contingency reserve (${input.contingencyPercent}%)`,
      category: "contingency" as const,
      lowInr: contingencyLow,
      highInr: contingencyHigh,
      basisNote: "Buffer for extended clinical stay or unplanned diagnostics",
      priceSource: "indicative_estimate" as const,
    },
  ].map((line) => ({
    ...line,
    lowTarget: convertInr(line.lowInr, currency),
    highTarget: convertInr(line.highInr, currency),
  }));

  const totalLowInr = medLow + nonMedLow + contingencyLow;
  const totalHighInr = medHigh + nonMedHigh + contingencyHigh;

  return {
    input,
    country,
    specialtyName: spec.name,
    currency,
    hospitalDays,
    recoveryDays,
    totalDaysInIndia: totalDays,
    lines,
    medicalSubtotalInr: [medLow, medHigh],
    nonMedicalSubtotalInr: [nonMedLow, nonMedHigh],
    totalInr: [totalLowInr, totalHighInr],
    medicalSubtotalTarget: [convertInr(medLow, currency), convertInr(medHigh, currency)],
    nonMedicalSubtotalTarget: [convertInr(nonMedLow, currency), convertInr(nonMedHigh, currency)],
    totalTarget: [convertInr(totalLowInr, currency), convertInr(totalHighInr, currency)],
    assumptions: [
      `Indicative FX snapshot: 1 ${currency.currency} = INR ${currency.inrPerUnit} (${currency.source}; not live interbank settlement).`,
      `Trip window estimated at ${hospitalDays} inpatient days + ${recoveryDays} outpatient recovery days in ${input.city}.`,
      `Travellers modelled: 1 patient + ${input.attendants} companion(s) under ${input.budgetTier} tier.`,
      "Medical line items represent indicative specialty bands; final binding fees require clinician review and authorized hospital quotation.",
    ],
    disclaimer: GC_COMPLIANCE_NOTICE,
    calculatedAt: new Date().toISOString(),
  };
}

/** Generate an itemized multi-currency PDF estimate via MEDORO's existing pdf-lib dependency */
export async function renderEstimatePdf(est: EstimateResult): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4 portrait
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const teal = rgb(0.043, 0.369, 0.357); // #0B5E5B
  const ink = rgb(0.1, 0.12, 0.14);
  const muted = rgb(0.39, 0.45, 0.52);

  let y = 795;
  page.drawText("MEDORO GLOBALCARE AI", { x: 48, y, size: 11, font: bold, color: teal });
  y -= 20;
  page.drawText("Indicative Medical & Travel Cost Estimate", { x: 48, y, size: 17, font: bold, color: ink });
  y -= 16;
  page.drawText(
    `${est.specialtyName} | Origin: ${est.country.name} | Destination: ${est.input.city}, India | Stay: ${est.totalDaysInIndia} days`,
    { x: 48, y, size: 9.5, font, color: muted },
  );
  y -= 12;
  page.drawText(`Display Currency: ${est.currency.currency} (1 ${est.currency.currency} = INR ${est.currency.inrPerUnit}) | Generated: ${est.calculatedAt.slice(0, 10)}`, {
    x: 48,
    y,
    size: 8.5,
    font,
    color: muted,
  });

  y -= 22;
  page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: rgb(0.85, 0.88, 0.9) });
  y -= 16;

  page.drawText("Expense Item", { x: 48, y, size: 9.5, font: bold, color: ink });
  page.drawText("Type", { x: 300, y, size: 9.5, font: bold, color: ink });
  page.drawText(`Range (${est.currency.currency})`, { x: 390, y, size: 9.5, font: bold, color: ink });
  y -= 14;

  for (const line of est.lines) {
    if (y < 140) break;
    page.drawText(line.label.slice(0, 44), { x: 48, y, size: 9, font, color: ink });
    page.drawText(line.category === "medical" ? "Medical" : line.category === "contingency" ? "Buffer" : "Travel & Stay", {
      x: 300,
      y,
      size: 8.5,
      font,
      color: muted,
    });
    const rangeText = `${est.currency.symbol}${line.lowTarget.toLocaleString()} - ${est.currency.symbol}${line.highTarget.toLocaleString()}`;
    page.drawText(rangeText, { x: 390, y, size: 9, font: bold, color: ink });
    y -= 16;
  }

  y -= 8;
  page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1.2, color: teal });
  y -= 18;
  page.drawText("TOTAL INDICATIVE BUDGET RANGE", { x: 48, y, size: 10.5, font: bold, color: teal });
  page.drawText(
    `${est.currency.symbol}${est.totalTarget[0].toLocaleString()} - ${est.currency.symbol}${est.totalTarget[1].toLocaleString()} (INR ${est.totalInr[0].toLocaleString()} - ${est.totalInr[1].toLocaleString()})`,
    { x: 255, y, size: 10.5, font: bold, color: teal },
  );

  y -= 26;
  page.drawText("Important Disclosures & Assumptions:", { x: 48, y, size: 9, font: bold, color: ink });
  y -= 12;
  for (const a of est.assumptions) {
    page.drawText(`• ${a}`.slice(0, 96), { x: 48, y, size: 8, font, color: muted });
    y -= 11;
  }
  y -= 6;
  page.drawText(est.disclaimer.slice(0, 102), { x: 48, y, size: 7.5, font, color: muted });

  return doc.save();
}
