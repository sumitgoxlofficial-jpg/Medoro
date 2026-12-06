import { z } from "zod";
import { zId } from "@/lib/id";

export const STORE_TYPES = ["main_store", "dept_store", "sub_store", "cssd", "diet_kitchen", "biomedical"] as const;
export const SERVICE_AREAS = [
  "diet_nutrition",
  "laundry",
  "housekeeping",
  "biomedical_waste",
  "cssd",
  "ambulance",
  "transport",
  "facility_maintenance",
  "enquiry",
] as const;

export const createRosterEntrySchema = z.object({
  hospitalId: zId(),
  departmentId: zId().optional().nullable(),
  staffCode: z.string().trim().min(2).max(40).transform((s) => s.toUpperCase()),
  staffName: z.string().trim().min(2).max(120),
  designation: z.string().trim().min(2).max(80),
  credentialNo: z.string().trim().max(60).optional().default(""),
  shiftName: z.enum(["morning", "evening", "night", "on_call"]),
  rosterDate: z.string(),
  attendanceStatus: z.enum(["scheduled", "present", "absent", "leave", "completed"]).default("scheduled"),
  trainingTopic: z.string().trim().max(120).optional().default(""),
});

export const createStoreItemStockSchema = z.object({
  hospitalId: zId(),
  storeCode: z.string().trim().min(2).max(24).transform((s) => s.toUpperCase()),
  storeName: z.string().trim().min(2).max(120),
  storeType: z.enum(STORE_TYPES).default("main_store"),
  skuCode: z.string().trim().min(2).max(40).transform((s) => s.toUpperCase()),
  itemName: z.string().trim().min(2).max(160),
  category: z.enum(["consumable", "surgical", "biomedical_asset", "linen", "dietary", "maintenance"]),
  reorderLevel: z.number().int().min(0).default(10),
  isAsset: z.boolean().default(false),
  batchOrAssetTag: z.string().trim().min(1).max(60),
  qtyOnHand: z.number().int().min(0),
  vendorName: z.string().trim().max(120).optional().default(""),
  expiryDate: z.string().optional().nullable(),
  nextMaintDue: z.string().optional().nullable(),
});

export const createServiceTicketSchema = z.object({
  hospitalId: zId(),
  patientId: zId().optional().nullable(),
  serviceArea: z.enum(SERVICE_AREAS),
  summary: z.string().trim().min(3).max(300),
  priority: z.enum(["low", "normal", "urgent", "emergency"]).default("normal"),
  assignedToName: z.string().trim().max(120).optional().default(""),
  details: z.record(z.string(), z.unknown()).optional().default({}),
});

export const recordBirthDeathSchema = z.object({
  hospitalId: zId(),
  recordType: z.enum(["birth", "death"]),
  patientId: zId().optional().nullable(),
  motherPatientId: zId().optional().nullable(),
  fullName: z.string().trim().min(2).max(120),
  gender: z.enum(["male", "female", "other"]),
  eventAt: z.string(),
  weightGrams: z.number().int().min(200).max(8000).optional().nullable(),
  causeOfDeath: z.string().trim().max(500).optional().default(""),
  certifiedByDoctorId: zId().optional().nullable(),
  mrdLocation: z.string().trim().max(80).optional().default(""),
});

export const fileGrievanceSchema = z.object({
  hospitalId: zId(),
  patientId: zId().optional().nullable(),
  departmentId: zId().optional().nullable(),
  category: z.enum(["billing", "clinical_care", "waiting_time", "staff_behavior", "facility", "pharmacy", "lab", "other"]),
  severity: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  description: z.string().trim().min(5).max(2000),
});

export const createCssdCycleSchema = z.object({
  hospitalId: zId(),
  autoclaveUnit: z.string().trim().min(2).max(60),
  packSummary: z.string().trim().min(3).max(400),
  temperatureC: z.coerce.number().min(100).max(160).default(134),
  pressurePsi: z.coerce.number().min(10).max(60).default(30),
  durationMinutes: z.coerce.number().int().min(3).max(240).default(18),
  bioIndicatorPassed: z.boolean().default(true),
});

export const completeCssdCycleSchema = z.object({
  hospitalId: zId(),
  cycleId: zId(),
  status: z.enum(["sterile_released", "failed"]),
  bioIndicatorPassed: z.boolean(),
});
