import { z } from "zod";
import { zId } from "@/lib/id";

export const WARD_TYPES = ["general", "semi_private", "private", "icu", "nicu", "picu", "ccu", "emergency", "isolation"] as const;
export const BED_TYPES = ["standard", "icu_ventilator", "pediatric", "isolation", "observation"] as const;
export const BED_STATUSES = ["available", "occupied", "reserved", "cleaning", "maintenance", "isolated"] as const;
export const TRIAGE_LEVELS = ["red_resuscitation", "orange_emergent", "yellow_urgent", "green_less_urgent", "blue_non_urgent"] as const;
export const NURSING_RECORD_TYPES = ["vitals", "medication_admin", "intake_output", "care_plan", "shift_handover", "assessment", "device_obs"] as const;

export const createWardSchema = z.object({
  hospitalId: zId(),
  buildingId: zId().optional().nullable(),
  departmentId: zId().optional().nullable(),
  code: z.string().trim().min(2).max(24).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(120),
  wardType: z.enum(WARD_TYPES),
  floor: z.string().trim().max(30).optional().default(""),
  dailyRateRupees: z.number().min(0).default(0),
  bedCount: z.number().int().min(1).max(100).optional(),
  bedPrefix: z.string().trim().min(1).max(12).optional(),
  bedType: z.enum(BED_TYPES).optional().default("standard"),
});

export const registerEmergencySchema = z.object({
  hospitalId: zId(),
  patientId: zId(),
  doctorId: zId().optional().nullable(),
  triageLevel: z.enum(TRIAGE_LEVELS),
  arrivalMode: z.enum(["walk_in", "ambulance", "police", "referred"]).default("walk_in"),
  chiefComplaint: z.string().trim().min(3).max(500),
  vitalsSummary: z.string().trim().max(300).optional().default(""),
  mlcFlag: z.boolean().default(false),
  mlcCaseNo: z.string().trim().max(60).optional().default(""),
  mlcPoliceStation: z.string().trim().max(120).optional().default(""),
  ambulanceReg: z.string().trim().max(40).optional().default(""),
});

export const admitPatientSchema = z.object({
  hospitalId: zId(),
  departmentId: zId(),
  patientId: zId(),
  attendingDoctorId: zId(),
  emergencyVisitId: zId().optional().nullable(),
  bedId: zId(),
  admissionType: z.enum(["elective", "emergency", "transfer", "daycare"]).default("elective"),
  admissionCategory: z.enum(["general", "corporate", "insurance", "employee_beneficiary"]).default("general"),
  provisionalDiagnosis: z.string().trim().max(500).optional().default(""),
});

export const transferBedSchema = z.object({
  hospitalId: zId(),
  admissionId: zId(),
  toBedId: zId(),
  reason: z.string().trim().min(3).max(300),
});

export const doctorRoundSchema = z.object({
  hospitalId: zId(),
  admissionId: zId(),
  doctorId: zId(),
  clinicalSummary: z.string().trim().min(3).max(2000),
  ordersSummary: z.string().trim().max(1000).optional().default(""),
  plan: z.string().trim().max(1000).optional().default(""),
});

export const nursingRecordSchema = z.object({
  hospitalId: zId(),
  admissionId: zId(),
  recordType: z.enum(NURSING_RECORD_TYPES),
  vitalsBpSystolic: z.number().int().min(30).max(300).optional().nullable(),
  vitalsBpDiastolic: z.number().int().min(20).max(200).optional().nullable(),
  vitalsPulse: z.number().int().min(20).max(260).optional().nullable(),
  vitalsTempC: z.number().min(30).max(45).optional().nullable(),
  vitalsSpo2: z.number().int().min(40).max(100).optional().nullable(),
  vitalsRespRate: z.number().int().min(4).max(80).optional().nullable(),
  intakeMl: z.number().int().min(0).max(10_000).optional().nullable(),
  outputMl: z.number().int().min(0).max(10_000).optional().nullable(),
  medicationName: z.string().trim().max(150).optional().default(""),
  doseGiven: z.string().trim().max(100).optional().default(""),
  shift: z.enum(["morning", "evening", "night"]).optional().nullable(),
  notes: z.string().trim().max(1000).optional().default(""),
});

export const dischargePatientSchema = z.object({
  hospitalId: zId(),
  admissionId: zId(),
  dischargeSummary: z.string().trim().min(5).max(4000),
  dischargeCondition: z.enum(["stable", "improved", "unchanged", "referred", "expired", "lama"]).default("improved"),
  planDischargeOnly: z.boolean().default(false),
});

export const DIET_TYPES = ["normal", "diabetic", "renal", "cardiac_low_salt", "soft_liquid", "ryles_tube", "npo"] as const;

export const createDietaryOrderSchema = z.object({
  hospitalId: zId(),
  admissionId: zId(),
  dietType: z.enum(DIET_TYPES),
  caloriesKcal: z.coerce.number().int().min(0).max(6000).optional().nullable(),
  allergiesNote: z.string().trim().max(300).optional().default(""),
  mealSchedule: z.string().trim().max(120).optional().default("morning_noon_evening_night"),
  instructions: z.string().trim().max(500).optional().default(""),
});

export const createShiftHandoverSchema = z.object({
  hospitalId: zId(),
  admissionId: zId(),
  shiftName: z.enum(["morning", "evening", "night"]),
  situation: z.string().trim().min(3).max(1500),
  background: z.string().trim().min(3).max(1500),
  assessment: z.string().trim().min(3).max(1500),
  recommendation: z.string().trim().min(3).max(1500),
});

export const closeEmergencySchema = z.object({
  hospitalId: zId(),
  emergencyVisitId: zId(),
  status: z.enum(["discharged", "admitted", "referred", "lama", "deceased"]),
  dispositionNotes: z.string().trim().min(3).max(1000),
});
