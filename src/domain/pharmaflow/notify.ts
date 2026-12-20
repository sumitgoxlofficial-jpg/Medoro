import type { Prisma } from "@prisma/client";
import { enqueueHmsOutboxEvent } from "@/domain/hms/outbox";
import { dispatchHmsNotification } from "@/domain/hms/notifications";
import { normalizePhone10, sendHmsWhatsAppText } from "@/domain/hms/whatsapp/automation";
import { graph } from "@/domain/comms/graph";
import { optedOut } from "@/domain/comms/opt-outs";
import { mailEnabled } from "@/server/mail";
import { smsEnabled } from "@/server/sms";
import { unseal } from "@/server/vault";
import { db, type Tx } from "@/server/db";
import { log } from "@/server/log";
import type { PfSettings } from "./settings";
import { recordOrderEvent } from "./events";

export { PF_NOTIFICATION_EVENTS, TEMPLATE_VARIABLES, DEFAULT_TEMPLATES, renderTemplate, type PfNotificationEvent } from "./templates";
import { DEFAULT_TEMPLATES, TEMPLATE_VARIABLES, renderTemplate, type PfNotificationEvent } from "./templates";

export const baseUrl = () => (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
export const trackingUrl = (token: string) => `${baseUrl()}/pharmacy/track/${token}`;
export const bookingUrl = (token: string) => `${baseUrl()}/pharmacy/book/${token}`;

type Recipient = { id: string; fullName: string; phone: string | null; email: string | null };

/**
 * Queues one patient notification for a PharmaFlow order inside the business transaction. The channel is chosen from
 * the pharmacy's settings and what is configured on this server: WhatsApp (official Cloud API) when connected and the
 * patient has not opted out, else SMS, else email. The web tracking link always works, so WhatsApp is never the only way.
 */
export async function queuePfNotification(
  tx: Tx,
  input: {
    tenantId: string;
    hospitalId: string;
    pharmacyId: string;
    orderId: string;
    settings: PfSettings;
    event: PfNotificationEvent;
    patient: Recipient;
    vars: Record<string, string | number | null | undefined>;
    language?: string | null;
  },
) {
  const n = input.settings.notifications;
  const lang = input.language && DEFAULT_TEMPLATES[input.language] ? input.language : n.defaultLanguage in DEFAULT_TEMPLATES ? n.defaultLanguage : "en";
  const phone = input.patient.phone?.trim() || null;
  const email = input.patient.email?.trim() || null;

  const wa = await tx.integration.findUnique({ where: { tenantId_kind: { tenantId: input.tenantId, kind: "whatsapp" } }, select: { connectedAt: true, config: true } });
  const waConnected = !!wa?.connectedAt && !(wa.config as { disconnected?: string | null } | null)?.disconnected;
  let waBlocked = false;
  if (phone && waConnected && n.whatsapp) {
    const p10 = normalizePhone10(phone);
    waBlocked = p10 ? (await optedOut(input.tenantId, [p10], tx)).has(p10) : true;
  }

  let channel: "whatsapp" | "sms" | "email" | null = null;
  if (phone && n.whatsapp && waConnected && !waBlocked) channel = "whatsapp";
  else if (phone && n.sms && smsEnabled()) channel = "sms";
  else if (email && n.email && mailEnabled()) channel = "email";

  const templates = await tx.pfMessageTemplate.findMany({ where: { pharmacyId: input.pharmacyId, eventType: input.event, active: true } });
  const pick = (ch: string) => templates.find((t) => t.channel === ch && t.language === lang) ?? templates.find((t) => t.channel === ch && t.language === "en");
  const tpl = channel ? pick(channel) : undefined;
  const body = tpl?.body ?? DEFAULT_TEMPLATES[lang]?.[input.event] ?? DEFAULT_TEMPLATES.en[input.event];
  const message = renderTemplate(body, input.vars);

  const notif = await tx.hmsNotification.create({
    data: {
      tenantId: input.tenantId,
      hospitalId: input.hospitalId,
      patientId: input.patient.id,
      channel: channel ?? (phone ? "sms" : email ? "email" : "in_app"),
      recipient: channel === "email" ? email! : phone ?? email ?? "",
      eventType: `pharmaflow_${input.event}`,
      message,
      status: channel ? "queued" : "not_configured",
      error: !channel && waBlocked ? "Patient opted out of WhatsApp; no SMS/email channel configured." : null,
    },
  });

  await recordOrderEvent(tx, { tenantId: input.tenantId, pharmacyId: input.pharmacyId, orderId: input.orderId, kind: "notification", action: input.event, note: channel ? `${channel} queued` : "no channel configured; web link only", meta: { notificationId: notif.id } });

  if (channel) {
    await enqueueHmsOutboxEvent(tx, {
      tenantId: input.tenantId,
      hospitalId: input.hospitalId,
      aggregateType: "HmsNotification",
      aggregateId: notif.id,
      eventType: "pharmaflow.notification.dispatch",
      payload: {
        notificationId: notif.id,
        orderId: input.orderId,
        pharmacyId: input.pharmacyId,
        channel,
        event: input.event,
        language: lang,
        metaTemplateName: tpl?.metaTemplateName ?? null,
        params: TEMPLATE_VARIABLES.map((k) => String(input.vars[k] ?? "")),
        fallbackSms: channel === "whatsapp" && !!phone && n.sms && smsEnabled(),
      } as Prisma.InputJsonValue,
    });
  }
  return notif;
}

type WaStored = { phoneNumberId?: string; disconnected?: string | null };

/** Business-initiated WhatsApp message through an approved Meta template (outside the 24-hour customer-service window). */
export async function sendWhatsAppTemplate(tenantId: string, phone: string, templateName: string, language: string, params: string[]): Promise<{ status: "sent" | "not_configured"; providerRef?: string }> {
  const row = await db.integration.findUnique({ where: { tenantId_kind: { tenantId, kind: "whatsapp" } } });
  const cfg = (row?.config ?? {}) as WaStored;
  if (!row?.connectedAt || !row.encryptedSecret || !cfg.phoneNumberId || cfg.disconnected) return { status: "not_configured" };
  const sec = JSON.parse(unseal(row.encryptedSecret).toString()) as { token?: string };
  if (!sec.token) return { status: "not_configured" };
  const digits = phone.replace(/\D/g, "");
  const to = digits.length === 10 ? `91${digits}` : digits;
  const res = await graph<{ messages?: { id: string }[] }>(`/${cfg.phoneNumberId}/messages`, sec.token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: { name: templateName, language: { code: language === "hi" ? "hi" : "en" }, components: [{ type: "body", parameters: params.map((p) => ({ type: "text", text: p || "-" })) }] },
    }),
  });
  return { status: "sent", providerRef: res.messages?.[0]?.id };
}

