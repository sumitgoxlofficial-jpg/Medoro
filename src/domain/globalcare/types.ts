import type { GcFinanceModel, GcHospitalVerificationStatus, GcRole } from "@prisma/client";

export type { GcFinanceModel, GcHospitalVerificationStatus, GcRole };

export type GcPermission =
  | "tenant:manage"
  | "ai:configure"
  | "hospital:verify"
  | "hospital:quote"
  | "hospital:case_view"
  | "case:read"
  | "case:write"
  | "case:distribute"
  | "proposal:approve"
  | "patient:own"
  | "agent:submit_lead"
  | "agent:view_commissions"
  | "finance:read"
  | "finance:write"
  | "travel:manage"
  | "recovery:manage"
  | "analytics:read"
  | "audit:read";

export const GC_ROLE_PERMS: Record<GcRole, readonly GcPermission[]> = {
  SUPER_ADMIN: [
    "tenant:manage",
    "ai:configure",
    "hospital:verify",
    "analytics:read",
    "audit:read",
    // Note: SUPER_ADMIN does not hold patient:own or direct un-audited clinical write by default
  ],
  ORG_ADMIN: [
    "ai:configure",
    "hospital:verify",
    "case:read",
    "case:write",
    "case:distribute",
    "proposal:approve",
    "finance:read",
    "finance:write",
    "travel:manage",
    "recovery:manage",
    "analytics:read",
    "audit:read",
  ],
  OPS_MANAGER: [
    "hospital:verify",
    "case:read",
    "case:write",
    "case:distribute",
    "proposal:approve",
    "travel:manage",
    "recovery:manage",
    "analytics:read",
  ],
  PATIENT_COORDINATOR: [
    "case:read",
    "case:write",
    "travel:manage",
    "recovery:manage",
  ],
  SALES_EXEC: [
    "case:read",
    "case:write",
    "proposal:approve",
    "analytics:read",
  ],
  FINANCE_MANAGER: [
    "case:read",
    "finance:read",
    "finance:write",
    "analytics:read",
    "audit:read",
  ],
  HOSPITAL_ADMIN: [
    "hospital:case_view",
    "hospital:quote",
    "finance:read",
  ],
  CLINICAL_REVIEWER: [
    "hospital:case_view",
    "hospital:quote",
    "recovery:manage",
  ],
  AGENT_PARTNER: [
    "agent:submit_lead",
    "agent:view_commissions",
  ],
  PATIENT: ["patient:own"],
};

export const GC_JOURNEY_STAGES = [
  "NEW_ENQUIRY",
  "REGISTRATION",
  "DOCUMENT_COLLECTION",
  "DOCUMENT_VERIFICATION",
  "CLINICAL_REVIEW",
  "HOSPITAL_MATCHING",
  "QUOTATION_RECEIVED",
  "PROPOSAL_SENT",
  "PATIENT_ACCEPTANCE",
  "BOOKING_CONFIRMATION",
  "VISA_DOCUMENT_ASSISTANCE",
  "TRAVEL_CONFIRMATION",
  "ARRIVAL_IN_INDIA",
  "AIRPORT_PICKUP",
  "HOSPITAL_ADMISSION",
  "TREATMENT",
  "DISCHARGE",
  "RECOVERY",
  "RETURN_TRAVEL",
  "POST_TREATMENT_FOLLOW_UP",
  "CASE_CLOSURE",
] as const;

export type GcJourneyStageCode = (typeof GC_JOURNEY_STAGES)[number];

export interface GcSpecialtySpec {
  slug: string;
  name: string;
  exampleProcedures: string[];
  typicalStayDays: [number, number];
  typicalRecoveryDays: number;
  baseInrRange: [number, number]; // INR whole rupees (low, high)
}

export const GC_SPECIALTIES: GcSpecialtySpec[] = [
  {
    slug: "cardiac",
    name: "Cardiac Surgery & Cardiology",
    exampleProcedures: ["Coronary Artery Bypass (CABG)", "Heart Valve Replacement", "Angioplasty"],
    typicalStayDays: [6, 10],
    typicalRecoveryDays: 14,
    baseInrRange: [280000, 620000],
  },
  {
    slug: "orthopaedics",
    name: "Orthopaedics & Joint Replacement",
    exampleProcedures: ["Total Knee Replacement", "Total Hip Replacement", "Arthroscopic Reconstruction"],
    typicalStayDays: [5, 8],
    typicalRecoveryDays: 14,
    baseInrRange: [210000, 480000],
  },
  {
    slug: "oncology",
    name: "Oncology & Cancer Care",
    exampleProcedures: ["Surgical Oncology Resection", "Chemotherapy Cycle Plan", "Precision Radiotherapy"],
    typicalStayDays: [5, 12],
    typicalRecoveryDays: 14,
    baseInrRange: [260000, 850000],
  },
  {
    slug: "neurosurgery",
    name: "Neurosurgery & Spine",
    exampleProcedures: ["Microdiscectomy & Spine Fusion", "Craniotomy Tumor Resection", "DBS Evaluation"],
    typicalStayDays: [6, 10],
    typicalRecoveryDays: 16,
    baseInrRange: [320000, 740000],
  },
  {
    slug: "ophthalmology",
    name: "Ophthalmology & Eye Care",
    exampleProcedures: ["Cataract Phacoemulsification", "Retinal Vitrectomy", "Corneal Care"],
    typicalStayDays: [2, 4],
    typicalRecoveryDays: 7,
    baseInrRange: [55000, 185000],
  },
  {
    slug: "kidney",
    name: "Nephrology & Urology",
    exampleProcedures: ["Robotic Prostatectomy", "Complex PCNL Stone Removal", "Chronic Kidney Protocol"],
    typicalStayDays: [4, 9],
    typicalRecoveryDays: 12,
    baseInrRange: [190000, 540000],
  },
  {
    slug: "liver",
    name: "Hepatology & GI Surgery",
    exampleProcedures: ["Hepatobiliary Resection", "ERCP & Complex Stenting", "Cirrhosis Management"],
    typicalStayDays: [6, 14],
    typicalRecoveryDays: 18,
    baseInrRange: [290000, 920000],
  },
  {
    slug: "dental",
    name: "Dental Implants & Maxillofacial",
    exampleProcedures: ["Full-Arch Implant Restoration", "Zygomatic Implants", "Jaw Reconstruction"],
    typicalStayDays: [3, 6],
    typicalRecoveryDays: 7,
    baseInrRange: [85000, 320000],
  },
  {
    slug: "fertility",
    name: "Fertility & Reproductive Care",
    exampleProcedures: ["IVF / ICSI Cycle", "Laparoscopic Myomectomy", "Fertility Preservation"],
    typicalStayDays: [10, 18],
    typicalRecoveryDays: 5,
    baseInrRange: [160000, 360000],
  },
  {
    slug: "cosmetic",
    name: "Reconstructive & Aesthetic Surgery",
    exampleProcedures: ["Microvascular Reconstruction", "Craniofacial Repair", "Bariatric Contouring"],
    typicalStayDays: [3, 7],
    typicalRecoveryDays: 10,
    baseInrRange: [140000, 420000],
  },
];

