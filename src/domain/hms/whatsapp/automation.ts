import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/server/db";
import { unseal } from "@/server/vault";
import { writeAudit } from "@/server/audit";
import { log } from "@/server/log";
import { graph } from "@/domain/comms/graph";
import { clearOptOut, optedOut, recordOptOut } from "@/domain/comms/opt-outs";

export type HmsWaIntent =
  | "menu"
  | "book_doctor"
  | "queue_lookup"
  | "book_lab"
  | "book_imaging"
  | "report_access"
  | "confirm_visit"
  | "reschedule_visit"
  | "cancel_visit"
  | "opt_out"
  | "opt_in"
  | "reception";

export interface HmsWaInboundMessage {
  phoneNumberId: string;
  from: string;
  messageId: string;
  text: string;
  buttonId?: string;
}

export interface HmsWaStatusEvent {
  phoneNumberId: string;
  messageId: string;
  status: string;
}

interface WaStoredConfig {
  phoneNumberId?: string;
  verifyToken?: string;
  disconnected?: string | null;
}

interface WaStoredSecret {
  token?: string;
  appSecret?: string;
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Verifies Meta's `X-Hub-Signature-256` webhook HMAC using constant-time comparison.
 * Fails closed when header or app secret is missing.
 */
export function verifyHmsWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string,
): boolean {
  if (!signatureHeader || !appSecret) return false;
  const expected = "sha256=" + createHmac("sha256", appSecret).update(rawBody).digest("hex");
  return safeEqual(signatureHeader, expected);
}

/** Normalizes an arbitrary phone string to last 10 digits for opt-out/patient lookup. */
export function normalizePhone10(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

/**
 * Parses official Meta WhatsApp Business Cloud API webhook payload into normalized inbound
 * messages and delivery status updates.
 */
export function parseHmsWhatsAppWebhookPayload(payload: unknown): {
  inbound: HmsWaInboundMessage[];
  statuses: HmsWaStatusEvent[];
} {
  const inbound: HmsWaInboundMessage[] = [];
  const statuses: HmsWaStatusEvent[] = [];
  if (!payload || typeof payload !== "object") return { inbound, statuses };

  const entries = (payload as { entry?: unknown[] }).entry;
  if (!Array.isArray(entries)) return { inbound, statuses };

  for (const entry of entries) {
    const changes = (entry as { changes?: unknown[] }).changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const value = (change as { value?: Record<string, unknown> }).value;
      if (!value) continue;
      const phoneNumberId = String(
        (value.metadata as { phone_number_id?: string } | undefined)?.phone_number_id ?? "",
      );
      if (!phoneNumberId) continue;

      if (Array.isArray(value.messages)) {
        for (const rawMsg of value.messages) {
          const msg = rawMsg as {
            id?: string;
            from?: string;
            text?: { body?: string };
            interactive?: {
              button_reply?: { id?: string; title?: string };
              list_reply?: { id?: string; title?: string };
            };
          };
          const interactive = msg.interactive?.button_reply ?? msg.interactive?.list_reply;
          const text = (msg.text?.body ?? interactive?.title ?? "").trim();
          if (!msg.from || (!text && !interactive?.id)) continue;
          inbound.push({
            phoneNumberId,
            from: msg.from,
            messageId: msg.id ?? "",
            text,
            buttonId: interactive?.id,
          });
        }
      }

      if (Array.isArray(value.statuses)) {
        for (const st of value.statuses) {
          const s = st as { id?: string; status?: string };
          if (!s.id || !s.status) continue;
          statuses.push({ phoneNumberId, messageId: s.id, status: s.status });
        }
      }
    }
  }

  return { inbound, statuses };
}

