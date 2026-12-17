import { z } from "zod";

// Syntax checks only. Never turn a manually entered value into a verified identifier.
export const abhaNumber = z.string().trim().regex(/^(?:\d{14}|\d{2}(?:-\d{4}){3})$/, "Enter a 14-digit ABHA number or leave it blank.");
export const optionalAbhaNumber = abhaNumber.or(z.literal("")).optional().default("");
export const optionalAbhaAddress = z.string().trim().max(80)
  .regex(/^(?:[a-z0-9._-]+@[a-z0-9.-]+)?$/i, "Enter the full ABHA address including its suffix, or leave it blank.")
  .optional().default("");
