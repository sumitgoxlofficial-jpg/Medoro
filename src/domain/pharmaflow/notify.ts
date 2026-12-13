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

/** Patient-facing notification events. Each has a default template per language; hospitals override them per pharmacy. */
export const PF_NOTIFICATION_EVENTS = [
  "prescription_received",
  "booking_confirmed",
  "booking_reminder",
  "booking_rescheduled",
  "booking_cancelled",
  "availability_update",
  "clarification_required",
  "preparation_started",
  "order_ready",
  "counter_assigned",
  "order_delayed",
  "payment_received",
  "collection_confirmed",
  "no_show",
] as const;
export type PfNotificationEvent = (typeof PF_NOTIFICATION_EVENTS)[number];

export const TEMPLATE_VARIABLES = ["hospital", "pharmacy", "patient", "orderNo", "token", "counter", "date", "time", "link", "amount", "medicines", "note"] as const;

export const DEFAULT_TEMPLATES: Record<string, Record<PfNotificationEvent, string>> = {
  en: {
    prescription_received: "{hospital}: your prescription {orderNo} has reached the pharmacy. Choose when to collect your medicines: {link}",
    booking_confirmed: "{hospital}: collection booked for {date} {time} at {pharmacy}. Order {orderNo}. Track live: {link}",
    booking_reminder: "{hospital}: reminder – your medicines are scheduled for collection at {time} today at {pharmacy}. {link}",
    booking_rescheduled: "{hospital}: your collection has been rescheduled to {date} {time}. Order {orderNo}. {link}",
    booking_cancelled: "{hospital}: your pharmacy booking {orderNo} was cancelled. You can book again here: {link}",
    availability_update: "{hospital}: medicine availability for order {orderNo} has changed: {medicines}. Details: {link}",
    clarification_required: "{hospital}: the pharmacist has asked your doctor to clarify prescription {orderNo}. We will update you here: {link}",
    preparation_started: "{hospital}: your medicines for order {orderNo} are being prepared. {link}",
    order_ready: "{hospital}: your medicines are READY. Token {token}, please come to {pharmacy}{counter}. {link}",
    counter_assigned: "{hospital}: token {token} – please proceed to {counter} at {pharmacy}.",
    order_delayed: "{hospital}: sorry, order {orderNo} is running about {note} late. We will notify you when it is ready. {link}",
    payment_received: "{hospital}: payment of ₹{amount} received for pharmacy order {orderNo}. Receipt: {link}",
    collection_confirmed: "{hospital}: medicines for order {orderNo} were dispensed. Take care, and follow your doctor's instructions.",
    no_show: "{hospital}: we missed you for order {orderNo}. Your medicines are kept aside; rebook a collection time here: {link}",
  },
  hi: {
    prescription_received: "{hospital}: आपका प्रिस्क्रिप्शन {orderNo} फ़ार्मेसी को मिल गया है। दवाइयाँ कब लेनी हैं, यहाँ चुनें: {link}",
    booking_confirmed: "{hospital}: {date} {time} पर {pharmacy} से दवाई लेने की बुकिंग हो गई। ऑर्डर {orderNo}। लाइव स्थिति: {link}",
    booking_reminder: "{hospital}: याद दिलाना – आज {time} पर {pharmacy} से आपकी दवाइयाँ लेनी हैं। {link}",
    booking_rescheduled: "{hospital}: आपकी बुकिंग {date} {time} पर बदल दी गई है। ऑर्डर {orderNo}। {link}",
    booking_cancelled: "{hospital}: आपकी फ़ार्मेसी बुकिंग {orderNo} रद्द हो गई। दोबारा बुक करें: {link}",
    availability_update: "{hospital}: ऑर्डर {orderNo} की दवाइयों की उपलब्धता बदली है: {medicines}। विवरण: {link}",
    clarification_required: "{hospital}: फ़ार्मासिस्ट ने आपके डॉक्टर से प्रिस्क्रिप्शन {orderNo} पर स्पष्टीकरण माँगा है। अपडेट यहाँ: {link}",
    preparation_started: "{hospital}: ऑर्डर {orderNo} की दवाइयाँ तैयार की जा रही हैं। {link}",
    order_ready: "{hospital}: आपकी दवाइयाँ तैयार हैं। टोकन {token}, कृपया {pharmacy}{counter} पर आएँ। {link}",
    counter_assigned: "{hospital}: टोकन {token} – कृपया {pharmacy} के {counter} पर जाएँ।",
    order_delayed: "{hospital}: क्षमा करें, ऑर्डर {orderNo} में लगभग {note} की देरी है। तैयार होने पर सूचना देंगे। {link}",
    payment_received: "{hospital}: फ़ार्मेसी ऑर्डर {orderNo} के लिए ₹{amount} का भुगतान मिला। रसीद: {link}",
    collection_confirmed: "{hospital}: ऑर्डर {orderNo} की दवाइयाँ दे दी गई हैं। डॉक्टर के निर्देशों का पालन करें।",
    no_show: "{hospital}: ऑर्डर {orderNo} के लिए आप नहीं आ सके। दवाइयाँ अलग रखी हैं; नया समय यहाँ बुक करें: {link}",
  },
};

export function renderTemplate(body: string, vars: Record<string, string | number | null | undefined>): string {
  return body.replace(/\{(\w+)\}/g, (_, k: string) => (vars[k] === null || vars[k] === undefined ? "" : String(vars[k]))).replace(/\s{2,}/g, " ").trim();
}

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

  const wa = await db.integration.findUnique({ where: { tenantId_kind: { tenantId: input.tenantId, kind: "whatsapp" } }, select: { connectedAt: true, config: true } });
  const waConnected = !!wa?.connectedAt && !(wa.config as { disconnected?: string | null } | null)?.disconnected;
  let waBlocked = false;
  if (phone && waConnected && n.whatsapp) {
    const p10 = normalizePhone10(phone);
    waBlocked = p10 ? (await optedOut(input.tenantId, [p10])).has(p10) : true;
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
