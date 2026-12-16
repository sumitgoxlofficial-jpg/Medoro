import { randomUUID } from "node:crypto";
import { db } from "@/server/db";
import { executeGlobalCareAiAgent } from "./ai-orchestrator";
import { calculateTreatmentAndTripEstimate, type EstimateResult } from "./estimator";
import { buildInvoiceTotals, evaluateAgentCommission } from "./finance";
import { recommendVerifiedHospitals, type HospitalMatchCandidate } from "./matching";
import {
  assertAgentScope,
  assertConsentGranted,
  assertGcPermission,
  assertGcTenant,
  assertHospitalScope,
  GcValidationError,
  type GcSessionContext,
} from "./tenant-guard";
import {
  GC_AI_AGENTS,
  GC_JOURNEY_STAGES,
  type GcAiAgentKey,
  type GcFinanceModel,
  type GcHospitalVerificationStatus,
  type GcRole,
} from "./types";

export interface GcTenantRecord {
  id: string;
  slug: string;
  name: string;
  operatingMode: "medoro_direct" | "saas_operator";
  planTier: "starter" | "growth" | "enterprise";
  primaryCurrency: string;
  active: boolean;
  monthlyBudgetTokens: number;
  createdAt: string;
}

export interface GcPatientRecord {
  id: string;
  tenantId: string;
  patientRef: string;
  fullName: string;
  email: string;
  phone: string;
  countryCode: string;
  preferredLanguage: string;
  preferredChannel: string;
  preferredCurrency: string;
  emailVerified: boolean;
  createdAt: string;
}

export interface GcConsentRecord {
  id: string;
  tenantId: string;
  patientId: string;
  purpose: "hospital_record_sharing" | "marketing_comms" | "coordinator_comms" | "tele_followup";
  granted: boolean;
  policyVersion: string;
  grantedAt: string;
}

export interface GcDocumentRecord {
  id: string;
  tenantId: string;
  caseId: string;
  fileName: string;
  mimeType: string;
  bytesSize: number;
  storageKey: string;
  docCategory: string;
  ocrStatus: "pending" | "extracted" | "fallback_parsed" | "failed";
  aiExtractedData: Record<string, unknown>;
  aiExtractedFlag: boolean;
  humanReviewRequired: boolean;
  verifiedByClinician: boolean;
  uploadedAt: string;
}

export interface GcQuotationRecord {
  id: string;
  tenantId: string;
  caseId: string;
  hospitalId: string;
  hospitalName: string;
  doctorName: string;
  procedureName: string;
  roomCategory: string;
  currency: string;
  consultationMinor: number;
  investigationsMinor: number;
  procedureMinor: number;
  roomIcuMinor: number;
  medicinesConsumablesMinor: number;
  otherChargesMinor: number;
  totalMinMinor: number;
  totalMaxMinor: number;
  expectedStayDays: number;
  expectedRecoveryDays: number;
  inclusions: string[];
  exclusions: string[];
  priceNature: "provisional_estimate" | "confirmed_hospital_quote";
  quoteStatus: "draft" | "submitted_by_hospital" | "revision_requested" | "approved_for_patient" | "accepted";
  validUntil: string;
  authorizedBy: string;
  notes?: string;
  createdAt: string;
}

export interface GcProposalRecord {
  id: string;
  tenantId: string;
  caseId: string;
  quotationIds: string[];
  tripBudget: EstimateResult;
  operatorNotes: string;
  status: "draft" | "sent" | "accepted" | "declined";
  acceptedQuoteId?: string;
  sentAt: string;
  respondedAt?: string;
}

export interface GcJourneyStageRecord {
  stageCode: string;
  orderIndex: number;
  status: "pending" | "in_progress" | "completed";
  assignedTo: string;
  dueAt: string;
  completedAt?: string;
  checklist: string[];
  escalated: boolean;
}

export interface GcTravelVisaRecord {
  caseId: string;
  tenantId: string;
  visaType: "e_medical" | "e_medical_attendant";
  attendantCount: number;
  hospitalInviteIssued: boolean;
  hospitalInviteRef?: string;
  visaStatus: "checklist_pending" | "invite_issued" | "submitted_by_patient" | "approved";
  checklist: { item: string; done: boolean }[];
  flightCarrier?: string;
  flightPnr?: string;
  arrivalAt?: string;
  returnAt?: string;
  pickupStatus: "pending" | "assigned" | "completed";
  driverName?: string;
  vehicleDetails?: string;
  hotelName?: string;
  hotelDistanceKm?: number;
  interpreterLanguage?: string;
  interpreterName?: string;
  priceSource: "indicative_estimate" | "gds_configured";
}

export interface GcCaseRecord {
  id: string;
  tenantId: string;
  caseNumber: string;
  patientId: string;
  patientName: string;
  countryCode: string;
  specialtySlug: string;
  procedureRequested: string;
  cityPreference?: string;
  budgetTier: "economy" | "standard" | "premium" | "custom";
  stage: string;
  leadScore: number;
  leadSource: string;
  utmCampaign?: string;
  assignedCoordinatorName: string;
  hospitalShareConsent: boolean;
  assignedHospitalIds: string[];
  clinicalSummary: Record<string, unknown>;
  aiSummaryExtracted: boolean;
  clinicianVerifiedBy?: string;
  estimateSnapshot?: EstimateResult;
  createdAt: string;
  updatedAt: string;
}

export interface GcAgentRecord {
  id: string;
  tenantId: string;
  agentCode: string;
  name: string;
  organizationName: string;
  countryCode: string;
  territory: string;
  email: string;
  partnerType: "physician" | "clinic" | "independent_facilitator" | "corporate";
  verificationStatus: "pending" | "verified" | "suspended";
  agreementSigned: boolean;
  agreementRef?: string;
  referralSlug: string;
  rateBps: number;
  createdAt: string;
}

export interface GcInvoiceRecord {
  id: string;
  tenantId: string;
  invoiceNo: string;
  caseId: string;
  financeModel: GcFinanceModel;
  currency: string;
  hospitalTreatmentMinor: number;
  coordinationFeeMinor: number;
  travelLodgingMinor: number;
  taxMinor: number;
  totalMinor: number;
  paidMinor: number;
  refundedMinor: number;
  status: "issued" | "partially_paid" | "paid" | "refunded";
  agentId?: string;
  createdAt: string;
}

export interface GcCommissionEntry {
  id: string;
  tenantId: string;
  agentId: string;
  caseId: string;
  invoiceId: string;
  currency: string;
  eligibleBaseMinor: number;
  commissionMinor: number;
  eligible: boolean;
  ineligibleReason: string | null;
  payoutStatus: "eligible" | "pending_verification" | "paid" | "reversed_refund";
  createdAt: string;
}

export interface GcFollowUpRecord {
  id: string;
  tenantId: string;
  caseId: string;
  patientId: string;
  teleconsultAt: string;
  physioSchedule: string;
  localDoctorHandover: string;
  checkInStatus: "scheduled" | "completed" | "escalated_to_clinician";
  recoveryNotes: string;
  escalatedFlag: boolean;
}

