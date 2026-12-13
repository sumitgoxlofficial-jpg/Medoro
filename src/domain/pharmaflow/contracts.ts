import { z } from "zod";
import { pfSettingsSchema } from "./settings";

const id = () => z.string().uuid();
const HHMM = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM");
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const idemKey = () => z.string().trim().min(16).max(80).regex(/^[A-Za-z0-9_-]+$/, "Idempotency key: letters, digits, - and _ only.");

export const BOOKING_TYPES = ["now", "scheduled", "walk_in"] as const;
export const BOOKING_SOURCES = ["whatsapp", "sms", "web", "portal", "kiosk", "helpdesk", "system"] as const;
export const STAFF_ROLES = ["manager", "pharmacist", "billing", "helpdesk"] as const;
export const COUNTER_STATUSES = ["open", "paused", "closed"] as const;
export const PF_PAY_MODES = ["cash", "upi", "card", "credit", "online"] as const;

// ── Administration ──
export const createPharmacySchema = z.object({
  hospitalId: id(),
  branchId: id().optional(),
  code: z.string().trim().toUpperCase().min(2).max(12).regex(/^[A-Z0-9-]+$/, "Code: letters, digits and - only."),
  name: z.string().trim().min(2).max(80),
  location: z.string().trim().max(120).optional(),
  timezone: z.string().trim().min(3).max(60).default("Asia/Kolkata"),
});

export const updatePharmacySchema = z.object({
  pharmacyId: id(),
  name: z.string().trim().min(2).max(80).optional(),
  location: z.string().trim().max(120).nullable().optional(),
  timezone: z.string().trim().min(3).max(60).optional(),
  active: z.boolean().optional(),
  settings: pfSettingsSchema.partial().optional(),
});