/** Deterministic intent classifier for patient replies on the HMS WhatsApp channel. */
export function routeHmsPatientCommand(text: string, buttonId?: string): {
  intent: HmsWaIntent;
  bookingRef?: string;
} {
  const id = (buttonId ?? "").toLowerCase();
  if (id === "book_doctor") return { intent: "book_doctor" };
  if (id === "book_lab") return { intent: "book_lab" };
  if (id === "book_imaging") return { intent: "book_imaging" };
  if (id === "queue_lookup") return { intent: "queue_lookup" };
  if (id === "report_access") return { intent: "report_access" };
  if (id === "confirm_visit") return { intent: "confirm_visit" };
  if (id === "reschedule_visit") return { intent: "reschedule_visit" };
  if (id === "cancel_visit") return { intent: "cancel_visit" };

  const clean = text.trim();
  const low = clean.toLowerCase();
  if (low === "stop" || low === "unsubscribe" || low === "optout") return { intent: "opt_out" };
  if (low === "start" || low === "optin") return { intent: "opt_in" };

  const refMatch = clean.match(/\b((?:APT|MED|LAB|RIS|PREREG)-\d{4,}-\d+)\b/i);
  if (refMatch) return { intent: "queue_lookup", bookingRef: refMatch[1].toUpperCase() };

  if (/\bconfirm\b/.test(low)) return { intent: "confirm_visit" };
  if (/\bcancel\b/.test(low)) return { intent: "cancel_visit" };
  if (/\breschedule\b/.test(low)) return { intent: "reschedule_visit" };
  if (/\bmri\b|\bx-?ray\b|\bct\b|\bultrasound\b|\bscan\b/.test(low)) return { intent: "book_imaging" };
  if (/\bblood\b|\bcbc\b|\btest\b|\blab\b|\bpathology\b|\bthyroid\b/.test(low)) return { intent: "book_lab" };
  if (/\breport\b|\bdownload\b|\bresult\b/.test(low)) return { intent: "report_access" };
  if (/\bqueue\b|\btoken\b|\bbooking\b|\bstatus\b/.test(low)) return { intent: "queue_lookup" };
  if (/\bbook\b|\bdoctor\b|\bappointment\b|\bopd\b/.test(low)) return { intent: "book_doctor" };
  if (/\breception\b|\bhelp\b|\bdesk\b|\bcall\b/.test(low)) return { intent: "reception" };

  return { intent: "menu" };
}

/** Verifies Meta webhook GET subscription token against active tenant WhatsApp integrations. */
export async function verifyHmsWebhookSubscription(verifyToken: string): Promise<boolean> {
  if (!verifyToken) return false;
  const rows = await db.integration.findMany({
    where: { kind: "whatsapp", connectedAt: { not: null } },
    select: { config: true },
  });
  return rows.some((r) => {
    const cfg = (r.config ?? {}) as WaStoredConfig;
    return Boolean(cfg.verifyToken && safeEqual(cfg.verifyToken, verifyToken));
  });
}

async function resolveHmsWaTenantByPhoneId(phoneNumberId: string) {
  const rows = await db.integration.findMany({
    where: { kind: "whatsapp", connectedAt: { not: null } },
  });
  for (const row of rows) {
    const cfg = (row.config ?? {}) as WaStoredConfig;
    if (cfg.phoneNumberId === phoneNumberId && !cfg.disconnected && row.encryptedSecret) {
      const sec = JSON.parse(unseal(row.encryptedSecret).toString()) as WaStoredSecret;
      if (sec.token && sec.appSecret) {
        return { tenantId: row.tenantId, phoneNumberId, token: sec.token, appSecret: sec.appSecret };
      }
    }
  }
  return null;
}

/**
 * Dispatches one patient-facing WhatsApp message on behalf of a hospital tenant via official
 * Meta Cloud API (`v26.0`), honoring patient opt-outs.
 */
export async function sendHmsWhatsAppText(
  tenantId: string,
  recipientPhone: string,
  messageBody: string,
): Promise<{ status: "sent" | "not_configured" | "opted_out"; providerRef?: string }> {
  const row = await db.integration.findUnique({
    where: { tenantId_kind: { tenantId, kind: "whatsapp" } },
  });
  const cfg = (row?.config ?? {}) as WaStoredConfig;
  if (!row?.connectedAt || !row.encryptedSecret || !cfg.phoneNumberId || cfg.disconnected) {
    return { status: "not_configured" };
  }

  const phone10 = normalizePhone10(recipientPhone);
  if (phone10) {
    const blocked = await optedOut(tenantId, [phone10]);
    if (blocked.has(phone10)) {
      return { status: "opted_out" };
    }
  }

  const sec = JSON.parse(unseal(row.encryptedSecret).toString()) as WaStoredSecret;
  if (!sec.token) return { status: "not_configured" };

  const digits = recipientPhone.replace(/\D/g, "");
  const to = digits.length === 10 ? `91${digits}` : digits;

  const res = await graph<{ messages?: { id: string }[] }>(`/${cfg.phoneNumberId}/messages`, sec.token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: messageBody },
    }),
  });

  return { status: "sent", providerRef: res.messages?.[0]?.id ?? undefined };
}

