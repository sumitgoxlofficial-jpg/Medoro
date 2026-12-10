/**
 * Hybrid data-flow policy: what may leave a hospital deployment for central Medoro services.
 *
 * Default is deny. A flow is allowed only if the hospital administrator explicitly enabled it in
 * the deployment's data-flow configuration, and patient-identifiable or clinical fields are
 * stripped from anything classed as operational telemetry regardless of configuration.
 */

export const FLOWS = [
  "telemetry.health", // version, uptime, disk %, backup age — no patient data
  "licence.checkin", // licence id + version
  "support.ticket", // text the admin writes
  "updates.check", // installed version
  "sync.clinical", // hybrid: clinical records to a hospital-owned cloud node (never Medoro by default)
  "notify.sms",
  "notify.email",
  "notify.whatsapp",
  "abdm.exchange",
  "payments.gateway",
  "insurance.tpa",
] as const;
export type Flow = (typeof FLOWS)[number];

/** Flows that carry patient information by nature. */
const PHI_FLOWS: ReadonlySet<Flow> = new Set(["sync.clinical", "notify.sms", "notify.email", "notify.whatsapp", "abdm.exchange", "insurance.tpa", "payments.gateway"]);

export type DataFlowConfig = {
  enabled: Partial<Record<Flow, { destination: string; purpose: string; approvedBy: string; approvedAt: string }>>;
};

export type FlowDecision = { allowed: boolean; reason: string; destination?: string };

/** Parses `HMIS_DATA_FLOWS` (JSON). Unknown flows and entries without purpose/approval are rejected. */
export function parseDataFlowConfig(raw: string | undefined): DataFlowConfig {
  if (!raw || !raw.trim()) return { enabled: {} };
  const obj = JSON.parse(raw) as Record<string, unknown>;
  const enabled: DataFlowConfig["enabled"] = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!(FLOWS as readonly string[]).includes(k)) throw new Error(`Unknown data flow "${k}"`);
    const e = v as Record<string, unknown>;
    for (const f of ["destination", "purpose", "approvedBy", "approvedAt"]) {
      if (typeof e?.[f] !== "string" || !(e[f] as string).trim()) throw new Error(`Data flow "${k}" needs ${f}`);
    }
    enabled[k as Flow] = e as never;
  }
  return { enabled };
}

const MEDORO_CENTRAL = /(^|\.)medoro\.in$/i;

export function decideFlow(cfg: DataFlowConfig, flow: Flow): FlowDecision {
  const e = cfg.enabled[flow];
  if (!e) return { allowed: false, reason: `Flow ${flow} is not enabled for this deployment.` };
  let host = "";
  try { host = new URL(e.destination).hostname; } catch { return { allowed: false, reason: `Flow ${flow} has an invalid destination.` }; }
  if (PHI_FLOWS.has(flow) && flow === "sync.clinical" && MEDORO_CENTRAL.test(host)) {
    return { allowed: false, reason: "Clinical sync to Medoro central services is not permitted; use a hospital-controlled node." };
  }
  return { allowed: true, reason: e.purpose, destination: e.destination };
}

const PHI_KEYS = /^(name|patient.*|uhid|mrn|abha.*|phone|mobile|email|address|dob|dateofbirth|aadhaar|diagnos.*|note.*|soap|prescription.*|result.*|allerg.*|complaint.*|history|ip|ipaddress)$/i;

/** Deep-copies a telemetry payload, dropping any key that may carry patient or personal data. */
export function scrubTelemetry(value: unknown, depth = 0): unknown {
  if (depth > 6) return undefined;
  if (Array.isArray(value)) return value.map((v) => scrubTelemetry(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (PHI_KEYS.test(k.replace(/[_-]/g, ""))) continue;
      out[k] = scrubTelemetry(v, depth + 1);
    }
    return out;
  }
  if (typeof value === "string") {
    // Strip anything that looks like an email, a 10-digit Indian mobile or a 12/14-digit identifier.
    return value.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]").replace(/\b(?:\+?91[- ]?)?[6-9]\d{9}\b/g, "[phone]").replace(/\b\d{12,14}\b/g, "[id]");
  }
  return value;
}
