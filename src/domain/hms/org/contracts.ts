import { z } from "zod";
import { zId } from "@/lib/id";
import { HMS_ROLE_OPTIONS } from "@/domain/identity/contracts";
import { HMS_PERMS } from "../permissions";

export const ORG_TYPES = ["government", "psu", "industrial", "corporate", "private", "trust", "general"] as const;
export const DEPT_CATEGORIES = ["clinical", "diagnostic", "surgical", "emergency", "icu", "pharmacy", "admin", "support"] as const;
export const ACCESS_SCOPES = ["organization", "hospital", "department"] as const;

export const bootstrapOrgSchema = z.object({
  orgCode: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, "Organization code must be alphanumeric, hyphen, or underscore.")
    .transform((s) => s.toUpperCase()),
  orgName: z.string().trim().min(2).max(160),
  legalName: z.string().trim().max(200).optional(),
  orgType: z.enum(ORG_TYPES).default("general"),
  registrationNo: z.string().trim().max(80).optional(),
  firstHospital: z.object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(16)
      .regex(/^[A-Za-z0-9_-]+$/, "Hospital code must be alphanumeric.")
      .transform((s) => s.toUpperCase()),
    name: z.string().trim().min(2).max(160),
    city: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).optional(),
    bedCapacity: z.coerce.number().int().min(0).max(50000).default(100),
    branchId: zId().optional().nullable(),
  }),
});

export const createHospitalSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(16)
    .regex(/^[A-Za-z0-9_-]+$/)
    .transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(160),
  branchId: zId().optional().nullable(),
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  pincode: z.string().trim().max(12).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  bedCapacity: z.coerce.number().int().min(0).max(50000).default(0),
  ninId: z.string().trim().max(40).optional(),
  rohiniId: z.string().trim().max(40).optional(),
});

export const updateHospitalSchema = createHospitalSchema.partial().extend({
  version: z.coerce.number().int().min(0),
  active: z.boolean().optional(),
});

export const createBuildingSchema = z.object({
  hospitalId: zId(),
  code: z
    .string()
    .trim()
    .min(1)
    .max(16)
    .regex(/^[A-Za-z0-9_-]+$/)
    .transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(120),
  floors: z.coerce.number().int().min(1).max(100).default(1),
});

export const createDepartmentSchema = z.object({
  hospitalId: zId(),
  buildingId: zId().optional().nullable(),
  code: z
    .string()
    .trim()
    .min(2)
    .max(16)
    .regex(/^[A-Za-z0-9_-]+$/)
    .transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(120),
  category: z.enum(DEPT_CATEGORIES),
  floor: z.string().trim().max(24).optional(),
  headUserId: zId().optional().nullable(),
});

export const grantHospitalAccessSchema = z.object({
  userId: zId(),
  hospitalId: zId(),
  scopeType: z.enum(ACCESS_SCOPES).default("hospital"),
  departmentIds: z.array(zId()).default([]),
  canBreakGlass: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const breakGlassRequestSchema = z.object({
  hospitalId: zId(),
  patientId: zId(),
  reason: z.string().trim().min(10, "Provide a clear clinical justification (at least 10 characters).").max(500),
  emergencyContext: z.string().trim().min(3).max(120),
  durationMinutes: z.coerce.number().int().min(15).max(240).default(60),
});

export const breakGlassReviewSchema = z.object({
  breakGlassId: zId(),
  reviewNote: z.string().trim().min(3).max(500),
  revokeImmediately: z.boolean().default(false),
});

export const inviteHmsStaffSchema = z.object({
  name: z.string().trim().min(2, "Enter the staff member's full name.").max(120),
  contact: z.string().trim().min(3, "Enter a valid email or 10-digit mobile number."),
  roleName: z.enum(HMS_ROLE_OPTIONS),
  hospitalId: zId().optional().nullable(),
  doctorProfileId: zId().optional().nullable(),
  departmentIds: z.array(zId()).default([]),
});

export const updateHmsStaffSchema = z.object({
  userId: zId(),
  roleName: z.string().trim().min(2).max(40).optional(),
  active: z.boolean().optional(),
  revokeSessions: z.boolean().optional(),
});

export const setHmsUserPermSchema = z.object({
  userId: zId(),
  perm: z.enum(HMS_PERMS),
  mode: z.enum(["default", "grant", "revoke"]),
});

export const upsertCustomHmsRoleSchema = z.object({
  roleName: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z][A-Za-z0-9 _-]{1,39}$/, "Role name must start with a letter."),
  permissions: z.array(z.enum(HMS_PERMS)).min(1, "Select at least one HMS permission."),
});
