import { z } from "zod";
import { zId } from "@/lib/id";

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const BLOOD_COMPONENTS = ["whole_blood", "prbc", "ffp", "platelets", "cryo"] as const;

export const createRadiologyDirectOrderSchema = z.object({
  hospitalId: zId(),
  patientId: zId(),
  doctorId: zId().optional().nullable(),
  modality: z.enum(["xray", "ct", "mri", "usg", "echo", "other"]),
  studyName: z.string().trim().min(2).max(160),
  bodyPart: z.string().trim().max(100).optional().default(""),
  priority: z.enum(["routine", "urgent", "stat"]).default("routine"),
  clinicalIndication: z.string().trim().max(500).optional().default(""),
  scannerRoom: z.string().trim().max(60).optional().default(""),
});

export const reportRadiologyStudySchema = z.object({
  hospitalId: zId(),
  studyId: zId(),
  radiologistId: zId().optional().nullable(),
  findings: z.string().trim().min(5).max(4000),
  impression: z.string().trim().min(3).max(2000),
  dicomSeriesCount: z.number().int().min(1).max(500).default(1),
  pacsViewerUrl: z.string().trim().max(400).optional().default(""),
  verify: z.boolean().default(true),
});

export const createOtRoomSchema = z.object({
  hospitalId: zId(),
  code: z.string().trim().min(2).max(20).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(120),
  specialty: z.string().trim().max(100).optional().default(""),
  equipmentSummary: z.string().trim().max(300).optional().default(""),
});

export const scheduleOtSchema = z.object({
  hospitalId: zId(),
  otRoomId: zId(),
  patientId: zId(),
  admissionId: zId().optional().nullable(),
  surgeonId: zId(),
  anaesthesiologistId: zId().optional().nullable(),
  procedureName: z.string().trim().min(3).max(240),
  priority: z.enum(["elective", "urgent", "emergency"]).default("elective"),
  scheduledStart: z.string(),
  scheduledEnd: z.string(),
  preOpNotes: z.string().trim().max(1000).optional().default(""),
});

export const updateOtProgressSchema = z.object({
  hospitalId: zId(),
  scheduleId: zId(),
  status: z.enum(["scheduled", "preop_cleared", "in_ot", "recovery", "completed", "cancelled"]),
  whoChecklistCompleted: z.boolean().optional(),
  anaesthesiaType: z.enum(["general", "spinal", "epidural", "regional", "local"]).optional().nullable(),
  anaesthesiaNotes: z.string().trim().max(1500).optional(),
  operativeNotes: z.string().trim().max(3000).optional(),
  postOpNotes: z.string().trim().max(1500).optional(),
  implantsUsed: z.string().trim().max(1000).optional(),
  recoveryScore: z.number().int().min(0).max(10).optional().nullable(),
});

export const registerDonorSchema = z.object({
  hospitalId: zId(),
  fullName: z.string().trim().min(2).max(120),
  bloodGroup: z.enum(BLOOD_GROUPS),
  gender: z.enum(["male", "female", "other"]),
  phone: z.string().trim().min(7).max(20),
});

export const collectBloodUnitSchema = z.object({
  hospitalId: zId(),
  donorId: zId().optional().nullable(),
  bloodGroup: z.enum(BLOOD_GROUPS),
  component: z.enum(BLOOD_COMPONENTS).default("prbc"),
  volumeMl: z.number().int().min(50).max(600).default(350),
  expiryDays: z.number().int().min(1).max(365).default(35),
});

export const screenBloodUnitSchema = z.object({
  hospitalId: zId(),
  unitId: zId(),
  hivStatus: z.enum(["negative", "reactive"]).default("negative"),
  hbvStatus: z.enum(["negative", "reactive"]).default("negative"),
  hcvStatus: z.enum(["negative", "reactive"]).default("negative"),
  syphilisStatus: z.enum(["negative", "reactive"]).default("negative"),
  malariaStatus: z.enum(["negative", "reactive"]).default("negative"),
});

export const issueBloodUnitSchema = z.object({
  hospitalId: zId(),
  unitId: zId(),
  patientId: zId(),
  admissionId: zId().optional().nullable(),
  transfusionReaction: z.string().trim().max(400).optional(),
});

export const REACTION_SEVERITIES = ["none", "mild_febrile", "allergic", "acute_hemolytic", "trali", "taco"] as const;

export const recordTransfusionReactionSchema = z.object({
  hospitalId: zId(),
  issueId: zId(),
  vitalsBefore: z.string().trim().max(240).optional().default(""),
  vitalsAfter: z.string().trim().max(240).optional().default(""),
  reactionSeverity: z.enum(REACTION_SEVERITIES).default("none"),
  symptoms: z.string().trim().max(500).optional().default(""),
  actionTaken: z.string().trim().min(3, "Record clinical action taken.").max(500),
});
