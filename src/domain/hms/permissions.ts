export const HMS_PERMS = [
  "hms.org.manage",
  "hms.hospital.manage",
  "hms.audit.view",
  "hms.breakglass.request",
  "hms.breakglass.review",
  "hms.patient.view",
  "hms.patient.register",
  "hms.patient.edit",
  "hms.patient.merge",
  "hms.ehr.write",
  "hms.ehr.sign",
  "hms.consent.manage",
  "hms.doctor.manage",
  "hms.doctor.view",
  "hms.opd.view",
  "hms.opd.manage",
  "hms.encounter.write",
  "hms.encounter.sign",
  "hms.lis.view",
  "hms.lis.order",
  "hms.lis.collect",
  "hms.lis.enter",
  "hms.lis.verify",
  "hms.pharmacy.view",
  "hms.pharmacy.dispense",
  "hms.pharmacy.controlled",
  "hms.ipd.view",
  "hms.ipd.admit",
  "hms.ipd.discharge",
  "hms.er.triage",
  "hms.nursing.write",
  "hms.ris.view",
  "hms.ris.verify",
  "hms.ot.view",
  "hms.ot.manage",
  "hms.bloodbank.view",
  "hms.bloodbank.manage",
  "hms.billing.view",
  "hms.billing.manage",
  "hms.billing.refund",
  "hms.beneficiary.manage",
  "hms.insurance.manage",
  "hms.stores.manage",
  "hms.services.manage",
  "hms.grievance.manage",
  "hms.command.view",
  "hms.ai.use",
  "hms.sync.manage",
  // MEDORO PharmaFlow
  "hms.pharmaflow.view",
  "hms.pharmaflow.operate",
  "hms.pharmaflow.billing",
  "hms.pharmaflow.helpdesk",
  "hms.pharmaflow.override",
  "hms.pharmaflow.manage",
] as const;

export type HmsPerm = (typeof HMS_PERMS)[number];

export const HMS_PERM_LABEL: Record<HmsPerm, string> = {
  "hms.org.manage": "Manage hospital organization & settings",
  "hms.hospital.manage": "Manage hospitals, buildings, departments & access",
  "hms.audit.view": "View immutable audit trail & patient access logs",
  "hms.breakglass.request": "Invoke emergency break-glass patient access",
  "hms.breakglass.review": "Review and close break-glass access events",
  "hms.patient.view": "Search and view patient demographics & chart",
  "hms.patient.register": "Register new & emergency patients",
  "hms.patient.edit": "Edit patient demographics & attach documents",
  "hms.patient.merge": "Approve or reject duplicate patient merges",
  "hms.ehr.write": "Record allergies & medical history",
  "hms.ehr.sign": "Sign & amend clinical history entries",
  "hms.consent.manage": "Record & revoke patient consents and family access",
  "hms.doctor.manage": "Manage clinical doctor profiles & OPD schedules",
  "hms.doctor.view": "View clinical doctor directory & schedules",
  "hms.opd.view": "View OPD appointments and waiting queues",
  "hms.opd.manage": "Book, walk-in, reschedule, cancel & advance OPD queues",
  "hms.encounter.write": "Document SOAP notes, diagnoses, orders & e-prescriptions",
  "hms.encounter.sign": "Digitally sign clinical notes, prescriptions & encounters",
  "hms.lis.view": "View laboratory catalogue, worklists, samples & reports",
  "hms.lis.order": "Register laboratory visits and place test orders",
  "hms.lis.collect": "Collect, barcode, route & receive laboratory samples",
  "hms.lis.enter": "Enter test results, run QC & ingest analyzer output",
  "hms.lis.verify": "Pathologist verification, critical alerts & report release",
  "hms.pharmacy.view": "View hospital pharmacy prescription queue & inventory",
  "hms.pharmacy.dispense": "Dispense e-prescriptions using FEFO batches & POS billing",
  "hms.pharmacy.controlled": "Dispense & sign Schedule H1/X/NDPS controlled medicines",
  "hms.ipd.view": "View IPD admissions, wards, bed map & nursing charts",
  "hms.ipd.admit": "Admit, allocate beds & transfer IPD/ICU patients",
  "hms.ipd.discharge": "Authorize clinical & administrative IPD discharge",
  "hms.er.triage": "Register emergency arrivals, triage & medico-legal cases",
  "hms.nursing.write": "Record vitals, MAR medication administration, IO & handovers",
  "hms.ris.view": "View Radiology (RIS/PACS) schedules, DICOM links & reports",
  "hms.ris.verify": "Report and verify X-Ray/CT/MRI/USG radiology studies",
  "hms.ot.view": "View Operation Theatre schedules & checklists",
  "hms.ot.manage": "Schedule OT surgeries, safety checklists & operative/anaesthesia notes",
  "hms.bloodbank.view": "View blood donor registry, blood unit inventory & issues",
  "hms.bloodbank.manage": "Register donors, screen units, crossmatch & issue blood components",
  "hms.billing.view": "View OPD/IPD invoices, receipts & cashier reconciliation",
  "hms.billing.manage": "Create service tariffs, bills & collect hospital payments",
  "hms.billing.refund": "Process patient billing refunds & adjustments",
  "hms.beneficiary.manage": "Configure employee/dependent eligibility rules & issue referrals",
  "hms.insurance.manage": "Manage TPA providers, preauthorization & insurance claims",
  "hms.stores.manage": "Manage hospital stores, non-pharma procurement & biomedical assets",
  "hms.services.manage": "Manage diet, CSSD, biomedical waste, laundry, transport & MRD birth/death",
  "hms.grievance.manage": "Investigate, route & resolve patient grievances",
  "hms.command.view": "Access Medical Superintendent Management Command Centre",
  "hms.ai.use": "Use ABAC-scoped clinical & operational AI assistance drafts",
  "hms.sync.manage": "Manage on-premise hospital server nodes & hybrid cloud sync",
  "hms.pharmaflow.view": "PharmaFlow: view pharmacy orders, queues, counters & reports",
  "hms.pharmaflow.operate": "PharmaFlow: verify, prepare, call tokens, mark ready & run a counter",
  "hms.pharmaflow.billing": "PharmaFlow: raise pharmacy bills, collect payments & reconcile",
  "hms.pharmaflow.helpdesk": "PharmaFlow: walk-in bookings, tokens & patient assistance at the kiosk",
  "hms.pharmaflow.override": "PharmaFlow: approve substitutions, partial supply, credit, reassignment & exceptions",
  "hms.pharmaflow.manage": "PharmaFlow: configure pharmacies, counters, slots, templates & HMIS connectors",
};