export type GcAiAgentKey =
  | "lead_qualification"
  | "patient_support"
  | "doc_extraction"
  | "case_summary"
  | "hospital_matching"
  | "quote_analysis"
  | "travel_planning"
  | "cost_estimation"
  | "translation"
  | "follow_up"
  | "sales_assistant"
  | "ops_assistant"
  | "finance_reporting"
  | "mgmt_intel";

export interface GcAiAgentDefinition {
  key: GcAiAgentKey;
  displayName: string;
  scope: string;
  humanEscalationRequired: boolean;
  clinicalDecisionAllowed: false;
}

export const GC_AI_AGENTS: GcAiAgentDefinition[] = [
  { key: "lead_qualification", displayName: "AI Lead Qualification Agent", scope: "Score country, specialty, urgency & missing fields", humanEscalationRequired: false, clinicalDecisionAllowed: false },
  { key: "patient_support", displayName: "AI Patient Support Agent", scope: "Non-clinical FAQ, visa checklists & stage status", humanEscalationRequired: true, clinicalDecisionAllowed: false },
  { key: "doc_extraction", displayName: "AI Medical Document Extraction Agent", scope: "OCR parse & chronological document indexing (marked AI-extracted)", humanEscalationRequired: true, clinicalDecisionAllowed: false },
  { key: "case_summary", displayName: "AI Case Summary Agent", scope: "Preliminary structured patient packet for human clinician review", humanEscalationRequired: true, clinicalDecisionAllowed: false },
  { key: "hospital_matching", displayName: "AI Hospital Matching Agent", scope: "Filter & weight verified hospitals by clinical capabilities & SLA", humanEscalationRequired: true, clinicalDecisionAllowed: false },
  { key: "quote_analysis", displayName: "AI Quotation Analysis Agent", scope: "Highlight line-item exclusions, stay days & variances", humanEscalationRequired: true, clinicalDecisionAllowed: false },
  { key: "travel_planning", displayName: "AI Travel Planning Agent", scope: "Compose multi-scenario flight, hotel & airport transfer itineraries", humanEscalationRequired: false, clinicalDecisionAllowed: false },
  { key: "cost_estimation", displayName: "AI Cost Estimation Agent", scope: "Compute transparent medical + non-medical indicative budgets", humanEscalationRequired: false, clinicalDecisionAllowed: false },
  { key: "translation", displayName: "AI Translation Agent", scope: "Multilingual templates & coordinator message drafts (EN/AR/BN/FR/RU/HI)", humanEscalationRequired: false, clinicalDecisionAllowed: false },
  { key: "follow_up", displayName: "AI Follow-up Agent", scope: "Post-discharge adherence check-ins & symptom escalation flags", humanEscalationRequired: true, clinicalDecisionAllowed: false },
  { key: "sales_assistant", displayName: "AI Sales Assistant", scope: "Proposal follow-up drafts & quote clarification checklists", humanEscalationRequired: true, clinicalDecisionAllowed: false },
  { key: "ops_assistant", displayName: "AI Operations Assistant", scope: "SLA deadline watch, document reminders & task routing", humanEscalationRequired: false, clinicalDecisionAllowed: false },
  { key: "finance_reporting", displayName: "AI Finance Reporting Assistant", scope: "Summarize verified invoice collections, refunds & eligible commissions", humanEscalationRequired: true, clinicalDecisionAllowed: false },
  { key: "mgmt_intel", displayName: "AI Management Intelligence Agent", scope: "Executive cohort KPIs & scenario conversion projections", humanEscalationRequired: false, clinicalDecisionAllowed: false },
];

export const GC_COMPLIANCE_NOTICE =
  "Indicative estimates and AI-extracted summaries are informational only. Clinical decisions, final diagnosis, treatment recommendations, and binding medical quotations are provided solely by verified treating hospitals and licensed medical practitioners. MEDORO is not a government visa authority and does not broker human organs.";
