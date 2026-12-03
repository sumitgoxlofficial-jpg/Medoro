import { z } from "zod";
import { zId } from "@/lib/id";

export const BOOKING_SOURCES = ["online", "walk_in", "follow_up", "referral", "mobile"] as const;
export const VISIT_TYPES = ["new", "follow_up", "emergency_followup"] as const;
export const OPD_PRIORITIES = ["normal", "priority", "urgent", "senior_citizen", "emergency"] as const;
export const APPOINTMENT_STATUSES = [
  "booked",
  "checked_in",
  "in_consultation",
  "completed",
  "cancelled",
  "no_show",
  "rescheduled",
] as const;

export const PRIORITY_RANK: Record<(typeof OPD_PRIORITIES)[number], number> = {
  emergency: 1,
  urgent: 2,
  senior_citizen: 3,
  priority: 3,
  normal: 4,
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const bookAppointmentSchema = z.object({
  hospitalId: zId(),
  departmentId: zId(),
  doctorId: zId(),
  patientId: zId(),
  appointmentDate: z.string().trim().regex(DATE_RE, "Appointment date must be YYYY-MM-DD."),
  slotStartTime: z.string().trim().regex(HHMM_RE).optional().or(z.literal("")),
  slotEndTime: z.string().trim().regex(HHMM_RE).optional().or(z.literal("")),
  bookingSource: z.enum(BOOKING_SOURCES).default("walk_in"),
  visitType: z.enum(VISIT_TYPES).default("new"),
  priority: z.enum(OPD_PRIORITIES).default("normal"),
  chiefComplaint: z.string().trim().max(400).optional().default(""),
  previousEncounterId: zId().optional().nullable(),
  autoCheckIn: z.boolean().optional(),
});

export const rescheduleAppointmentSchema = z.object({
  appointmentId: zId(),
  hospitalId: zId(),
  appointmentDate: z.string().trim().regex(DATE_RE),
  slotStartTime: z.string().trim().regex(HHMM_RE).optional().or(z.literal("")),
  slotEndTime: z.string().trim().regex(HHMM_RE).optional().or(z.literal("")),
  doctorId: zId().optional(),
  version: z.coerce.number().int().min(0),
});

export const cancelAppointmentSchema = z.object({
  appointmentId: zId(),
  hospitalId: zId(),
  reason: z.string().trim().min(3, "Enter a cancellation reason.").max(300),
});

export const updateTokenStatusSchema = z.object({
  tokenId: zId(),
  hospitalId: zId(),
  status: z.enum(["called", "in_consultation", "skipped", "completed", "cancelled"]),
  roomNo: z.string().trim().max(24).optional(),
});