export const upsertCategorySchema = z.object({
  pharmacyId: id(),
  categoryId: id().optional(),
  code: z.string().trim().toUpperCase().min(1).max(12).regex(/^[A-Z0-9_]+$/),
  name: z.string().trim().min(2).max(60),
  tokenPrefix: z.string().trim().toUpperCase().min(1).max(3).regex(/^[A-Z0-9]+$/),
  priorityRank: z.number().int().min(1).max(9).default(4),
  color: z.string().trim().max(20).optional(),
  isDefault: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const upsertCounterSchema = z.object({
  pharmacyId: id(),
  counterId: id().optional(),
  number: z.number().int().min(1).max(999),
  name: z.string().trim().min(1).max(60),
  categoryIds: z.array(id()).max(50).default([]),
  assignedUserId: id().nullable().optional(),
  status: z.enum(COUNTER_STATUSES).default("closed"),
  maxWorkload: z.number().int().min(1).max(100).default(5),
  avgServiceSec: z.number().int().min(30).max(3600).default(240),
  active: z.boolean().default(true),
});

export const setCounterStatusSchema = z.object({ pharmacyId: id(), counterId: id(), status: z.enum(COUNTER_STATUSES) });

export const assignStaffSchema = z.object({
  pharmacyId: id(),
  userId: id(),
  role: z.enum(STAFF_ROLES),
  counterId: id().nullable().optional(),
  active: z.boolean().default(true),
});

export const generateSlotsSchema = z.object({
  pharmacyId: id(),
  fromDate: DATE,
  days: z.number().int().min(1).max(60).default(7),
  capacity: z.number().int().min(1).max(500).optional(),
});

export const updateSlotSchema = z.object({ pharmacyId: id(), slotId: id(), capacity: z.number().int().min(0).max(500).optional(), status: z.enum(["open", "closed"]).optional() });

export const upsertTemplateSchema = z.object({
  pharmacyId: id(),
  eventType: z.string().trim().min(3).max(60).regex(/^[a-z_]+$/),
  channel: z.enum(["whatsapp", "sms", "email"]),
  language: z.string().trim().min(2).max(8).default("en"),
  body: z.string().trim().min(5).max(1200),
  metaTemplateName: z.string().trim().max(120).nullable().optional(),
  active: z.boolean().default(true),
});

export const createConnectionSchema = z.object({
  hospitalId: id(),
  kind: z.enum(["medoro_hms", "fhir_r4", "hl7_v2", "rest", "csv"]),
  name: z.string().trim().min(2).max(80),
  config: z.record(z.string(), z.unknown()).default({}),
});

// ── Prescription intake ──
export const prescriptionLineInput = z.object({
  medicineId: id().nullable().optional(),
  medicineName: z.string().trim().min(2).max(160),
  genericName: z.string().trim().max(160).optional(),
  strength: z.string().trim().max(60).optional(),
  dosageForm: z.string().trim().max(40).optional(),
  dosage: z.string().trim().min(1).max(80),
  frequency: z.string().trim().min(1).max(60),
  route: z.string().trim().max(30).default("oral"),
  durationDays: z.number().int().min(1).max(365).default(1),
  quantity: z.number().int().min(1).max(10_000).default(1),
  instructions: z.string().trim().max(400).optional(),
  refills: z.number().int().min(0).max(12).default(0),
});

/** External HMIS → PharmaFlow prescription (REST connector). `externalId` makes the call idempotent. */
export const externalPrescriptionSchema = z.object({
  externalId: z.string().trim().min(1).max(120),
  patient: z.object({
    uhid: z.string().trim().min(1).max(60),
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(20).optional(),
    gender: z.enum(["male", "female", "other", "unknown"]).optional(),
    dob: DATE.optional(),
  }),
  doctor: z.object({
    registrationNo: z.string().trim().min(1).max(60),
    fullName: z.string().trim().min(2).max(120).optional(),
    department: z.string().trim().max(80).optional(),
  }),
  prescribedAt: z.string().datetime().optional(),
  notes: z.string().trim().max(1000).optional(),
  lines: z.array(prescriptionLineInput).min(1).max(60),
  /** Signature / verification reference from the source system. */
  signature: z.string().trim().max(400).optional(),
  version: z.number().int().min(1).max(999).default(1),
  pharmacyCode: z.string().trim().max(12).optional(),
});

/** Authorised manual entry of a paper prescription at the pharmacy (Mode A). */
export const manualPrescriptionSchema = z.object({
  pharmacyId: id(),
  patientId: id(),
  doctorId: id().optional(),
  externalDoctorName: z.string().trim().max(120).optional(),
  externalDoctorReg: z.string().trim().max(60).optional(),
  prescribedOn: DATE.optional(),
  notes: z.string().trim().max(1000).optional(),
  lines: z.array(prescriptionLineInput).min(1).max(60),
  verificationNote: z.string().trim().min(5).max(400),
});

export const amendPrescriptionSchema = z.object({
  prescriptionId: id(),
  hospitalId: id(),
  reason: z.string().trim().min(5).max(400),
  notes: z.string().trim().max(1000).optional(),
  lines: z.array(prescriptionLineInput).min(1).max(60),
});

// ── Booking ──
export const slotQuerySchema = z.object({ pharmacyId: id(), date: DATE });

export const staffBookingSchema = z.object({
  orderId: id(),
  bookingType: z.enum(BOOKING_TYPES),
  slotId: id().optional(),
  categoryId: id().optional(),
  source: z.enum(BOOKING_SOURCES).default("helpdesk"),
  note: z.string().trim().max(300).optional(),
});

/** Patient booking through the secure link. */
export const patientBookingSchema = z.object({
  bookingType: z.enum(["now", "scheduled"]),
  slotId: id().optional(),
  phoneLast4: z.string().regex(/^\d{4}$/).optional(),
  language: z.string().trim().max(8).optional(),
});

export const rescheduleSchema = z.object({
  bookingId: id(),
  slotId: id().optional(),
  bookingType: z.enum(["now", "scheduled"]).default("scheduled"),
  phoneLast4: z.string().regex(/^\d{4}$/).optional(),
  reason: z.string().trim().max(300).optional(),
});

export const cancelBookingSchema = z.object({
  bookingId: id(),
  phoneLast4: z.string().regex(/^\d{4}$/).optional(),
  reason: z.string().trim().max(300).optional(),
});

export const walkInSchema = z.object({
  pharmacyId: id(),
  prescriptionId: id(),
  categoryId: id().optional(),
  note: z.string().trim().max(300).optional(),
});

// ── Queue ──
export const QUEUE_ACTIONS = ["call_next", "call_collection", "recall", "arrived", "skip", "requeue", "cancel", "reassign"] as const;
export const queueActionSchema = z.object({
  pharmacyId: id(),
  counterId: id().optional(),
  tokenId: id().optional(),
  action: z.enum(QUEUE_ACTIONS),
  targetCounterId: id().optional(),
  note: z.string().trim().max(300).optional(),
  expectedVersion: z.number().int().optional(),
});

// ── Verification / preparation ──
export const verifyOrderSchema = z.object({
  orderId: id(),
  decision: z.enum(["verified", "clarification"]),
  note: z.string().trim().max(600).optional(),
  overrideNote: z.string().trim().max(600).optional(),
  items: z
    .array(
      z.object({
        itemId: id(),
        verifiedQty: z.number().int().min(0).max(10_000),
        medicineId: id().nullable().optional(),
        unit: z.enum(["pack", "loose"]).optional(),
        withhold: z.boolean().default(false),
        substituteMedicineId: id().nullable().optional(),
        substitutionNote: z.string().trim().max(300).optional(),
      }),
    )
    .optional(),
});

export const startPreparationSchema = z.object({ orderId: id(), counterId: id().optional() });

export const completePreparationSchema = z.object({
  orderId: id(),
  items: z
    .array(z.object({ itemId: id(), preparedQty: z.number().int().min(0).max(10_000), shortageNote: z.string().trim().max(300).optional() }))
    .min(1),
  notes: z.string().trim().max(800).optional(),
  /** Needed when some medicines are short and the hospital requires an override for partial supply. */
  partialApprovalNote: z.string().trim().max(400).optional(),
});

// ── Billing / payments / dispensing ──
export const createInvoiceSchema = z.object({
  orderId: id(),
  discountPct: z.number().min(0).max(100).default(0),
  overrideNote: z.string().trim().max(400).optional(),
});

export const recordPaymentSchema = z.object({
  orderId: id(),
  mode: z.enum(PF_PAY_MODES),
  amountPaise: z.number().int().min(1).max(100_000_000).optional(),
  referenceNo: z.string().trim().max(80).optional(),
  idempotencyKey: idemKey(),
});

export const approveCreditSchema = z.object({ orderId: id(), note: z.string().trim().min(3).max(400) });

export const refundSchema = z.object({ orderId: id(), amountPaise: z.number().int().min(1), reason: z.string().trim().min(3).max(400), idempotencyKey: idemKey() });

export const dispenseOrderSchema = z.object({
  orderId: id(),
  counterId: id().optional(),
  idempotencyKey: idemKey(),
  identityCheck: z.enum(["token", "uhid", "phone", "id_proof", "qr"]),
  identityNote: z.string().trim().max(200).optional(),
  witnessName: z.string().trim().max(120).optional(),
  counselingNotes: z.string().trim().max(800).optional(),
  barcodeVerified: z.boolean().default(false),
});

export const patientPaymentConfirmSchema = z.object({ orderId: z.string().min(1), paymentId: z.string().min(1), signature: z.string().min(1) });

export type ExternalPrescriptionInput = z.infer<typeof externalPrescriptionSchema>;
export type PrescriptionLineInput = z.infer<typeof prescriptionLineInput>;
