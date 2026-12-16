import { resolveProvider } from "@/domain/ai/llm";

export type AdapterStatusKind = "configured_live" | "sandbox_or_indicative";

export interface ExternalAdapterStatus {
  id: string;
  name: string;
  category: "ai" | "ocr" | "payments" | "storage" | "comms" | "travel" | "fx";
  status: AdapterStatusKind;
  configuredViaEnv: string[];
  activeModeLabel: string;
  notes: string;
}

/**
 * Reports genuine environment readiness across external APIs & adapters.
 * Never claims an unconfigured external service is returning live pricing or government data.
 */
export function inspectExternalAdapters(): ExternalAdapterStatus[] {
  const ai = resolveProvider(process.env, { strict: false, remoteAi: true });
  const ocrLive = process.env.OCR_ENGINE === "remote" && Boolean(process.env.OCR_REMOTE_URL);
  const rzpLive = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const supaLive = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
  const waLive = Boolean(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_TOKEN);
  const gdsLive = Boolean(process.env.FLIGHT_GDS_API_URL && process.env.FLIGHT_GDS_API_KEY);
  const fxLive = Boolean(process.env.FX_RATES_API_URL && process.env.FX_RATES_API_KEY);

  return [
    {
      id: "ai_orchestration",
      name: "AI LLM Provider Engine",
      category: "ai",
      status: ai.mode === "rules" ? "sandbox_or_indicative" : "configured_live",
      configuredViaEnv: ["AI_MODE", "REMOTE_AI_URL", "REMOTE_AI_MODEL", "LOCAL_LLM_URL", "LOCAL_LLM_MODEL"],
      activeModeLabel: `${ai.mode} (${ai.provider?.model ?? "medoro-rules"})`,
      notes: ai.mode === "rules" ? "Deterministic bounded rules engine active until local Ollama or OpenAI-compatible remote URL is set." : "Connected to configured LLM endpoint with PII Redactor active.",
    },
    {
      id: "ocr_extractor",
      name: "Medical Document OCR",
      category: "ocr",
      status: ocrLive ? "configured_live" : "sandbox_or_indicative",
      configuredViaEnv: ["OCR_ENGINE", "OCR_REMOTE_URL", "OCR_REMOTE_KEY"],
      activeModeLabel: ocrLive ? "Remote OCR Endpoint" : "Structured Fallback Classifier",
      notes: ocrLive ? "Remote OCR active." : "Set OCR_ENGINE=remote & OCR_REMOTE_URL for PDF/DICOM image OCR; falls back cleanly to metadata/text classification labeled AI-extracted.",
    },
    {
      id: "payments_razorpay",
      name: "Razorpay & International Checkout",
      category: "payments",
      status: rzpLive ? "configured_live" : "sandbox_or_indicative",
      configuredViaEnv: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"],
      activeModeLabel: rzpLive ? "Razorpay Keys Configured" : "Manual Receipt / Ledger Mode",
      notes: "Hospital-direct clinical bills remain separate under Model A; Model B requires approved contractual settlement.",
    },
    {
      id: "document_storage",
      name: "Encrypted Document Vault",
      category: "storage",
      status: supaLive ? "configured_live" : "sandbox_or_indicative",
      configuredViaEnv: ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "STORAGE_BACKEND", "STORAGE_DIR"],
      activeModeLabel: supaLive ? "Supabase Private Storage" : "PostgreSQL FileObject / Local Disk",
      notes: "All downloads gated by short-lived HMAC-signed URLs and magic-byte verification.",
    },
    {
      id: "comms_whatsapp",
      name: "WhatsApp Business / Notifications",
      category: "comms",
      status: waLive ? "configured_live" : "sandbox_or_indicative",
      configuredViaEnv: ["WHATSAPP_API_URL", "WHATSAPP_API_TOKEN"],
      activeModeLabel: waLive ? "WhatsApp Cloud API" : "In-App Notification Log + Consent Gate",
      notes: "Patient consent record verified prior to outbound channel dispatch.",
    },
    {
      id: "travel_gds",
      name: "Flights & Hotel Inventory API",
      category: "travel",
      status: gdsLive ? "configured_live" : "sandbox_or_indicative",
      configuredViaEnv: ["FLIGHT_GDS_API_URL", "FLIGHT_GDS_API_KEY"],
      activeModeLabel: gdsLive ? "Live Travel GDS" : "Indicative Country Corridor Ranges",
      notes: "Unconnected API never fabricates live airline PNRs or dynamic hotel rates.",
    },
    {
      id: "fx_rates",
      name: "Foreign Exchange Conversion",
      category: "fx",
      status: fxLive ? "configured_live" : "sandbox_or_indicative",
      configuredViaEnv: ["FX_RATES_API_URL", "FX_RATES_API_KEY"],
      activeModeLabel: fxLive ? "Live FX Feed" : "Timestamped Indicative Reference Snapshot",
      notes: "Used cleanly for informational patient budget estimation across INR/USD/AED/GBP/EUR/BDT/KES/NGN/OMR.",
    },
  ];
}
