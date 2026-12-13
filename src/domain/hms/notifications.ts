import { db, type Tx } from "@/server/db";
import { mailEnabled, sendMail } from "@/server/mail";
import { compose } from "@/server/mail-template";
import { sendSms, smsEnabled } from "@/server/sms";
import { authorizeHospitalScope, type HmsCtx } from "./context";
import { enqueueHmsOutboxEvent } from "./outbox";
import { log } from "@/server/log";

export type HmsNotificationEvent =
  | "appointment_booked"
  | "token_called"
  | "appointment_cancelled"
  | "follow_up_reminder"
  | "lab_report_ready"
  | "ipd_admitted"
  | "ipd_discharged";

const EVENT_SUBJECT: Record<HmsNotificationEvent, string> = {
  appointment_booked: "Medoro HMS Appointment Confirmation",
  token_called: "Medoro HMS Queue Token Update",
  appointment_cancelled: "Medoro HMS Appointment Cancelled",
  follow_up_reminder: "Medoro HMS Follow-Up Reminder",
  lab_report_ready: "Medoro HMS Lab Report Ready",
  ipd_admitted: "Medoro HMS Inpatient Admission Update",
  ipd_discharged: "Medoro HMS Inpatient Discharge Summary",
};

/**
 * Queues a patient notification inside an active DB transaction.
 * Email OTP / email delivery via MAIL_PROVIDER is preferred; SMS is used only when SMS_PROVIDER is explicitly set.
 */
export async function queueHmsPatientNotification(
  tx: Tx,
  input: {
    tenantId: string;
    hospitalId: string;
    patientId: string;
    eventType: HmsNotificationEvent;
    message: string;
    email?: string | null;
    phone?: string | null;
  },
) {
  let email = input.email ?? null;
  let phone = input.phone ?? null;
  if (email === null && phone === null) {
    const pat = await tx.patient.findUnique({
      where: { id: input.patientId },
      select: { email: true, phone: true },
    });
    email = pat?.email ?? null;
    phone = pat?.phone ?? null;
  }

  const canEmail = Boolean(email && mailEnabled());
  const canSms = Boolean(phone && process.env.SMS_PROVIDER && smsEnabled());
  const channel = canEmail ? "email" : canSms ? "sms" : email ? "email" : phone ? "sms" : null;
  const recipient = canEmail ? email! : canSms ? phone! : (email ?? phone ?? null);
  if (!channel || !recipient) return null;

  const notif = await tx.hmsNotification.create({
    data: {
      tenantId: input.tenantId,
      hospitalId: input.hospitalId,
      patientId: input.patientId,
      channel,
      recipient,
      eventType: input.eventType,
      message: input.message,
      status: canEmail || canSms ? "queued" : "not_configured",
    },
  });

  if (canEmail || canSms) {
    await enqueueHmsOutboxEvent(tx, {
      tenantId: input.tenantId,
      hospitalId: input.hospitalId,
      aggregateType: "HmsNotification",
      aggregateId: notif.id,
      eventType: "hms.notification.dispatch",
      payload: { notificationId: notif.id, channel, eventType: input.eventType },
    });
  }

  return notif;
}

/**
 * Best-effort delivery of a queued HmsNotification outside the primary DB transaction
 * so transient email/SMS outages never roll back clinical writes.
 */
export async function dispatchHmsNotification(notificationId: string) {
  const n = await db.hmsNotification.findUnique({
    where: { id: notificationId },
    include: { hospital: { select: { name: true } } },
  });
  if (!n || n.status !== "queued") return n;

  try {
    if (n.channel === "email") {
      if (!mailEnabled()) {
        return await db.hmsNotification.update({ where: { id: n.id }, data: { status: "not_configured" } });
      }
      const subject = EVENT_SUBJECT[n.eventType as HmsNotificationEvent] ?? `Medoro HMS Notification · ${n.hospital.name}`;
      await sendMail({
        to: n.recipient,
        subject,
        ...compose(
          {
            greeting: `Hello from ${n.hospital.name},`,
            blocks: [
              { p: n.message },
              { note: "This is an automated clinical communication from Medoro HMS." },
            ],
          },
          subject,
        ),
      });
      return await db.hmsNotification.update({
        where: { id: n.id },
        data: { status: "sent", providerRef: process.env.MAIL_PROVIDER ?? "mail", error: null },
      });
    }

    if (n.channel === "whatsapp") {
      const { sendHmsWhatsAppText } = await import("./whatsapp/automation");
      const res = await sendHmsWhatsAppText(n.tenantId, n.recipient, n.message);
      if (res.status === "not_configured" || res.status === "opted_out") {
        return await db.hmsNotification.update({
          where: { id: n.id },
          data: { status: "not_configured", error: res.status === "opted_out" ? "Patient opted out via STOP." : null },
        });
      }
      return await db.hmsNotification.update({
        where: { id: n.id },
        data: { status: "sent", providerRef: res.providerRef ?? null, error: null },
      });
    }

    if (n.channel === "sms") {
      if (!process.env.SMS_PROVIDER || !smsEnabled()) {
        return await db.hmsNotification.update({ where: { id: n.id }, data: { status: "not_configured" } });
      }
      const providerRef = await sendSms(n.recipient, n.message);
      return await db.hmsNotification.update({
        where: { id: n.id },
        data: { status: "sent", providerRef, error: null },
      });
    }

    return n;
  } catch (e) {
    const msg = e instanceof Error ? e.message.slice(0, 300) : "Delivery failed";
    log.warn("HMS notification delivery failed", { notificationId: n.id, channel: n.channel, msg });
    return await db.hmsNotification.update({
      where: { id: n.id },
      data: { status: "failed", error: msg },
    });
  }
}

export async function dispatchNotificationSafe(notificationId?: string | null) {
  if (!notificationId) return;
  try {
    await dispatchHmsNotification(notificationId);
  } catch (e) {
    log.warn("HMS notification post-commit dispatch error", { notificationId, err: e });
  }
}

export async function listHospitalNotifications(ctx: HmsCtx, hospitalId: string, take = 60) {
  await authorizeHospitalScope(db, ctx, { perm: "hms.command.view", hospitalId });
  return db.hmsNotification.findMany({
    where: { tenantId: ctx.tenantId, hospitalId },
    include: { patient: { select: { uhid: true, fullName: true } } },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(take, 1), 150),
  });
}

export async function flushHospitalNotifications(ctx: HmsCtx, hospitalId: string) {
  await authorizeHospitalScope(db, ctx, { perm: "hms.command.view", hospitalId, write: true });
  const queued = await db.hmsNotification.findMany({
    where: { tenantId: ctx.tenantId, hospitalId, status: "queued", channel: { in: ["email", "sms", "whatsapp"] } },
    select: { id: true },
    take: 50,
  });
  let sent = 0;
  let failed = 0;
  for (const row of queued) {
    const res = await dispatchHmsNotification(row.id);
    if (res?.status === "sent") sent++;
    else if (res?.status === "failed") failed++;
  }
  return { attempted: queued.length, sent, failed };
}