export const HMS_ROLE_DEFAULTS: Record<string, readonly HmsPerm[]> = {
  Owner: [...HMS_PERMS],
  MedicalSuperintendent: [...HMS_PERMS],
  HospitalAdmin: [
    "hms.pharmaflow.view",
    "hms.pharmaflow.manage",
    "hms.hospital.manage",
    "hms.audit.view",
    "hms.breakglass.review",
    "hms.patient.view",
    "hms.patient.register",
    "hms.patient.edit",
    "hms.patient.merge",
    "hms.consent.manage",
    "hms.doctor.manage",
    "hms.doctor.view",
    "hms.opd.view",
    "hms.opd.manage",
    "hms.lis.view",
    "hms.lis.order",
    "hms.ipd.view",
    "hms.ipd.admit",
    "hms.ris.view",
    "hms.ot.view",
    "hms.bloodbank.view",
    "hms.billing.view",
    "hms.billing.manage",
    "hms.beneficiary.manage",
    "hms.insurance.manage",
    "hms.stores.manage",
    "hms.services.manage",
    "hms.grievance.manage",
    "hms.command.view",
    "hms.ai.use",
    "hms.sync.manage",
  ],
  Doctor: [
    "hms.patient.view",
    "hms.ehr.write",
    "hms.ehr.sign",
    "hms.consent.manage",
    "hms.breakglass.request",
    "hms.doctor.view",
    "hms.opd.view",
    "hms.opd.manage",
    "hms.encounter.write",
    "hms.encounter.sign",
    "hms.lis.view",
    "hms.lis.order",
    "hms.ipd.view",
    "hms.ipd.admit",
    "hms.ipd.discharge",
    "hms.er.triage",
    "hms.ris.view",
    "hms.ot.view",
    "hms.ot.manage",
    "hms.bloodbank.view",
    "hms.ai.use",
  ],
  Nurse: [
    "hms.patient.view",
    "hms.ehr.write",
    "hms.breakglass.request",
    "hms.doctor.view",
    "hms.opd.view",
    "hms.opd.manage",
    "hms.encounter.write",
    "hms.lis.view",
    "hms.lis.collect",
    "hms.ipd.view",
    "hms.ipd.admit",
    "hms.er.triage",
    "hms.nursing.write",
    "hms.ot.view",
    "hms.bloodbank.view",
    "hms.services.manage",
  ],
  Receptionist: [
    "hms.pharmaflow.view",
    "hms.pharmaflow.helpdesk",
    "hms.patient.view",
    "hms.patient.register",
    "hms.patient.edit",
    "hms.consent.manage",
    "hms.doctor.view",
    "hms.opd.view",
    "hms.opd.manage",
    "hms.lis.view",
    "hms.lis.order",
    "hms.ipd.view",
    "hms.er.triage",
    "hms.billing.view",
    "hms.billing.manage",
    "hms.grievance.manage",
  ],
  Radiologist: [
    "hms.patient.view",
    "hms.ris.view",
    "hms.ris.verify",
    "hms.ai.use",
  ],
  BloodBankOfficer: [
    "hms.patient.view",
    "hms.bloodbank.view",
    "hms.bloodbank.manage",
  ],
  BillingClerk: [
    "hms.pharmaflow.view",
    "hms.pharmaflow.billing",
    "hms.patient.view",
    "hms.ipd.view",
    "hms.billing.view",
    "hms.billing.manage",
    "hms.beneficiary.manage",
    "hms.insurance.manage",
  ],
  LabTechnician: [
    "hms.patient.view",
    "hms.lis.view",
    "hms.lis.order",
    "hms.lis.collect",
    "hms.lis.enter",
  ],
  Pathologist: [
    "hms.patient.view",
    "hms.lis.view",
    "hms.lis.order",
    "hms.lis.enter",
    "hms.lis.verify",
  ],
  MedicalRecordsOfficer: [
    "hms.patient.view",
    "hms.patient.edit",
    "hms.patient.merge",
    "hms.audit.view",
    "hms.consent.manage",
    "hms.doctor.view",
  ],
  Pharmacist: [
    "hms.patient.view",
    "hms.doctor.view",
    "hms.pharmacy.view",
    "hms.pharmacy.dispense",
    "hms.pharmacy.controlled",
    "hms.pharmaflow.view",
    "hms.pharmaflow.operate",
  ],
  PharmacyManager: [
    "hms.patient.view",
    "hms.doctor.view",
    "hms.pharmacy.view",
    "hms.pharmacy.dispense",
    "hms.pharmacy.controlled",
    "hms.billing.view",
    "hms.billing.manage",
    "hms.pharmaflow.view",
    "hms.pharmaflow.operate",
    "hms.pharmaflow.billing",
    "hms.pharmaflow.helpdesk",
    "hms.pharmaflow.override",
    "hms.pharmaflow.manage",
  ],
  PharmacyBillingOperator: [
    "hms.patient.view",
    "hms.billing.view",
    "hms.billing.manage",
    "hms.billing.refund",
    "hms.pharmaflow.view",
    "hms.pharmaflow.billing",
  ],
  PharmacyHelpdesk: [
    "hms.patient.view",
    "hms.pharmaflow.view",
    "hms.pharmaflow.helpdesk",
  ],
};