/**
 * Delivers one queued PharmaFlow notification (called by the outbox worker, retried with backoff). WhatsApp template
 * first when configured, then WhatsApp text, and an SMS fallback when WhatsApp cannot deliver. A failure is recorded,
 * never silently dropped; the patient's web tracking link is unaffected.
 */
export async function dispatchPfNotification(payload: { notificationId: string; orderId?: string; pharmacyId?: string; channel: string; metaTemplateName?: string | null; language?: string; params?: string[]; fallbackSms?: boolean }, attempt = 0, maxAttempts = 5) {
  const n = await db.hmsNotification.findUnique({ where: { id: payload.notificationId } });
  if (!n || n.status !== "queued") return n;
  if (n.channel === "whatsapp") {
    try {
      let res: { status: "sent" | "not_configured" | "opted_out"; providerRef?: string };
      if (payload.metaTemplateName) {
        try {
          res = await sendWhatsAppTemplate(n.tenantId, n.recipient, payload.metaTemplateName, payload.language ?? "en", payload.params ?? []);
        } catch (e) {
          log.warn("PharmaFlow WhatsApp template send failed; trying text", { notificationId: n.id, err: e });
          res = await sendHmsWhatsAppText(n.tenantId, n.recipient, n.message);
        }
      } else {
        res = await sendHmsWhatsAppText(n.tenantId, n.recipient, n.message);
      }
      if (res.status === "sent") {
        return await db.hmsNotification.update({ where: { id: n.id }, data: { status: "sent", providerRef: res.providerRef ?? null, error: null } });
      }
      await db.hmsNotification.update({ where: { id: n.id }, data: { status: "not_configured", error: res.status === "opted_out" ? "Patient opted out of WhatsApp." : "WhatsApp not configured." } });
    } catch (e) {
      const msg = e instanceof Error ? e.message.slice(0, 300) : "WhatsApp send failed";
      const finalAttempt = attempt + 1 >= maxAttempts || !!payload.fallbackSms;
      // Stay "queued" while the outbox will retry, so the retry actually resends; "failed" only on the last attempt.
      await db.hmsNotification.update({ where: { id: n.id }, data: { status: finalAttempt ? "failed" : "queued", error: msg } });
      if (!payload.fallbackSms) throw e; // the outbox retries
    }
    if (payload.fallbackSms && smsEnabled()) {
      const sms = await db.hmsNotification.create({
        data: { tenantId: n.tenantId, hospitalId: n.hospitalId, patientId: n.patientId, channel: "sms", recipient: n.recipient, eventType: n.eventType, message: n.message, status: "queued" },
      });
      if (payload.orderId && payload.pharmacyId) {
        await db.pfOrderEvent.create({ data: { tenantId: n.tenantId, pharmacyId: payload.pharmacyId, orderId: payload.orderId, kind: "notification", action: "sms_fallback", note: `WhatsApp could not deliver; SMS queued`, meta: { notificationId: sms.id } } });
      }
      return dispatchHmsNotification(sms.id);
    }
    return n;
  }
  return dispatchHmsNotification(n.id);
}
