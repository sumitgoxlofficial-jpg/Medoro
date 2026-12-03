import { z } from "zod";
import { zId } from "@/lib/id";

export const DOCTOR_STATUSES = ["active", "on_leave", "suspended", "inactive"] as const;

export const createClinicalDoctorSchema = z.object({
  primaryHospitalId: zId(),
  departmentId: zId(),
  userId: zId().optional().nullable(),
  legacyDoctorId: zId().optional().nullable(),
  employeeCode: z.string().trim().max(40).optional().default(""),
  fullName: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .transform((s) => s.replace(/^dr\.?\s+/i, "").trim()),
  qualification: z.string().trim().min(2).max(120),
  specialization: z.string().trim().min(2).max(120),
  subSpecialization: z.string().trim().max(120).optional().default(""),
  registrationCouncil: z.string().trim().max(120).optional().default(""),
  registrationNo: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9/.\- ]+$/, "Registration number may only contain letters, digits, /, ., -, and spaces.")
    .transform((s) => s.toUpperCase().replace(/\s+/g, " ")),
  registrationValidUntil: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  hprId: z.string().trim().max(40).optional().default(""),
  consultationFeeRupees: z.coerce.number().min(0).max(100000).default(0),
  followUpFeeRupees: z.coerce.number().min(0).max(100000).default(0),
  opdSlotMinutes: z.coerce.number().int().min(5).max(120).default(15),
});

export const updateClinicalDoctorSchema = createClinicalDoctorSchema.partial().extend({
  version: z.coerce.number().int().min(0),
  status: z.enum(DOCTOR_STATUSES).optional(),
});

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export const upsertDoctorScheduleSchema = z
  .object({
    doctorId: zId(),
    hospitalId: zId(),
    departmentId: zId(),
    dayOfWeek: z.coerce.number().int().min(0).max(6),
    startTime: z.string().trim().regex(HHMM, "Start time must be HH:MM (24h)."),
    endTime: z.string().trim().regex(HHMM, "End time must be HH:MM (24h)."),
    roomNo: z.string().trim().max(24).optional().default(""),
    maxTokens: z.coerce.number().int().min(1).max(500).default(40),
    slotMinutes: z.coerce.number().int().min(5).max(120).default(15),
    active: z.boolean().default(true),
  })
  .refine((x) => x.endTime > x.startTime, "End time must be after start time.");
