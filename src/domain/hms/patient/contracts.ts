import { optionalAbhaNumber, optionalAbhaAddress } from "@/lib/abha";
import { z } from "zod";
import { zId } from "@/lib/id";

export const GENDERS = ["male", "female", "other", "unknown"] as const;
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "unknown"] as const;
export const PATIENT_CATEGORIES = [
  "general",
  "employee",
  "dependent",
  "retired_employee",
  "contract_worker",
  "emergency",
  "corporate",
  "insurance",
] as const;
export const HISTORY_TYPES = [
  "chronic_condition",
  "past_surgery",
  "family_history",
  "immunization",
  "lifestyle",
  "medication_history",
] as const;
export const ALLERGY_TYPES = ["drug", "food", "environment", "latex", "contrast", "other"] as const;
export const ALLERGY_SEVERITIES = ["mild", "moderate", "severe", "life_threatening"] as const;
export const CONSENT_TYPES = [
  "general_treatment",
  "data_sharing",
  "surgery_procedure",
  "teleconsultation",
  "abdm_health_record",
  "emergency_research",
  "family_access",
] as const;
export const FAMILY_ACCESS_LEVELS = ["view_reports", "book_appointments", "full_proxy"] as const;

export const normalizePhone = (v: string | undefined | null) => {
  if (!v) return "";
  return v.replace(/\D/g, "").replace(/^(91|0)(?=[6-9]\d{9}$)/, "");
};

const optionalPhone = z
  .string()
  .optional()
  .default("")
  .transform((v) => normalizePhone(v))
  .refine((p) => p === "" || /^\d{10,12}$/.test(p), "Enter a valid 10–12 digit phone number.");

export const registerPatientSchema = z.object({
  hospitalId: zId(),
  firstName: z.string().trim().min(1, "Enter first name.").max(80),
  middleName: z.string().trim().max(80).optional().default(""),
  lastName: z.string().trim().max(80).optional().default(""),
  dob: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
    .optional()
    .or(z.literal("")),
  ageYears: z.coerce.number().int().min(0).max(130).optional().nullable(),
  gender: z.enum(GENDERS).default("unknown"),
  bloodGroup: z.enum(BLOOD_GROUPS).default("unknown"),
  phone: optionalPhone,
  altPhone: optionalPhone,
  email: z.string().trim().email("Enter a valid email.").optional().or(z.literal("")),
  addressLine1: z.string().trim().max(200).optional().default(""),
  addressLine2: z.string().trim().max(200).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  state: z.string().trim().max(80).optional().default(""),
  pincode: z.string().trim().max(12).optional().default(""),
  abhaNumber: optionalAbhaNumber,
  abhaAddress: optionalAbhaAddress,
  aadhaarLast4: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, "Aadhaar last 4 must be exactly 4 digits.")
    .optional()
    .default(""),
  idProofType: z.string().trim().max(40).optional().default(""),
  idProofNoMasked: z.string().trim().max(40).optional().default(""),
  maritalStatus: z.string().trim().max(24).optional().default(""),
  occupation: z.string().trim().max(80).optional().default(""),
  patientCategory: z.enum(PATIENT_CATEGORIES).default("general"),
  employeeHealthId: z.string().trim().max(40).optional().default(""),
  employeeNumber: z.string().trim().max(40).optional().default(""),
  sponsorName: z.string().trim().max(120).optional().default(""),
  relationshipToEmployee: z.string().trim().max(40).optional().default(""),
  emergencyContactName: z.string().trim().max(120).optional().default(""),
  emergencyContactPhone: optionalPhone,
  emergencyContactRelation: z.string().trim().max(40).optional().default(""),
  isUnknownEmergency: z.boolean().default(false),
  allowPotentialDuplicate: z.boolean().default(false),
});

export const updatePatientSchema = registerPatientSchema
  .omit({ hospitalId: true, allowPotentialDuplicate: true })
  .partial()
  .extend({
    version: z.coerce.number().int().min(0),
    status: z.enum(["active", "deceased", "inactive"]).optional(),
  });

export const addAllergySchema = z.object({
  patientId: zId(),
  hospitalId: zId(),
  allergenType: z.enum(ALLERGY_TYPES),
  allergenName: z.string().trim().min(2).max(120),
  reaction: z.string().trim().max(200).optional().default(""),
  severity: z.enum(ALLERGY_SEVERITIES).default("moderate"),
  verificationStatus: z.enum(["suspected", "confirmed", "refuted"]).default("confirmed"),
  notes: z.string().trim().max(500).optional().default(""),
});

export const addMedicalHistorySchema = z.object({
  patientId: zId(),
  hospitalId: zId(),
  entryType: z.enum(HISTORY_TYPES),
  title: z.string().trim().min(2).max(160),
  icdCode: z.string().trim().max(24).optional().default(""),
  onsetDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  status: z.enum(["active", "resolved", "chronic", "inactive"]).default("active"),
  notes: z.string().trim().max(2000).optional().default(""),
});

export const amendMedicalHistorySchema = z.object({
  historyId: zId(),
  hospitalId: zId(),
  title: z.string().trim().min(2).max(160),
  icdCode: z.string().trim().max(24).optional().default(""),
  status: z.enum(["active", "resolved", "chronic", "inactive"]).default("active"),
  notes: z.string().trim().max(2000).optional().default(""),
  amendmentReason: z.string().trim().min(5, "Provide an amendment reason.").max(300),
});

export const grantConsentSchema = z.object({
  patientId: zId(),
  hospitalId: zId(),
  consentType: z.enum(CONSENT_TYPES),
  grantedByName: z.string().trim().min(2).max(120),
  relationship: z.enum(["self", "guardian", "next_of_kin"]).default("self"),
  purpose: z.string().trim().min(3).max(240),
  scope: z.array(z.string().trim().min(1).max(64)).default([]),
  expiresAt: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
});

export const revokeConsentSchema = z.object({
  consentId: zId(),
  hospitalId: zId(),
  revokedReason: z.string().trim().min(3).max(240),
});

export const grantFamilyAccessSchema = z.object({
  patientId: zId(),
  hospitalId: zId(),
  guardianName: z.string().trim().min(2).max(120),
  guardianPhone: z
    .string()
    .transform((v) => normalizePhone(v))
    .refine((p) => /^\d{10,12}$/.test(p), "Enter a valid 10–12 digit guardian phone."),
  relationship: z.string().trim().min(2).max(40),
  accessLevel: z.enum(FAMILY_ACCESS_LEVELS).default("view_reports"),
  guardianPatientId: zId().optional().nullable(),
  consentId: zId().optional().nullable(),
});

export const requestMergeSchema = z.object({
  sourcePatientId: zId(),
  targetPatientId: zId(),
  hospitalId: zId(),
  requestNote: z.string().trim().min(3).max(400),
});

export const reviewMergeSchema = z.object({
  mergeRequestId: zId(),
  hospitalId: zId(),
  decision: z.enum(["approve", "reject"]),
  reviewNote: z.string().trim().min(3).max(400),
});
