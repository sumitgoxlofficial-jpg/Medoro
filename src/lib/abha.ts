import { z } from "zod";

// Syntax checks only. Never turn a manually entered value into a verified identifier.
export const abhaNumber = z.string().trim().regex(/^(?:\d{14}|\d{2}(?:-\d{4}){3})$/, "Enter a 14-digit ABHA number or leave it blank.");
export const optionalAbhaNumber = abhaNumber.or(z.literal("")).optional().default("");
export const optionalAbhaAddress = z.string().trim().max(80)
  .regex(/^(?:[a-z0-9._-]+@[a-z0-9.-]+)?$/i, "Enter the full ABHA address including its suffix, or leave it blank.")
  .optional().default("");

// NHA M1 CRT_ABHA_112. The sandbox suffix counts towards the full address length.
export function addressRules(local: string) {
  return [
    { label: "8–18 characters including @sbx", ok: local.length >= 4 && local.length <= 14 },
    { label: "Letters, numbers, dot and underscore only", ok: /^[a-z0-9._]+$/i.test(local) },
    { label: "Start and end with a letter or number", ok: /^[a-z0-9].*[a-z0-9]$/i.test(local) },
    { label: "At most one dot and one underscore", ok: local.split(".").length <= 2 && local.split("_").length <= 2 },
  ];
}
export const sandboxAddressName = z.string().max(14).regex(/^[a-zA-Z0-9._]+$/)
  .refine(v => addressRules(v).every(rule => rule.ok)).transform(v => v.toLowerCase());
