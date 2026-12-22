"use client";

/**
 * Lightweight, privacy-safe client conversion telemetry for public marketing CTAs and tools.
 * Emits events to Google Analytics (gtag) and/or Google Tag Manager (dataLayer) only when configured.
 * Never attaches patient names, phone numbers, prescriptions, or PII.
 */
declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: Record<string, unknown>[];
  }
}

export type SeoConversionEvent =
  | "trial_cta_click"
  | "whatsapp_demo_click"
  | "free_tool_calculated"
  | "globalcare_estimate_calculated"
  | "globalcare_estimate_pdf_downloaded";

export function trackSeoEvent(event: SeoConversionEvent, params: Record<string, string | number | boolean> = {}) {
  if (typeof window === "undefined") return;
  try {
    if (typeof window.gtag === "function") {
      window.gtag("event", event, params);
    }
    if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push({ event, ...params });
    }
  } catch {
    // Telemetry must never interrupt user interaction.
  }
}