/**
 * Handles signed Meta Cloud API webhook POST events for HMS WhatsApp automation.
 * Verifies X-Hub-Signature-256 strictly before applying state updates or sending replies.
 */
export async function handleHmsWhatsAppWebhook(rawBody: string, signatureHeader: string | null) {
  const payload = JSON.parse(rawBody) as unknown;
  const { inbound, statuses } = parseHmsWhatsAppWebhookPayload(payload);
  const phoneId = inbound[0]?.phoneNumberId ?? statuses[0]?.phoneNumberId;
  if (!phoneId) return { ok: true, ignored: true };

  const conn = await resolveHmsWaTenantByPhoneId(phoneId);
  if (!conn) throw new Error("Unconfigured WhatsApp number.");

  if (!verifyHmsWebhookSignature(rawBody, signatureHeader, conn.appSecret)) {
    throw new Error("Invalid Meta webhook signature.");
  }

  for (const st of statuses) {
    const mapped = st.status === "failed" ? "failed" : st.status === "delivered" || st.status === "read" ? "sent" : null;
    if (mapped) {
      await db.hmsNotification.updateMany({
        where: { tenantId: conn.tenantId, providerRef: st.messageId },
        data: { status: mapped },
      });
    }
  }

  for (const msg of inbound) {
    const phone10 = normalizePhone10(msg.from);
    const routed = routeHmsPatientCommand(msg.text, msg.buttonId);

    if (routed.intent === "opt_out" && phone10) {
      await recordOptOut(conn.tenantId, phone10);
      await writeAudit(db, {
        tenantId: conn.tenantId,
        userId: "wa-webhook",
        userName: "WhatsApp Patient",
        action: "Patient opted out of WhatsApp notifications",
        entity: "wa_opt_out",
        detail: `STOP received for ••••••${phone10.slice(-4)}`,
      });
      continue;
    }

    if (routed.intent === "opt_in" && phone10) {
      await clearOptOut(conn.tenantId, phone10);
      await writeAudit(db, {
        tenantId: conn.tenantId,
        userId: "wa-webhook",
        userName: "WhatsApp Patient",
        action: "Patient opted in to WhatsApp notifications",
        entity: "wa_opt_out",
        detail: `START received for ••••••${phone10.slice(-4)}`,
      });
      continue;
    }

    let replyText =
      "Welcome to Medoro City Hospital. Reply with: Book Doctor, Book Test, Queue Status + Booking ID, Report Link, or STOP to opt out.";

    if (routed.intent === "queue_lookup" && routed.bookingRef) {
      const apt = await db.opdAppointment.findFirst({
        where: { tenantId: conn.tenantId, appointmentNo: routed.bookingRef },
        include: {
          doctor: { select: { fullName: true } },
          token: { select: { tokenNo: true, status: true, estimatedWaitMinutes: true, roomNo: true } },
        },
      });
      if (apt) {
        replyText = apt.token
          ? `Booking ${apt.appointmentNo}: Dr ${apt.doctor.fullName} · Token ${apt.token.tokenNo} (${apt.token.status})${apt.token.roomNo ? ` · ${apt.token.roomNo}` : ""}. Estimated wait ${apt.token.estimatedWaitMinutes} mins.`
          : `Booking ${apt.appointmentNo}: Dr ${apt.doctor.fullName} on ${apt.appointmentDate.toISOString().slice(0, 10)}${apt.slotStartTime ? ` at ${apt.slotStartTime}` : ""} (Status: ${apt.status}).`;
      } else {
        replyText = `We could not find booking reference ${routed.bookingRef}. Please check the reference or reply Reception to connect with our desk.`;
      }
    } else if (routed.intent === "report_access") {
      replyText =
        "For patient privacy, reports are never shared directly inside chat. Use your hospital-issued expiring OTP report portal link or contact diagnostic reception.";
    }

    try {
      await sendHmsWhatsAppText(conn.tenantId, msg.from, replyText);
    } catch (e) {
      log.warn("HMS WhatsApp inbound auto-reply failed", { tenantId: conn.tenantId, err: e });
    }
  }

  return { ok: true, processed: inbound.length, statuses: statuses.length };
}
