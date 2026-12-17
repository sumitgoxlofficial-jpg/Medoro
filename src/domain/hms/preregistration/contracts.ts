import { optionalAbhaNumber } from "@/lib/abha";
import { z } from "zod";
import { zId } from "@/lib/id";
import { OPD_PRIORITIES } from "../opd/contracts";
import { normalizePhone } from "../patient/contracts";

export const requiredPhone = z
  .string()
  .trim()
  .transform((v) => normalizePhone(v))
  .refine((p) => /^\d{10,12}$/.test(p), "Enter a valid 10-digit mobile number.");

export const publicPreRegSchema = z.object({
  hospitalId: zId(),
  departmentId: zId(),
  doctorId: zId().optional().nullable(),
  patientName: z.string().trim().min(2, "Enter full patient name.").max(120),
  gender: z.enum(["male", "female", "other", "unknown"]).default("unknown"),
  dob: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
    .optional()
    .or(z.literal("")),
  phone: requiredPhone,
  email: z.string().trim().email("Enter a valid email.").optional().or(z.literal("")),
  abhaNumber: optionalAbhaNumber,
  preferredDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format."),
  slotStartTime: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, "Select a valid time slot.")
    .optional()
    .or(z.literal("")),
  chiefComplaint: z.string().trim().max(300).optional().default(""),
});

export const lookupPreRegSchema = z.object({
  preRegNo: z.string().trim().min(6, "Enter valid Pre-Registration number.").max(40),
  phone: requiredPhone,
});

export const convertPreRegSchema = z.object({
  preRegId: zId(),
  hospitalId: zId(),
  doctorId: zId(),
  existingPatientId: zId().optional().nullable(),
  priority: z.enum(OPD_PRIORITIES).default("normal"),
  autoCheckIn: z.boolean().default(true),
});
