import { z } from "zod";
import { zId } from "@/lib/id";

export const LAB_CATEGORIES = [
  "hematology",
  "biochemistry",
  "microbiology",
  "pathology",
  "serology",
  "urinalysis",
  "molecular",
  "histopathology",
] as const;

export const SAMPLE_TYPES = [
  "whole_blood",
  "serum",
  "plasma",
  "urine",
  "stool",
  "sputum",
  "swab",
  "csf",
  "tissue",
  "other",
] as const;

export const CONTAINER_TYPES = ["EDTA", "SST", "Fluoride", "Plain", "Sterile", "Urine_Cup"] as const;

export const referenceRangeSchema = z.object({
  gender: z.enum(["all", "male", "female", "other"]).default("all"),
  ageMinDays: z.coerce.number().int().min(0).default(0),
  ageMaxDays: z.coerce.number().int().min(1).default(36500),
  normalLow: z.coerce.number().optional().nullable(),
  normalHigh: z.coerce.number().optional().nullable(),
  normalText: z.string().trim().max(120).optional().default(""),
  criticalLow: z.coerce.number().optional().nullable(),
  criticalHigh: z.coerce.number().optional().nullable(),
});

export const labParameterSchema = z.object({
  parameterCode: z.string().trim().min(1).max(32).transform((s) => s.toUpperCase()),
  parameterName: z.string().trim().min(1).max(120),
  unit: z.string().trim().max(32).optional().default(""),
  dataType: z.enum(["numeric", "text", "coded"]).default("numeric"),
  decimalPlaces: z.coerce.number().int().min(0).max(4).default(2),
  displayOrder: z.coerce.number().int().min(1).default(1),
  ranges: z.array(referenceRangeSchema).default([]),
});

export const createLabTestSchema = z.object({
  testCode: z.string().trim().min(2).max(32).transform((s) => s.toUpperCase()),
  testName: z.string().trim().min(2).max(160),
  category: z.enum(LAB_CATEGORIES),
  sampleType: z.enum(SAMPLE_TYPES),
  containerType: z.enum(CONTAINER_TYPES).default("Plain"),
  tatMinutes: z.coerce.number().int().min(5).max(43200).default(120),
  priceRupees: z.coerce.number().min(0).max(500000).default(0),
  requiresPathologistVerify: z.boolean().default(true),
  parameters: z.array(labParameterSchema).min(1, "Define at least one test parameter."),
});

export const registerLabOrderSchema = z.object({
  hospitalId: zId(),
  patientId: zId(),
  testCatalogId: zId().optional().nullable(),
  testCode: z.string().trim().min(1).max(40),
  testName: z.string().trim().min(2).max(160).optional(),
  priority: z.enum(["routine", "urgent", "stat"]).default("routine"),
  clinicalIndication: z.string().trim().max(400).optional().default(""),
});

export const collectSampleSchema = z.object({
  hospitalId: zId(),
  patientId: zId(),
  orderIds: z.array(zId()).min(1, "Select at least one lab order."),
  sampleType: z.enum(SAMPLE_TYPES),
  containerType: z.enum(CONTAINER_TYPES).default("EDTA"),
  labSection: z.string().trim().max(60).optional().default(""),
  notes: z.string().trim().max(300).optional().default(""),
});

export const updateSampleStageSchema = z.object({
  sampleId: zId(),
  hospitalId: zId(),
  action: z.enum(["route", "receive", "process", "reject"]),
  location: z.string().trim().max(120).optional().default(""),
  note: z.string().trim().max(300).optional().default(""),
  rejectionReason: z.string().trim().max(300).optional().default(""),
});

export const recordQcRunSchema = z.object({
  hospitalId: zId(),
  labSection: z.string().trim().min(2).max(60),
  analyzerName: z.string().trim().min(2).max(120),
  controlLotNo: z.string().trim().min(2).max(60),
  level: z.enum(["level_1", "level_2", "level_3"]).default("level_1"),
  testCode: z.string().trim().min(1).max(32).transform((s) => s.toUpperCase()),
  measuredValue: z.coerce.number(),
  targetMean: z.coerce.number(),
  targetSd: z.coerce.number().positive("Standard deviation must be positive."),
  notes: z.string().trim().max(400).optional().default(""),
});

export const enterLabResultSchema = z.object({
  labOrderId: zId(),
  hospitalId: zId(),
  qcPassed: z.boolean().default(true),
  qcNotes: z.string().trim().max(400).optional().default(""),
  amendmentReason: z.string().trim().max(300).optional().default(""),
  items: z
    .array(
      z.object({
        parameterId: zId().optional().nullable(),
        parameterCode: z.string().trim().min(1).max(32).transform((s) => s.toUpperCase()),
        parameterName: z.string().trim().min(1).max(120),
        valueNumeric: z.coerce.number().optional().nullable(),
        valueText: z.string().trim().max(400).optional().default(""),
        unit: z.string().trim().max(32).optional().default(""),
        flagOverride: z.enum(["normal", "low", "high", "critical_low", "critical_high", "abnormal"]).optional(),
      }),
    )
    .min(1, "Enter at least one result parameter."),
});

export const verifyLabResultSchema = z.object({
  resultVersionId: zId(),
  hospitalId: zId(),
});

export const acknowledgeCriticalAlertSchema = z.object({
  alertId: zId(),
  hospitalId: zId(),
  notifiedTo: z.string().trim().min(2).max(120),
  acknowledgementNote: z.string().trim().min(3).max(400),
});
