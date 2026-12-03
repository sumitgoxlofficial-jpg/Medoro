import { z } from "zod";
import { zId } from "@/lib/id";

export const SERVICE_CATEGORIES = [
  "opd_consult",
  "ipd_bed",
  "lab",
  "radiology",
  "ot",
  "procedure",
  "nursing",
  "diet",
  "ambulance",
  "package",
] as const;

export const createTariffPlanSchema = z.object({
  code: z.string().trim().min(2).max(24).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(120),
  planType: z.enum(["standard", "cash", "corporate", "insurance", "employee_benefit"]),
  discountPct: z.number().int().min(0).max(100).default(0),
});

export const createServiceItemSchema = z.object({
  code: z.string().trim().min(2).max(32).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(160),
  category: z.enum(SERVICE_CATEGORIES),
  baseRateRupees: z.number().min(0),
  taxPct: z.number().int().min(0).max(28).default(0),
  isPackage: z.boolean().default(false),
});

export const createBeneficiaryRuleSchema = z.object({
  code: z.string().trim().min(2).max(32).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(120),
  employmentTypes: z.array(z.string().trim().min(1)).min(1),
  maxDependents: z.number().int().min(0).max(20).default(4),
  childMaxAgeYears: z.number().int().min(1).max(35).default(25),
  spouseEligible: z.boolean().default(true),
  retiredEligible: z.boolean().default(true),
  annualLimitRupees: z.number().min(0).default(0),
  coPayPct: z.number().int().min(0).max(100).default(0),
  requiresReferralAuth: z.boolean().default(false),
  opdCovered: z.boolean().default(true),
  ipdCovered: z.boolean().default(true),
  roomEntitlement: z.enum(["general", "semi_private", "private", "icu"]).default("general"),
});

export const registerBeneficiarySchema = z.object({
  categoryRuleId: zId(),
  patientId: zId().optional().nullable(),
  employeeHealthId: z.string().trim().min(3).max(40).transform((s) => s.toUpperCase()),
  employeeNumber: z.string().trim().min(2).max(40),
  fullName: z.string().trim().min(2).max(120),
  employmentStatus: z.enum(["active_employee", "retired", "contract", "dependent"]),
  relationship: z.enum(["self", "spouse", "child", "parent"]).default("self"),
  sponsorEmployeeNo: z.string().trim().max(40).optional().default(""),
  dob: z.string().optional().nullable(),
  validUntil: z.string().optional().nullable(),
});

export const issueReferralAuthSchema = z.object({
  hospitalId: zId(),
  beneficiaryId: zId(),
  patientId: zId(),
  referredHospitalName: z.string().trim().min(2).max(160),
  reason: z.string().trim().min(3).max(400),
  approvedLimitRupees: z.number().positive(),
  validUntil: z.string(),
});

export const createHospitalInvoiceSchema = z.object({
  hospitalId: zId(),
  patientId: zId(),
  admissionId: zId().optional().nullable(),
  tariffPlanId: zId().optional().nullable(),
  beneficiaryId: zId().optional().nullable(),
  billingType: z.enum(["opd", "ipd", "er", "corporate", "insurance"]).default("opd"),
  lines: z
    .array(
      z.object({
        serviceItemId: zId().optional().nullable(),
        description: z.string().trim().min(2).max(200),
        category: z.string().trim().min(2).max(40).default("procedure"),
        qty: z.number().int().positive().max(1000).default(1),
        unitRateRupees: z.number().min(0),
      }),
    )
    .min(1),
});

export const recordHospitalPaymentSchema = z.object({
  hospitalId: zId(),
  invoiceId: zId(),
  kind: z.enum(["payment", "refund"]).default("payment"),
  mode: z.enum(["cash", "upi", "card", "bank_transfer", "corporate_credit", "insurance"]),
  amountRupees: z.number().positive(),
  referenceNo: z.string().trim().max(80).optional().default(""),
});

export const createTpaClaimSchema = z.object({
  hospitalId: zId(),
  providerId: zId().optional(),
  providerCode: z.string().trim().min(2).max(32).optional(),
  providerName: z.string().trim().min(2).max(120).optional(),
  tpaType: z.enum(["insurance", "tpa", "govt_scheme", "corporate"]).optional().default("insurance"),
  patientId: zId(),
  invoiceId: zId().optional().nullable(),
  admissionId: zId().optional().nullable(),
  policyNumber: z.string().trim().min(3).max(60),
  preauthAmountRupees: z.number().min(0).default(0),
  claimedAmountRupees: z.number().positive(),
});

export const updateClaimStatusSchema = z.object({
  hospitalId: zId(),
  claimId: zId(),
  status: z.enum(["preauth_approved", "submitted", "query", "settled", "rejected"]),
  approvedAmountRupees: z.number().min(0).optional(),
  settledAmountRupees: z.number().min(0).optional(),
  rejectionReason: z.string().trim().max(400).optional(),
});