export interface GcMessageRecord {
  id: string;
  tenantId: string;
  caseId: string;
  senderRole: GcRole;
  senderName: string;
  channel: "portal" | "whatsapp" | "email";
  language: string;
  body: string;
  aiGenerated: boolean;
  sentAt: string;
}

export interface GcCampaignRecord {
  id: string;
  tenantId: string;
  name: string;
  countryCode: string;
  specialtySlug: string;
  channel: string;
  utmCampaign: string;
  budgetUsd: number;
  leadsCount: number;
  bookingsCount: number;
  active: boolean;
}

export interface GcAiTaskLog {
  id: string;
  tenantId: string;
  agentKey: GcAiAgentKey;
  agentName: string;
  caseId?: string;
  providerUsed: string;
  status: "completed" | "escalated_human";
  escalationReason: string | null;
  tokensEstimated: number;
  output: Record<string, unknown>;
  createdAt: string;
}

export interface GcAuditEntry {
  id: string;
  tenantId: string;
  actorId?: string;
  actorRole?: string;
  action: string;
  entity: string;
  entityId?: string;
  detail?: Record<string, unknown>;
  createdAt: string;
}

class GlobalCareState {
  tenants: GcTenantRecord[] = [];
  hospitals: HospitalMatchCandidate[] = [];
  patients: GcPatientRecord[] = [];
  consents: GcConsentRecord[] = [];
  cases: GcCaseRecord[] = [];
  documents: GcDocumentRecord[] = [];
  quotations: GcQuotationRecord[] = [];
  proposals: GcProposalRecord[] = [];
  journeys = new Map<string, GcJourneyStageRecord[]>();
  travelVisas = new Map<string, GcTravelVisaRecord>();
  agents: GcAgentRecord[] = [];
  invoices: GcInvoiceRecord[] = [];
  commissions: GcCommissionEntry[] = [];
  followUps: GcFollowUpRecord[] = [];
  messages: GcMessageRecord[] = [];
  campaigns: GcCampaignRecord[] = [];
  aiLogs: GcAiTaskLog[] = [];
  auditLogs: GcAuditEntry[] = [];
  aiConfigEnabled = new Map<string, boolean>();
}

function buildDefaultStages(assignedTo: string, activeIdx = 0): GcJourneyStageRecord[] {
  const now = Date.now();
  return GC_JOURNEY_STAGES.map((stageCode, idx) => ({
    stageCode,
    orderIndex: idx + 1,
    status: idx < activeIdx ? "completed" : idx === activeIdx ? "in_progress" : "pending",
    assignedTo,
    dueAt: new Date(now + (idx + 1) * 86400000).toISOString(),
    completedAt: idx < activeIdx ? new Date(now - 3600000).toISOString() : undefined,
    checklist:
      stageCode === "DOCUMENT_COLLECTION"
        ? ["Clinical summary / lab reports", "Radiology report PDF", "Passport bio page"]
        : stageCode === "VISA_DOCUMENT_ASSISTANCE"
          ? ["Verify passport >= 6 months validity", "Issue hospital visa invitation letter", "Patient submission on indianvisaonline.gov.in"]
          : [`Complete ${stageCode.toLowerCase().replace(/_/g, " ")} milestone`],
    escalated: false,
  }));
}