export class HmsForbiddenError extends Error {
  status = 403;
  constructor(public readonly code: string, message?: string) {
    super(message ?? `Access denied (${HMS_PERM_LABEL[code as HmsPerm] ?? code}).`);
  }
}

/**
 * Resolves effective HMS permissions from the user's Medoro role, per-user grants/revokes,
 * and standard role templates. Owners retain full organization capabilities.
 */
export function resolveHmsPerms(input: {
  realRole: string;
  role: string;
  rawPerms: readonly string[];
  grants?: readonly string[];
  revokes?: readonly string[];
}): Set<HmsPerm> {
  const out = new Set<HmsPerm>();
  const template = HMS_ROLE_DEFAULTS[input.role] ?? [];
  for (const p of template) out.add(p);
  if (input.realRole === "Owner" && input.role === "Owner") {
    for (const p of HMS_PERMS) out.add(p);
  }
  for (const p of input.rawPerms) {
    if ((HMS_PERMS as readonly string[]).includes(p)) out.add(p as HmsPerm);
  }
  // Map core Medoro admin/report permissions when explicit HMS role rows haven't been assigned yet
  if (input.rawPerms.includes("users")) {
    out.add("hms.hospital.manage");
    out.add("hms.doctor.manage");
    out.add("hms.patient.merge");
  }
  if (input.rawPerms.includes("reports")) {
    out.add("hms.audit.view");
    out.add("hms.breakglass.review");
  }
  if (input.rawPerms.includes("sale")) {
    out.add("hms.pharmacy.view");
    out.add("hms.pharmacy.dispense");
  }
  for (const g of input.grants ?? []) {
    if ((HMS_PERMS as readonly string[]).includes(g)) out.add(g as HmsPerm);
  }
  for (const r of input.revokes ?? []) {
    out.delete(r as HmsPerm);
  }
  return out;
}

export type AccessScopeRecord = {
  hospitalId: string;
  scopeType: string; // organization | hospital | department
  departmentIds: string[];
  canBreakGlass: boolean;
  active: boolean;
};

export type AbacDecision =
  | { allowed: true; via: "org_admin" | "hospital_scope" | "department_scope" | "break_glass"; breakGlassId?: string }
  | { allowed: false; reason: string };

/**
 * Pure ABAC policy evaluator combining hospital/department scope with emergency break-glass override.
 */
export function evaluateHospitalAbac(params: {
  isOrgAdmin: boolean;
  hospitalId: string;
  departmentId?: string | null;
  accesses: readonly AccessScopeRecord[];
  activeBreakGlassId?: string | null;
}): AbacDecision {
  if (params.isOrgAdmin) return { allowed: true, via: "org_admin" };
  const match = params.accesses.find((a) => a.active && a.hospitalId === params.hospitalId);
  if (match) {
    if (match.scopeType === "organization" || match.scopeType === "hospital") {
      return { allowed: true, via: "hospital_scope" };
    }
    if (match.scopeType === "department") {
      if (!params.departmentId || match.departmentIds.includes(params.departmentId)) {
        return { allowed: true, via: "department_scope" };
      }
    }
  }
  if (params.activeBreakGlassId) {
    return { allowed: true, via: "break_glass", breakGlassId: params.activeBreakGlassId };
  }
  return {
    allowed: false,
    reason: "You are not assigned to this hospital or department. Request emergency break-glass access if clinically urgent.",
  };
}
