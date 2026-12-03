import { z } from "zod";
import { PAY_MODES } from "@/domain/sales/contracts";

export const INTERACTION_SEVERITIES = ["contraindicated", "major", "moderate", "minor"] as const;

export const upsertInteractionRuleSchema = z.object({
  ingredientA: z.string().trim().min(2).max(120),
  ingredientB: z.string().trim().min(2).max(120),
  severity: z.enum(INTERACTION_SEVERITIES),
  description: z.string().trim().min(4).max(500),
  management: z.string().trim().max(500).optional(),
  active: z.boolean().default(true),
});

export const dispenseLineInputSchema = z.object({
  prescriptionLineId: z.string().uuid(),
  medicineId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  qty: z.number().int().positive().max(10_000),
  unit: z.enum(["pack", "loose"]).optional(),
});

export const dispensePrescriptionSchema = z.object({
  hospitalId: z.string().uuid(),
  prescriptionId: z.string().uuid(),
  idempotencyKey: z
    .string()
    .trim()
    .min(16)
    .max(80)
    .regex(/^[A-Za-z0-9_-]+$/, "Idempotency key may contain only letters, numbers, hyphens and underscores."),
  discountPct: z.number().min(0).max(50).default(0),
  pay: z.object({
    mode: z.enum(PAY_MODES),
    cashPaise: z.number().int().nonnegative().optional(),
    tenderedPaise: z.number().int().nonnegative().optional(),
    ref: z.string().trim().max(80).optional(),
  }),
  barcodeVerified: z.boolean().default(false),
  allergyOverrideNote: z.string().trim().max(500).optional(),
  witnessName: z.string().trim().max(120).optional(),
  counselingNotes: z.string().trim().max(800).optional(),
  lines: z.array(dispenseLineInputSchema).min(1, "Select at least one medicine line to dispense."),
});

export type UpsertInteractionRuleInput = z.infer<typeof upsertInteractionRuleSchema>;
export type DispensePrescriptionInput = z.infer<typeof dispensePrescriptionSchema>;

export type InteractionMatch = {
  ingredientA: string;
  ingredientB: string;
  severity: "contraindicated" | "major" | "moderate" | "minor" | string;
  description: string;
  management: string | null;
};