export function createSeededGlobalCareStore(): GlobalCareState {
  const state = new GlobalCareState();
  const now = new Date().toISOString();

  // Tenant A: MEDORO-operated direct MVT business
  const tMedoro = "tenant-medoro-direct";
  // Tenant B: Commercial B2B SaaS tenant (proves strict tenant isolation in Scenario 5)
  const tNovamed = "tenant-novamed-saas";

  state.tenants.push(
    {
      id: tMedoro,
      slug: "medoro-direct",
      name: "MEDORO GlobalCare Direct",
      operatingMode: "medoro_direct",
      planTier: "enterprise",
      primaryCurrency: "USD",
      active: true,
      monthlyBudgetTokens: 2000000,
      createdAt: now,
    },
    {
      id: tNovamed,
      slug: "novamed-saas",
      name: "NovaMed International Facilitators (SaaS Tenant)",
      operatingMode: "saas_operator",
      planTier: "growth",
      primaryCurrency: "USD",
      active: true,
      monthlyBudgetTokens: 500000,
      createdAt: now,
    },
  );

  for (const tenant of state.tenants) {
    for (const agent of GC_AI_AGENTS) {
      state.aiConfigEnabled.set(`${tenant.id}:${agent.key}`, true);
    }
  }

  // Verified Partner Hospitals + 1 unverified applicant hospital (never eligible until verified!)
  state.hospitals.push(
    {
      id: "hosp-indraprastha-heart",
      tenantId: tMedoro,
      code: "DEL-HEART-01",
      displayName: "Indraprastha Multi-Specialty Clinical Institute",
      city: "New Delhi",
      state: "Delhi NCR",
      verificationStatus: "verified",
      accreditationBody: "JCI & NABH",
      accreditationRef: "NABH-H-2026-IND01",
      specialties: ["cardiac", "neurosurgery", "oncology", "liver"],
      languagesSupported: ["English", "Arabic", "Bengali", "Russian", "Hindi"],
      intlBedsCount: 140,
      avgResponseHours: 8,
      responseSlaHours: 24,
      packages: [
        {
          id: "pkg-cabg-del",
          slug: "cabg-beating-heart",
          specialtySlug: "cardiac",
          procedureName: "Coronary Artery Bypass Grafting (Beating Heart CABG)",
          priceMinInrMinor: 32000000, // INR 3,20,000
          priceMaxInrMinor: 49500000, // INR 4,95,000
          priceKind: "indicative_range",
          expectedStayDays: 7,
          expectedRecoveryDays: 14,
          inclusions: ["Surgeon & anaesthetist fees", "ICU + Twin/Single room up to 7 days", "Routine peri-op investigations", "Airport transfer coordination"],
          exclusions: ["Extended ICU beyond 2 days due to comorbidities", "Extra cardiac assist devices"],
        },
        {
          id: "pkg-neuro-del",
          slug: "microdiscectomy-spine",
          specialtySlug: "neurosurgery",
          procedureName: "Lumbar Microdiscectomy & Spine Navigation",
          priceMinInrMinor: 29000000,
          priceMaxInrMinor: 43000000,
          priceKind: "indicative_range",
          expectedStayDays: 5,
          expectedRecoveryDays: 12,
          inclusions: ["Neurosurgeon fee", "Navigation theatre charges", "4 nights private ward"],
          exclusions: ["Imported custom titanium cages beyond base grade"],
        },
      ],
    },
    {
      id: "hosp-chennai-quaternary",
      tenantId: tMedoro,
      code: "MAA-QUAT-02",
      displayName: "Coromandel Quaternary Care & Oncology Centre",
      city: "Chennai",
      state: "Tamil Nadu",
      verificationStatus: "verified",
      accreditationBody: "NABH",
      accreditationRef: "NABH-H-2026-MAA02",
      specialties: ["oncology", "orthopaedics", "kidney", "cardiac", "ophthalmology"],
      languagesSupported: ["English", "Arabic", "Bengali", "French", "Hindi"],
      intlBedsCount: 110,
      avgResponseHours: 12,
      responseSlaHours: 24,
      packages: [
        {
          id: "pkg-tkr-maa",
          slug: "total-knee-replacement-unilateral",
          specialtySlug: "orthopaedics",
          procedureName: "Robotic-Assisted Total Knee Replacement (Single)",
          priceMinInrMinor: 22500000,
          priceMaxInrMinor: 34000000,
          priceKind: "indicative_range",
          expectedStayDays: 5,
          expectedRecoveryDays: 14,
          inclusions: ["Standard CE/FDA implant", "Physiotherapy sessions (inpatient)", "5 days ward stay"],
          exclusions: ["Bilateral upgrade charges", "Extended hotel physio"],
        },
        {
          id: "pkg-onco-maa",
          slug: "surgical-oncology-resection",
          specialtySlug: "oncology",
          procedureName: "Tumour Board Surgical Resection + Pathology",
          priceMinInrMinor: 28000000,
          priceMaxInrMinor: 56000000,
          priceKind: "indicative_range",
          expectedStayDays: 6,
          expectedRecoveryDays: 14,
          inclusions: ["Tumour board review", "OT + histopathology", "6 nights inpatient"],
          exclusions: ["Adjuvant targeted immunotherapy vials"],
        },
      ],
    },
    {
      id: "hosp-bengaluru-metro",
      tenantId: tMedoro,
      code: "BLR-CLIN-03",
      displayName: "Sahyadri Metro Spine, Dental & Eye Hospital",
      city: "Bengaluru",
      state: "Karnataka",
      verificationStatus: "verified",
      accreditationBody: "NABH",
      accreditationRef: "NABH-H-2026-BLR03",
      specialties: ["orthopaedics", "ophthalmology", "dental", "fertility", "cosmetic"],
      languagesSupported: ["English", "Arabic", "Swahili", "French", "Hindi"],
      intlBedsCount: 75,
      avgResponseHours: 10,
      responseSlaHours: 24,
      packages: [
        {
          id: "pkg-eye-blr",
          slug: "cataract-microincision",
          specialtySlug: "ophthalmology",
          procedureName: "Micro-Incision Phaco Cataract with Trifocal IOL",
          priceMinInrMinor: 6800000,
          priceMaxInrMinor: 11800000,
          priceKind: "indicative_range",
          expectedStayDays: 2,
          expectedRecoveryDays: 7,
          inclusions: ["Day-care surgical suite", "Premium IOL lens", "Post-op kit"],
          exclusions: ["Retinal laser supplement"],
        },
      ],
    },
    {
      id: "hosp-pending-unverified",
      tenantId: tMedoro,
      code: "GUR-PEND-04",
      displayName: "Aarav Heart & Joint Pavilion (Pending Verification)",
      city: "Gurugram",
      state: "Haryana",
      verificationStatus: "pending_submission",
      accreditationBody: "Unverified",
      accreditationRef: null,
      specialties: ["cardiac", "orthopaedics"],
      languagesSupported: ["English", "Hindi"],
      intlBedsCount: 40,
      avgResponseHours: 36,
      responseSlaHours: 48,
      packages: [],
    },
    // Tenant B isolated hospital
    {
      id: "hosp-novamed-mumbai",
      tenantId: tNovamed,
      code: "BOM-NOVA-01",
      displayName: "WestCoast Tertiary Care Centre (NovaMed Tenant)",
      city: "Mumbai",
      state: "Maharashtra",
      verificationStatus: "verified",
      accreditationBody: "JCI",
      accreditationRef: "JCI-MUM-9981",
      specialties: ["cardiac", "oncology", "kidney"],
      languagesSupported: ["English", "Arabic", "French"],
      intlBedsCount: 95,
      avgResponseHours: 14,
      responseSlaHours: 24,
      packages: [],
    },
  );

  // Sample Patient & Active Journey in Tenant A (clearly structured clinical data)
  const patA = "pat-dhaka-01";
  const caseA = "case-gc-2026-001";
  state.patients.push({
    id: patA,
    tenantId: tMedoro,
    patientRef: "GC-PAT-1001",
    fullName: "Tariq Mahmud Rahman",
    email: "tariq.rahman@example.org",
    phone: "+880-1711-000101",
    countryCode: "BD",
    preferredLanguage: "bn",
    preferredChannel: "whatsapp",
    preferredCurrency: "USD",
    emailVerified: true,
    createdAt: now,
  });

  state.consents.push({
    id: "consent-01",
    tenantId: tMedoro,
    patientId: patA,
    purpose: "hospital_record_sharing",
    granted: true,
    policyVersion: "DPDP-2026.1",
    grantedAt: now,
  });

  const estA = calculateTreatmentAndTripEstimate({
    countryCode: "BD",
    specialtySlug: "cardiac",
    city: "New Delhi",
    budgetTier: "standard",
    attendants: 1,
    currency: "USD",
  });

  state.cases.push({
    id: caseA,
    tenantId: tMedoro,
    caseNumber: "GC-2026-1001",
    patientId: patA,
    patientName: "Tariq Mahmud Rahman",
    countryCode: "BD",
    specialtySlug: "cardiac",
    procedureRequested: "Coronary Artery Bypass Evaluation (CABG)",
    cityPreference: "New Delhi",
    budgetTier: "standard",
    stage: "QUOTATION_RECEIVED",
    leadScore: 88,
    leadSource: "estimator",
    utmCampaign: "bd_cardiac_q4",
    assignedCoordinatorName: "Ananya Verma",
    hospitalShareConsent: true,
    assignedHospitalIds: ["hosp-indraprastha-heart", "hosp-chennai-quaternary"],
    clinicalSummary: {
      aiExtractedFlag: true,
      note: "Coronary angiogram report uploaded indicating triple-vessel involvement; awaiting specialist cardiothoracic review.",
    },
    aiSummaryExtracted: true,
    estimateSnapshot: estA,
    createdAt: now,
    updatedAt: now,
  });

  state.journeys.set(caseA, buildDefaultStages("Ananya Verma", 6));

  state.documents.push({
    id: "doc-angiogram-01",
    tenantId: tMedoro,
    caseId: caseA,
    fileName: "Coronary_Angiogram_Summary_BD.pdf",
    mimeType: "application/pdf",
    bytesSize: 428190,
    storageKey: `${tMedoro}/${caseA}/Coronary_Angiogram_Summary_BD.pdf`,
    docCategory: "imaging_report",
    ocrStatus: "fallback_parsed",
    aiExtractedData: {
      detectedType: "Coronary Angiography Summary",
      aiExtractedFlag: true,
      note: "Structured classification only; cardiothoracic surgeon validates film prior to binding plan.",
    },
    aiExtractedFlag: true,
    humanReviewRequired: true,
    verifiedByClinician: false,
    uploadedAt: now,
  });

  state.quotations.push({
    id: "quote-01",
    tenantId: tMedoro,
    caseId: caseA,
    hospitalId: "hosp-indraprastha-heart",
    hospitalName: "Indraprastha Multi-Specialty Clinical Institute",
    doctorName: "Dr. R. Subramanian (CTVS)",
    procedureName: "Beating-Heart CABG Package (Indicative Clinical Plan)",
    roomCategory: "Private Single Deluxe",
    currency: "USD",
    consultationMinor: 12000,
    investigationsMinor: 42000,
    procedureMinor: 395000,
    roomIcuMinor: 98000,
    medicinesConsumablesMinor: 64000,
    otherChargesMinor: 15000,
    totalMinMinor: 580000,
    totalMaxMinor: 675000,
    expectedStayDays: 7,
    expectedRecoveryDays: 14,
    inclusions: ["Surgeon & anaesthetist charges", "2 days CTVS ICU + 5 days private ward", "Airport arrival transfer"],
    exclusions: ["Stay extension due to acute postoperative comorbidity", "Blood products beyond 2 units"],
    priceNature: "provisional_estimate",
    quoteStatus: "approved_for_patient",
    validUntil: new Date(Date.now() + 30 * 86400000).toISOString(),
    authorizedBy: "Dr. R. Subramanian / International Desk",
    notes: "Final surgical fitness confirmed following in-person echo & pre-anaesthesia checkup.",
    createdAt: now,
  });

  state.travelVisas.set(caseA, {
    caseId: caseA,
    tenantId: tMedoro,
    visaType: "e_medical",
    attendantCount: 1,
    hospitalInviteIssued: true,
    hospitalInviteRef: "DEL-VISA-INV-2026-441",
    visaStatus: "invite_issued",
    checklist: [
      { item: "Passport validity >= 6 months verified", done: true },
      { item: "Hospital visa invitation letter generated", done: true },
      { item: "Patient submits on indianvisaonline.gov.in", done: false },
    ],
    hotelName: "Saket MedStay Suites (Hospital Proximity)",
    hotelDistanceKm: 0.9,
    pickupStatus: "pending",
    interpreterLanguage: "Bengali",
    priceSource: "indicative_estimate",
  });

  // Agent + Referral + Rules + Campaigns + Tenant B isolation sample
  const agentA = "agent-dhaka-medconnect";
  state.agents.push(
    {
      id: agentA,
      tenantId: tMedoro,
      agentCode: "AGT-BD-01",
      name: "Nadia Chowdhury",
      organizationName: "Bengal Care Facilitators",
      countryCode: "BD",
      territory: "Dhaka & Chattogram",
      email: "nadia@bengalcare.example.org",
      partnerType: "clinic",
      verificationStatus: "verified",
      agreementSigned: true,
      agreementRef: "MSA-BD-2026-09",
      referralSlug: "bd-nadia",
      rateBps: 1500, // 15% of net coordination fee
      createdAt: now,
    },
    {
      id: "agent-lagos-pending",
      tenantId: tMedoro,
      agentCode: "AGT-NG-02",
      name: "Emeka Okafor",
      organizationName: "WestAfrica MedLink",
      countryCode: "NG",
      territory: "Lagos",
      email: "emeka@medlink.example.org",
      partnerType: "independent_facilitator",
      verificationStatus: "pending",
      agreementSigned: false,
      referralSlug: "ng-emeka",
      rateBps: 1200,
      createdAt: now,
    },
    {
      id: "agent-novamed-ae",
      tenantId: tNovamed,
      agentCode: "NV-AE-01",
      name: "Faisal Al-Mansoori (NovaMed Tenant)",
      organizationName: "Gulf Care Advisory LLC",
      countryCode: "AE",
      territory: "Dubai",
      email: "faisal@gulfcare.example.org",
      partnerType: "corporate",
      verificationStatus: "verified",
      agreementSigned: true,
      agreementRef: "NV-UAE-01",
      referralSlug: "nv-faisal",
      rateBps: 1400,
      createdAt: now,
    },
  );

  // Invoice (Model A: Hospital-direct tracking)
  state.invoices.push({
    id: "inv-gc-1001",
    tenantId: tMedoro,
    invoiceNo: "GC-INV-2026-01",
    caseId: caseA,
    financeModel: "hospital_direct",
    currency: "USD",
    hospitalTreatmentMinor: 610000, // paid directly to hospital
    coordinationFeeMinor: 45000, // $450.00 coordination fee
    travelLodgingMinor: 18000, // $180.00 airport/local/stay package coordination
    taxMinor: 8100,
    totalMinor: 71100, // Model A: coordination + travel + tax tracked separately from direct hospital bill
    paidMinor: 71100,
    refundedMinor: 0,
    status: "paid",
    agentId: agentA,
    createdAt: now,
  });

  state.commissions.push({
    id: "comm-01",
    tenantId: tMedoro,
    agentId: agentA,
    caseId: caseA,
    invoiceId: "inv-gc-1001",
    currency: "USD",
    eligibleBaseMinor: 45000,
    commissionMinor: 6750, // 15% of $450 coordination fee = $67.50
    eligible: true,
    ineligibleReason: null,
    payoutStatus: "eligible",
    createdAt: now,
  });

  state.followUps.push({
    id: "fu-01",
    tenantId: tMedoro,
    caseId: caseA,
    patientId: patA,
    teleconsultAt: new Date(Date.now() + 14 * 86400000).toISOString(),
    physioSchedule: "Post-CABG Day 10–30 cardiac walking telemetry plan",
    localDoctorHandover: "Dr. M. Hasan (Dhaka National Heart Foundation Liaison)",
    checkInStatus: "scheduled",
    recoveryNotes: "Discharge handover & medication summary attached from authorized treating record.",
    escalatedFlag: false,
  });

  state.campaigns.push(
    {
      id: "cmp-bd-cardiac",
      tenantId: tMedoro,
      name: "Bangladesh Cardiac Bypass Outreach",
      countryCode: "BD",
      specialtySlug: "cardiac",
      channel: "google_ads",
      utmCampaign: "bd_cardiac_q4",
      budgetUsd: 2400,
      leadsCount: 38,
      bookingsCount: 6,
      active: true,
    },
    {
      id: "cmp-ng-ortho",
      tenantId: tMedoro,
      name: "Nigeria Joint Replacement Portal",
      countryCode: "NG",
      specialtySlug: "orthopaedics",
      channel: "whatsapp",
      utmCampaign: "ng_ortho_wa",
      budgetUsd: 1850,
      leadsCount: 24,
      bookingsCount: 3,
      active: true,
    },
    {
      id: "cmp-ae-onco",
      tenantId: tMedoro,
      name: "UAE & Oman Precision Oncology",
      countryCode: "AE",
      specialtySlug: "oncology",
      channel: "seo_landing",
      utmCampaign: "gulf_onco_seo",
      budgetUsd: 1200,
      leadsCount: 19,
      bookingsCount: 4,
      active: true,
    },
  );

  // Tenant B isolated case to verify zero cross-tenant leakage
  const patB = "pat-novamed-01";
  state.patients.push({
    id: patB,
    tenantId: tNovamed,
    patientRef: "NV-PAT-2001",
    fullName: "Amira Al-Harthi (NovaMed Isolated)",
    email: "amira@novamed-example.org",
    phone: "+971-50-000202",
    countryCode: "AE",
    preferredLanguage: "ar",
    preferredChannel: "email",
    preferredCurrency: "AED",
    emailVerified: true,
    createdAt: now,
  });

  state.cases.push({
    id: "case-novamed-01",
    tenantId: tNovamed,
    caseNumber: "NV-2026-2001",
    patientId: patB,
    patientName: "Amira Al-Harthi (NovaMed Isolated)",
    countryCode: "AE",
    specialtySlug: "oncology",
    procedureRequested: "Second Opinion & Oncology Protocol",
    cityPreference: "Mumbai",
    budgetTier: "premium",
    stage: "CLINICAL_REVIEW",
    leadScore: 91,
    leadSource: "agent",
    assignedCoordinatorName: "Sara K.",
    hospitalShareConsent: true,
    assignedHospitalIds: ["hosp-novamed-mumbai"],
    clinicalSummary: { aiExtractedFlag: true, note: "Confidential Tenant B oncology dossier" },
    aiSummaryExtracted: true,
    createdAt: now,
    updatedAt: now,
  });

  return state;
}

