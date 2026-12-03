import { z } from "zod";
import { zId } from "@/lib/id";

export const AI_CLINICAL_DISCLAIMER =
  "AI ASSISTANCE DRAFT ONLY — AI cannot diagnose, prescribe, approve surgery, release laboratory reports, or make discharge decisions. Requires authorized human review.";

export const aiAssistRequestSchema = z.object({
  hospitalId: zId().optional().nullable(),
  patientId: zId().optional().nullable(),
  capability: z.enum([
    "clinical_summary",
    "soap_draft",
    "grievance_triage",
    "opd_wait_forecast",
    "stock_forecast",
    "bed_forecast",
    "voice_structure",
  ]),
  providerPreference: z.enum(["auto", "local_heuristic", "ollama_local", "cloud_gateway"]).default("auto"),
  inputText: z.string().trim().max(4000).optional().default(""),
  language: z.string().trim().max(24).optional().default("en"),
});

export type AiAssistResponse = {
  logId: string;
  isDraft: true;
  clinicalDisclaimer: string;
  provider: string;
  modelName: string;
  capability: string;
  draftText: string;
  structuredData: Record<string, unknown>;
};
