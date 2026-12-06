import { z } from "zod";
import { zId } from "@/lib/id";

export const openEncounterSchema = z.object({
  hospitalId: zId(),
  departmentId: zId(),
  doctorId: zId(),
  patientId: zId(),
  appointmentId: zId().optional().nullable(),
  encounterType: z.enum(["opd", "emergency", "teleconsult"]).default("opd"),
});

export const saveClinicalNoteSchema = z.object({
  encounterId: zId(),
  hospitalId: zId(),
  subjective: z.string().trim().max(4000).optional().default(""),
  objective: z.string().trim().max(4000).optional().default(""),
  assessment: z.string().trim().max(4000).optional().default(""),
  plan: z.string().trim().max(4000).optional().default(""),
  vitalsBpSystolic: z.coerce.number().int().min(30).max(300).optional().nullable(),
  vitalsBpDiastolic: z.coerce.number().int().min(20).max(200).optional().nullable(),
  vitalsPulse: z.coerce.number().int().min(20).max(260).optional().nullable(),
  vitalsTempC: z.coerce.number().min(30).max(45).optional().nullable(),
  vitalsSpo2: z.coerce.number().int().min(40).max(100).optional().nullable(),
  vitalsWeightKg: z.coerce.number().min(0.3).max(400).optional().nullable(),
  vitalsHeightCm: z.coerce.number().min(25).max(260).optional().nullable(),
  amendmentReason: z.string().trim().max(300).optional().default(""),
});

export const addDiagnosisSchema = z.object({
  encounterId: zId(),
  hospitalId: zId(),
  codingSystem: z.enum(["ICD-10", "SNOMED-CT"]).default("ICD-10"),
  icdCode: z.string().trim().max(24).optional().default(""),
  description: z.string().trim().min(2).max(240),
  diagnosisType: z.enum(["provisional", "final", "differential"]).default("provisional"),
  isPrimary: z.boolean().default(false),
  notes: z.string().trim().max(500).optional().default(""),
});

export const prescriptionLineSchema = z.object({
  medicineId: zId().optional().nullable(),
  medicineName: z.string().trim().min(2).max(160),
  genericName: z.string().trim().max(160).optional().default(""),
  dosage: z.string().trim().min(1).max(80),
  frequency: z.string().trim().min(1).max(80),
  durationDays: z.coerce.number().int().min(1).max(365).default(5),
  quantity: z.coerce.number().int().min(1).max(2000).default(10),
  route: z.string().trim().max(40).default("oral"),
  instructions: z.string().trim().max(300).optional().default(""),
});

export const createPrescriptionSchema = z.object({
  encounterId: zId(),
  hospitalId: zId(),
  notes: z.string().trim().max(1000).optional().default(""),
  signNow: z.boolean().default(false),
  lines: z.array(prescriptionLineSchema).min(1, "Add at least one medicine line."),
});

export const createLabOrderSchema = z.object({
  encounterId: zId(),
  hospitalId: zId(),
  testCode: z.string().trim().min(1).max(40),
  testName: z.string().trim().min(2).max(160),
  priority: z.enum(["routine", "urgent", "stat"]).default("routine"),
  clinicalIndication: z.string().trim().max(400).optional().default(""),
});

export const createRadiologyOrderSchema = z.object({
  encounterId: zId(),
  hospitalId: zId(),
  modality: z.enum(["xray", "ct", "mri", "usg", "echo", "other"]),
  studyName: z.string().trim().min(2).max(160),
  bodyPart: z.string().trim().max(80).optional().default(""),
  priority: z.enum(["routine", "urgent", "stat"]).default("routine"),
  clinicalIndication: z.string().trim().max(400).optional().default(""),
});

export const createReferralSchema = z.object({
  encounterId: zId(),
  hospitalId: zId(),
  referralType: z.enum(["internal", "external"]).default("internal"),
  toHospitalId: zId().optional().nullable(),
  toDepartmentId: zId().optional().nullable(),
  toDoctorId: zId().optional().nullable(),
  externalFacility: z.string().trim().max(160).optional().default(""),
  priority: z.enum(["routine", "urgent", "emergency"]).default("routine"),
  reason: z.string().trim().min(3).max(500),
  clinicalSummary: z.string().trim().max(2000).optional().default(""),
});

export const signEncounterSchema = z.object({
  encounterId: zId(),
  hospitalId: zId(),
  followUpDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  followUpNotes: z.string().trim().max(500).optional().default(""),
});