declare global {
  var __MEDORO_GLOBALCARE_STORE__: GlobalCareState | undefined;
}

export function getStore(): GlobalCareState {
  if (!globalThis.__MEDORO_GLOBALCARE_STORE__) {
    globalThis.__MEDORO_GLOBALCARE_STORE__ = createSeededGlobalCareStore();
  }
  return globalThis.__MEDORO_GLOBALCARE_STORE__;
}

/** Check whether live PostgreSQL via Prisma is currently reachable */
export async function checkPostgresConnectivity(): Promise<"postgresql" | "sandbox_memory"> {
  try {
    await Promise.race([
      db.$queryRaw`SELECT 1`,
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 800)),
    ]);
    return "postgresql";
  } catch {
    return "sandbox_memory";
  }
}

export function writeGcAudit(
  state: GlobalCareState,
  entry: Omit<GcAuditEntry, "id" | "createdAt">,
): GcAuditEntry {
  const row: GcAuditEntry = {
    id: randomUUID(),
    ...entry,
    createdAt: new Date().toISOString(),
  };
  state.auditLogs.unshift(row);
  return row;
}

export async function submitPatientEnquiryCase(
  input: {
    tenantId: string;
    fullName: string;
    email: string;
    phone?: string;
    countryCode: string;
    preferredLanguage?: string;
    preferredChannel?: string;
    preferredCurrency?: string;
    specialtySlug: string;
    procedureRequested: string;
    cityPreference?: string;
    budgetTier?: "economy" | "standard" | "premium" | "custom";
    clinicalHistory?: string;
    hospitalShareConsent: boolean;
    marketingConsent?: boolean;
    leadSource?: string;
    utmCampaign?: string;
    referralSlug?: string;
    actorContext?: GcSessionContext;
  },
  store: GlobalCareState = getStore(),
): Promise<{
  patient: GcPatientRecord;
  medicalCase: GcCaseRecord;
  aiLeadRun: GcAiTaskLog;
  estimate: EstimateResult;
}> {
  if (input.actorContext) {
    assertGcTenant(input.actorContext, input.tenantId, "enquiry submission");
  }
  const tenant = store.tenants.find((t) => t.id === input.tenantId);
  if (!tenant) throw new GcValidationError("Unknown GlobalCare tenant");

  const now = new Date().toISOString();
  const patientId = randomUUID();
  const patient: GcPatientRecord = {
    id: patientId,
    tenantId: input.tenantId,
    patientRef: `GC-PAT-${Math.floor(1000 + Math.random() * 8999)}`,
    fullName: input.fullName,
    email: input.email,
    phone: input.phone ?? "",
    countryCode: input.countryCode,
    preferredLanguage: input.preferredLanguage ?? "en",
    preferredChannel: input.preferredChannel ?? "whatsapp",
    preferredCurrency: input.preferredCurrency ?? "USD",
    emailVerified: false,
    createdAt: now,
  };
  store.patients.unshift(patient);

  store.consents.push({
    id: randomUUID(),
    tenantId: input.tenantId,
    patientId,
    purpose: "hospital_record_sharing",
    granted: Boolean(input.hospitalShareConsent),
    policyVersion: "DPDP-2026.1",
    grantedAt: now,
  });

  if (input.marketingConsent !== undefined) {
    store.consents.push({
      id: randomUUID(),
      tenantId: input.tenantId,
      patientId,
      purpose: "marketing_comms",
      granted: Boolean(input.marketingConsent),
      policyVersion: "DPDP-2026.1",
      grantedAt: now,
    });
  }

  const estimate = calculateTreatmentAndTripEstimate({
    countryCode: input.countryCode,
    specialtySlug: input.specialtySlug,
    procedureName: input.procedureRequested,
    city: input.cityPreference ?? "New Delhi",
    budgetTier: input.budgetTier ?? "standard",
    currency: input.preferredCurrency ?? "USD",
  });

  const leadResult = await executeGlobalCareAiAgent({
    agentKey: "lead_qualification",
    tenantId: input.tenantId,
    payload: {
      countryCode: input.countryCode,
      specialtySlug: input.specialtySlug,
      hasReports: Boolean(input.clinicalHistory),
      hasPassport: false,
    },
  });

  const summaryResult = await executeGlobalCareAiAgent({
    agentKey: "case_summary",
    tenantId: input.tenantId,
    payload: {
      countryCode: input.countryCode,
      specialtySlug: input.specialtySlug,
      procedureRequested: input.procedureRequested,
      clinicalHistory: input.clinicalHistory ?? "Initial enquiry submitted online.",
    },
  });

  const caseId = randomUUID();
  const caseRecord: GcCaseRecord = {
    id: caseId,
    tenantId: input.tenantId,
    caseNumber: `GC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
    patientId,
    patientName: patient.fullName,
    countryCode: input.countryCode,
    specialtySlug: input.specialtySlug,
    procedureRequested: input.procedureRequested,
    cityPreference: input.cityPreference,
    budgetTier: input.budgetTier ?? "standard",
    stage: input.hospitalShareConsent ? "DOCUMENT_COLLECTION" : "REGISTRATION",
    leadScore: Number(leadResult.output.leadScore ?? 55),
    leadSource: input.leadSource ?? "website",
    utmCampaign: input.utmCampaign,
    assignedCoordinatorName: "Ananya Verma",
    hospitalShareConsent: Boolean(input.hospitalShareConsent),
    assignedHospitalIds: [],
    clinicalSummary: summaryResult.output,
    aiSummaryExtracted: true,
    estimateSnapshot: estimate,
    createdAt: now,
    updatedAt: now,
  };
  store.cases.unshift(caseRecord);
  store.journeys.set(caseId, buildDefaultStages("Ananya Verma", 1));

  // If attributed to a campaign UTM, increment count
  if (input.utmCampaign) {
    const camp = store.campaigns.find(
      (c) => c.tenantId === input.tenantId && c.utmCampaign === input.utmCampaign,
    );
    if (camp) camp.leadsCount += 1;
  }

  // Event-driven trigger: log AI run + initialize travel/visa tracker + audit event
  const aiLog: GcAiTaskLog = {
    id: randomUUID(),
    tenantId: input.tenantId,
    agentKey: "lead_qualification",
    agentName: leadResult.agentName,
    caseId,
    providerUsed: leadResult.providerUsed,
    status: leadResult.status,
    escalationReason: leadResult.escalationReason,
    tokensEstimated: leadResult.tokensEstimated,
    output: leadResult.output,
    createdAt: now,
  };
  store.aiLogs.unshift(aiLog);

  store.travelVisas.set(caseId, {
    caseId,
    tenantId: input.tenantId,
    visaType: "e_medical",
    attendantCount: 1,
    hospitalInviteIssued: false,
    visaStatus: "checklist_pending",
    checklist: [
      { item: "Patient passport bio scan", done: false },
      { item: "Clinical summary reviewed by hospital", done: false },
      { item: "Official indianvisaonline.gov.in application", done: false },
    ],
    pickupStatus: "pending",
    interpreterLanguage: input.preferredLanguage ?? "English",
    priceSource: "indicative_estimate",
  });

  writeGcAudit(store, {
    tenantId: input.tenantId,
    actorId: input.actorContext?.userId ?? patientId,
    actorRole: input.actorContext?.role ?? "PATIENT",
    action: "CASE_CREATED",
    entity: "GcMedicalCase",
    entityId: caseId,
    detail: { caseNumber: caseRecord.caseNumber, consentHospitalSharing: caseRecord.hospitalShareConsent },
  });

  return { patient, medicalCase: caseRecord, aiLeadRun: aiLog, estimate };
}

export async function uploadCaseDocumentWithOcr(
  ctx: GcSessionContext,
  input: {
    caseId: string;
    fileName: string;
    mimeType: string;
    bytesSize: number;
    rawText?: string;
    docCategory?: string;
  },
  store: GlobalCareState = getStore(),
): Promise<{ document: GcDocumentRecord; aiRun: GcAiTaskLog }> {
  const c = store.cases.find((x) => x.id === input.caseId);
  if (!c) throw new GcValidationError("Medical case not found");
  assertGcTenant(ctx, c.tenantId, "medical case");

  const ai = await executeGlobalCareAiAgent({
    agentKey: "doc_extraction",
    tenantId: ctx.tenantId,
    caseId: c.id,
    actorUserId: ctx.userId,
    payload: { fileName: input.fileName, rawText: input.rawText ?? "" },
  });

  const now = new Date().toISOString();
  const doc: GcDocumentRecord = {
    id: randomUUID(),
    tenantId: ctx.tenantId,
    caseId: c.id,
    fileName: input.fileName,
    mimeType: input.mimeType,
    bytesSize: input.bytesSize,
    storageKey: `${ctx.tenantId}/${c.id}/${input.fileName.replace(/[^A-Za-z0-9._-]/g, "_")}`,
    docCategory: String(ai.output.detectedCategory ?? input.docCategory ?? "lab_report"),
    ocrStatus: ai.output.ocrEngineStatus === "remote_configured" ? "extracted" : "fallback_parsed",
    aiExtractedData: ai.output,
    aiExtractedFlag: true,
    humanReviewRequired: true,
    verifiedByClinician: false,
    uploadedAt: now,
  };
  store.documents.unshift(doc);

  const aiRun: GcAiTaskLog = {
    id: randomUUID(),
    tenantId: ctx.tenantId,
    agentKey: "doc_extraction",
    agentName: ai.agentName,
    caseId: c.id,
    providerUsed: ai.providerUsed,
    status: ai.status,
    escalationReason: ai.escalationReason,
    tokensEstimated: ai.tokensEstimated,
    output: ai.output,
    createdAt: now,
  };
  store.aiLogs.unshift(aiRun);

  writeGcAudit(store, {
    tenantId: ctx.tenantId,
    actorId: ctx.userId,
    actorRole: ctx.role,
    action: "MEDICAL_DOC_UPLOADED_AI_EXTRACTED",
    entity: "GcMedicalDocument",
    entityId: doc.id,
    detail: { fileName: doc.fileName, aiExtractedFlag: true },
  });

  return { document: doc, aiRun };
}

export function verifyHospitalPartner(
  ctx: GcSessionContext,
  input: {
    hospitalId: string;
    nextStatus: GcHospitalVerificationStatus;
    accreditationBody?: string;
    accreditationRef?: string;
    notes?: string;
  },
  store: GlobalCareState = getStore(),
): HospitalMatchCandidate {
  assertGcPermission(ctx, "hospital:verify");
  const hospital = store.hospitals.find((h) => h.id === input.hospitalId);
  if (!hospital) throw new GcValidationError("Hospital not found");
  assertGcTenant(ctx, hospital.tenantId, "hospital");

  if (input.nextStatus === "verified" && (!input.accreditationRef || input.accreditationRef.trim().length < 4)) {
    throw new GcValidationError("Accreditation reference number is mandatory before approving a hospital");
  }

  hospital.verificationStatus = input.nextStatus;
  if (input.accreditationBody) hospital.accreditationBody = input.accreditationBody;
  if (input.accreditationRef) hospital.accreditationRef = input.accreditationRef;

  writeGcAudit(store, {
    tenantId: ctx.tenantId,
    actorId: ctx.userId,
    actorRole: ctx.role,
    action: "HOSPITAL_VERIFICATION_UPDATED",
    entity: "GcHospital",
    entityId: hospital.id,
    detail: { nextStatus: input.nextStatus, accreditationRef: hospital.accreditationRef, notes: input.notes },
  });

  return hospital;
}

export function distributeCaseToHospital(
  ctx: GcSessionContext,
  input: { caseId: string; hospitalId: string },
  store: GlobalCareState = getStore(),
): GcCaseRecord {
  assertGcPermission(ctx, "case:distribute");
  const c = store.cases.find((x) => x.id === input.caseId);
  if (!c) throw new GcValidationError("Case not found");
  assertGcTenant(ctx, c.tenantId, "case");
  assertConsentGranted(c.hospitalShareConsent, "distributing medical records to hospitals");

  const hosp = store.hospitals.find((h) => h.id === input.hospitalId);
  if (!hosp) throw new GcValidationError("Hospital not found");
  assertGcTenant(ctx, hosp.tenantId, "hospital");
  if (hosp.verificationStatus !== "verified") {
    throw new GcValidationError("Cannot route patient cases to an unverified hospital");
  }

  if (!c.assignedHospitalIds.includes(hosp.id)) {
    c.assignedHospitalIds.push(hosp.id);
  }
  c.stage = "HOSPITAL_MATCHING";
  c.updatedAt = new Date().toISOString();

  writeGcAudit(store, {
    tenantId: ctx.tenantId,
    actorId: ctx.userId,
    actorRole: ctx.role,
    action: "CASE_DISTRIBUTED_TO_HOSPITAL",
    entity: "GcMedicalCase",
    entityId: c.id,
    detail: { hospitalId: hosp.id, hospitalName: hosp.displayName },
  });

  return c;
}

export async function submitHospitalQuotation(
  ctx: GcSessionContext,
  input: {
    caseId: string;
    hospitalId: string;
    doctorName: string;
    procedureName: string;
    roomCategory: string;
    currency: string;
    consultationMinor: number;
    investigationsMinor: number;
    procedureMinor: number;
    roomIcuMinor: number;
    medicinesConsumablesMinor: number;
    otherChargesMinor: number;
    expectedStayDays: number;
    expectedRecoveryDays: number;
    inclusions: string[];
    exclusions: string[];
    priceNature: "provisional_estimate" | "confirmed_hospital_quote";
    authorizedBy: string;
    notes?: string;
  },
  store: GlobalCareState = getStore(),
): Promise<GcQuotationRecord> {
  assertGcPermission(ctx, "hospital:quote");
  assertHospitalScope(ctx, input.hospitalId);

  const c = store.cases.find((x) => x.id === input.caseId);
  if (!c) throw new GcValidationError("Case not found");
  assertGcTenant(ctx, c.tenantId, "case");
  if (!c.assignedHospitalIds.includes(input.hospitalId)) {
    throw new GcValidationError("Hospital is not authorized/assigned to quote this patient case");
  }

  const hosp = store.hospitals.find((h) => h.id === input.hospitalId && h.verificationStatus === "verified");
  if (!hosp) throw new GcValidationError("Verified hospital record required");

  const baseSum =
    input.consultationMinor +
    input.investigationsMinor +
    input.procedureMinor +
    input.roomIcuMinor +
    input.medicinesConsumablesMinor +
    input.otherChargesMinor;

  const quote: GcQuotationRecord = {
    id: randomUUID(),
    tenantId: ctx.tenantId,
    caseId: c.id,
    hospitalId: hosp.id,
    hospitalName: hosp.displayName,
    doctorName: input.doctorName,
    procedureName: input.procedureName,
    roomCategory: input.roomCategory,
    currency: input.currency,
    consultationMinor: input.consultationMinor,
    investigationsMinor: input.investigationsMinor,
    procedureMinor: input.procedureMinor,
    roomIcuMinor: input.roomIcuMinor,
    medicinesConsumablesMinor: input.medicinesConsumablesMinor,
    otherChargesMinor: input.otherChargesMinor,
    totalMinMinor: baseSum,
    totalMaxMinor: Math.round(baseSum * 1.12),
    expectedStayDays: input.expectedStayDays,
    expectedRecoveryDays: input.expectedRecoveryDays,
    inclusions: input.inclusions,
    exclusions: input.exclusions,
    priceNature: input.priceNature,
    quoteStatus: "submitted_by_hospital",
    validUntil: new Date(Date.now() + 30 * 86400000).toISOString(),
    authorizedBy: input.authorizedBy,
    notes: input.notes,
    createdAt: new Date().toISOString(),
  };

  store.quotations.unshift(quote);
  c.stage = "QUOTATION_RECEIVED";
  c.updatedAt = new Date().toISOString();

  await executeGlobalCareAiAgent({
    agentKey: "quote_analysis",
    tenantId: ctx.tenantId,
    caseId: c.id,
    actorUserId: ctx.userId,
    payload: { quotes: [quote] },
  });

  writeGcAudit(store, {
    tenantId: ctx.tenantId,
    actorId: ctx.userId,
    actorRole: ctx.role,
    action: "HOSPITAL_QUOTATION_SUBMITTED",
    entity: "GcHospitalQuotation",
    entityId: quote.id,
    detail: { caseId: c.id, totalMinMinor: quote.totalMinMinor, priceNature: quote.priceNature },
  });

  return quote;
}

export function createAndAcceptProposal(
  ctx: GcSessionContext,
  input: {
    caseId: string;
    quotationIds: string[];
    operatorNotes: string;
    acceptedQuoteId: string;
    financeModel?: GcFinanceModel;
  },
  store: GlobalCareState = getStore(),
): { proposal: GcProposalRecord; invoice: GcInvoiceRecord; followUp: GcFollowUpRecord } {
  const c = store.cases.find((x) => x.id === input.caseId);
  if (!c) throw new GcValidationError("Case not found");
  assertGcTenant(ctx, c.tenantId, "case");

  const chosenQuote = store.quotations.find(
    (q) => q.id === input.acceptedQuoteId && q.tenantId === ctx.tenantId && q.caseId === c.id,
  );
  if (!chosenQuote) throw new GcValidationError("Selected quotation not found for case");
  chosenQuote.quoteStatus = "accepted";

  const tripBudget = calculateTreatmentAndTripEstimate({
    countryCode: c.countryCode,
    specialtySlug: c.specialtySlug,
    budgetTier: c.budgetTier,
    hospitalDaysOverride: chosenQuote.expectedStayDays,
    recoveryDaysOverride: chosenQuote.expectedRecoveryDays,
    currency: chosenQuote.currency,
  });

  const now = new Date().toISOString();
  const proposal: GcProposalRecord = {
    id: randomUUID(),
    tenantId: ctx.tenantId,
    caseId: c.id,
    quotationIds: input.quotationIds,
    tripBudget,
    operatorNotes: input.operatorNotes,
    status: "accepted",
    acceptedQuoteId: chosenQuote.id,
    sentAt: now,
    respondedAt: now,
  };
  store.proposals.unshift(proposal);

  c.stage = "BOOKING_CONFIRMATION";
  c.updatedAt = now;

  // Trigger travel/visa readiness & invoice & recovery schedule
  const tv = store.travelVisas.get(c.id);
  if (tv) {
    tv.hospitalInviteIssued = true;
    tv.hospitalInviteRef = `INV-${c.caseNumber}`;
    tv.visaStatus = "invite_issued";
  }

  const financeModel = input.financeModel ?? "hospital_direct";
  const coordFee = Math.round(chosenQuote.totalMinMinor * 0.08);
  const travelFee = 18000;
  const taxFee = Math.round(coordFee * 0.18);
  const invTotals = buildInvoiceTotals({
    financeModel,
    hospitalTreatmentMinor: chosenQuote.totalMinMinor,
    coordinationFeeMinor: coordFee,
    travelLodgingMinor: travelFee,
    taxMinor: taxFee,
  });

  const invoice: GcInvoiceRecord = {
    id: randomUUID(),
    tenantId: ctx.tenantId,
    invoiceNo: `GC-INV-${Math.floor(1000 + Math.random() * 8999)}`,
    caseId: c.id,
    financeModel,
    currency: chosenQuote.currency,
    hospitalTreatmentMinor: chosenQuote.totalMinMinor,
    coordinationFeeMinor: coordFee,
    travelLodgingMinor: travelFee,
    taxMinor: taxFee,
    totalMinor: invTotals.totalMinor,
    paidMinor: 0,
    refundedMinor: 0,
    status: "issued",
    createdAt: now,
  };
  store.invoices.unshift(invoice);

  const followUp: GcFollowUpRecord = {
    id: randomUUID(),
    tenantId: ctx.tenantId,
    caseId: c.id,
    patientId: c.patientId,
    teleconsultAt: new Date(Date.now() + 30 * 86400000).toISOString(),
    physioSchedule: "Post-discharge phased mobility & remote vitals review",
    localDoctorHandover: "Pending home-country GP nomination by patient",
    checkInStatus: "scheduled",
    recoveryNotes: "Initialized upon booking confirmation.",
    escalatedFlag: false,
  };
  store.followUps.unshift(followUp);

  writeGcAudit(store, {
    tenantId: ctx.tenantId,
    actorId: ctx.userId,
    actorRole: ctx.role,
    action: "PROPOSAL_ACCEPTED_AND_BOOKED",
    entity: "GcProposal",
    entityId: proposal.id,
    detail: { caseId: c.id, invoiceNo: invoice.invoiceNo, financeModel },
  });

  return { proposal, invoice, followUp };
}

export function recordInvoiceCollectionAndEvaluateCommission(
  ctx: GcSessionContext,
  input: { invoiceId: string; collectedDeltaMinor: number; refundDeltaMinor?: number; agentId?: string },
  store: GlobalCareState = getStore(),
): { invoice: GcInvoiceRecord; commission: GcCommissionEntry | null } {
  assertGcPermission(ctx, "finance:write");
  const inv = store.invoices.find((i) => i.id === input.invoiceId);
  if (!inv) throw new GcValidationError("Invoice not found");
  assertGcTenant(ctx, inv.tenantId, "invoice");

  inv.paidMinor += input.collectedDeltaMinor;
  if (input.refundDeltaMinor) inv.refundedMinor += input.refundDeltaMinor;
  if (inv.refundedMinor >= inv.paidMinor && inv.paidMinor > 0) {
    inv.status = "refunded";
  } else if (inv.paidMinor >= inv.totalMinor) {
    inv.status = "paid";
  } else if (inv.paidMinor > 0) {
    inv.status = "partially_paid";
  }

  const effectiveAgentId = input.agentId ?? inv.agentId;
  if (!effectiveAgentId) return { invoice: inv, commission: null };
  inv.agentId = effectiveAgentId;

  const agent = store.agents.find((a) => a.id === effectiveAgentId);
  if (!agent || agent.tenantId !== ctx.tenantId) {
    throw new GcValidationError("Agent not found within tenant");
  }

  const caseRec = store.cases.find((c) => c.id === inv.caseId);
  const evalOut = evaluateAgentCommission({
    agentId: agent.id,
    agentVerified: agent.verificationStatus === "verified",
    agreementSigned: agent.agreementSigned,
    invoiceCurrency: inv.currency,
    coordinationFeeMinor: inv.coordinationFeeMinor,
    hospitalTreatmentMinor: inv.hospitalTreatmentMinor,
    collectedMinor: inv.paidMinor,
    refundedMinor: inv.refundedMinor,
    totalInvoiceMinor: inv.totalMinor,
    financeModel: inv.financeModel,
    rateBps: agent.rateBps,
    categorySlug: caseRec?.specialtySlug ?? "cardiac",
  });

  const entry: GcCommissionEntry = {
    id: randomUUID(),
    tenantId: ctx.tenantId,
    agentId: agent.id,
    caseId: inv.caseId,
    invoiceId: inv.id,
    currency: inv.currency,
    eligibleBaseMinor: evalOut.eligibleBaseMinor,
    commissionMinor: evalOut.commissionMinor,
    eligible: evalOut.eligible,
    ineligibleReason: evalOut.ineligibleReason,
    payoutStatus: evalOut.payoutStatus,
    createdAt: new Date().toISOString(),
  };
  store.commissions.unshift(entry);

  writeGcAudit(store, {
    tenantId: ctx.tenantId,
    actorId: ctx.userId,
    actorRole: ctx.role,
    action: "PAYMENT_RECORDED_AND_COMMISSION_EVALUATED",
    entity: "GcInvoice",
    entityId: inv.id,
    detail: { collectedDeltaMinor: input.collectedDeltaMinor, eligible: entry.eligible, commissionMinor: entry.commissionMinor },
  });

  return { invoice: inv, commission: entry };
}

export function getTenantDashboardBundle(
  ctx: GcSessionContext,
  store: GlobalCareState = getStore(),
) {
  const tenant = store.tenants.find((t) => t.id === ctx.tenantId);
  const hospitals = store.hospitals.filter((h) => h.tenantId === ctx.tenantId);
  let cases = store.cases.filter((c) => c.tenantId === ctx.tenantId);
  let quotes = store.quotations.filter((q) => q.tenantId === ctx.tenantId);
  let agents = store.agents.filter((a) => a.tenantId === ctx.tenantId);
  let commissions = store.commissions.filter((c) => c.tenantId === ctx.tenantId);

  if (ctx.role === "HOSPITAL_ADMIN" || ctx.role === "CLINICAL_REVIEWER") {
    assertHospitalScope(ctx, ctx.hospitalId ?? "");
    cases = cases.filter((c) => c.assignedHospitalIds.includes(ctx.hospitalId!));
    quotes = quotes.filter((q) => q.hospitalId === ctx.hospitalId);
  }
  if (ctx.role === "AGENT_PARTNER") {
    assertAgentScope(ctx, ctx.agentId ?? "");
    agents = agents.filter((a) => a.id === ctx.agentId);
    commissions = commissions.filter((c) => c.agentId === ctx.agentId);
  }
  if (ctx.role === "PATIENT" && ctx.patientId) {
    cases = cases.filter((c) => c.patientId === ctx.patientId);
  }

  return {
    tenant,
    hospitals,
    cases,
    patients: store.patients.filter((p) => p.tenantId === ctx.tenantId),
    documents: store.documents.filter((d) => d.tenantId === ctx.tenantId && cases.some((c) => c.id === d.caseId)),
    quotations: quotes,
    proposals: store.proposals.filter((p) => p.tenantId === ctx.tenantId && cases.some((c) => c.id === p.caseId)),
    journeys: Object.fromEntries(cases.map((c) => [c.id, store.journeys.get(c.id) ?? []])),
    travelVisas: Object.fromEntries(cases.map((c) => [c.id, store.travelVisas.get(c.id)]).filter((x) => Boolean(x[1]))),
    agents,
    commissions,
    invoices: store.invoices.filter((i) => i.tenantId === ctx.tenantId),
    followUps: store.followUps.filter((f) => f.tenantId === ctx.tenantId),
    campaigns: store.campaigns.filter((cmp) => cmp.tenantId === ctx.tenantId),
    aiLogs: store.aiLogs.filter((l) => l.tenantId === ctx.tenantId).slice(0, 40),
    auditLogs: store.auditLogs.filter((a) => a.tenantId === ctx.tenantId).slice(0, 50),
    recommendationsSample: recommendVerifiedHospitals(hospitals, { specialtySlug: "cardiac" }),
  };
}
