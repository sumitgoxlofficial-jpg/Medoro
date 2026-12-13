import { db } from "@/server/db";
import { log } from "@/server/log";
import { addDays } from "@/lib/dates";
import { ensureSlots } from "./admin";
import { toRecord, type PharmacyRecord } from "./context";
import { reconcileDispensing } from "./dispense";
import { publishPfEvent, recordOrderEvent } from "./events";
import { hospitalName, receivePrescription } from "./intake";
import { dispatchPfNotification, queuePfNotification, trackingUrl, bookingUrl } from "./notify";
import { issueTokenTx, lockOrder } from "./queue";
import { localMinutes, toMinutes } from "./settings";
import { assertTransition } from "./state";
import { releaseReservations } from "./stock";

/**
 * Outbox dispatcher for PharmaFlow events (wired into hmsOutboxTick). Returns true when the event was handled here.
 * Every branch is idempotent: receivePrescription dedupes on the open order, notifications on their row status.
 */
export async function dispatchPfOutbox(evt: { eventType: string; payloadJson: unknown; tenantId: string; attempts?: number }): Promise<boolean> {
  const payload = (evt.payloadJson ?? {}) as Record<string, unknown>;
  if (evt.eventType === "pharmaflow.notification.dispatch" && typeof payload.notificationId === "string") {
    await dispatchPfNotification(payload as { notificationId: string; channel: string }, evt.attempts ?? 0);
    return true;
  }
  if (evt.eventType === "pharmaflow.PRESCRIPTION_FINALIZED" && typeof payload.prescriptionId === "string") {
    await receivePrescription(payload.prescriptionId);
    return true;
  }
  // Other domain events are informational (analytics, future webhooks); mark them dispatched.
  return evt.eventType.startsWith("pharmaflow.");
}

async function activePharmacies(): Promise<PharmacyRecord[]> {
  return (await db.pfPharmacy.findMany({ where: { active: true } })).map(toRecord);
}

/** Scheduled orders enter the preparation queue `prepLeadMinutes` before their slot (smart preparation scheduling). */
export async function promoteScheduledOrders(p: PharmacyRecord, now = new Date()) {
  const local = localMinutes(now, p.timezone);
  const due = await db.pfOrder.findMany({ where: { pharmacyId: p.id, status: "booked", bookingType: "scheduled", collectionDate: { lte: new Date(`${local.dateIso}T00:00:00.000Z`) } }, select: { id: true, collectionDate: true, collectionStart: true, categoryId: true } });
  let promoted = 0;
  for (const o of due) {
    const isToday = o.collectionDate?.toISOString().slice(0, 10) === local.dateIso;
    if (isToday && o.collectionStart && toMinutes(o.collectionStart) - p.settings.booking.prepLeadMinutes > local.minutes) continue;
    try {
      await db.$transaction(async (tx) => {
        const order = await lockOrder(tx, o.id);
        if (order.status !== "booked") return;
        await issueTokenTx(tx, p, order, order.categoryId, { id: null, name: "Scheduler" }, "scheduled collection entered its preparation window");
      });
      promoted++;
    } catch (e) { log.warn("PharmaFlow: could not promote scheduled order", { orderId: o.id, err: e }); }
  }
  return promoted;
}

/** Booking reminders `reminderMinutesBefore` before the slot. */
export async function sendReminders(p: PharmacyRecord, now = new Date()) {
  const mins = p.settings.notifications.reminderMinutesBefore;
  if (!mins) return 0;
  const local = localMinutes(now, p.timezone);
  const bookings = await db.pfBooking.findMany({ where: { pharmacyId: p.id, status: { in: ["confirmed", "rescheduled"] }, bookingType: "scheduled", reminderSentAt: null, collectionDate: new Date(`${local.dateIso}T00:00:00.000Z`), order: { status: { in: ["booked", "queued"] } } }, include: { slot: true, order: { include: { patient: { select: { id: true, fullName: true, phone: true, email: true } } } } } });
  let sent = 0;
  for (const b of bookings) {
    if (!b.slot || toMinutes(b.slot.startTime) - local.minutes > mins || toMinutes(b.slot.startTime) < local.minutes) continue;
    await db.$transaction(async (tx) => {
      await tx.pfBooking.update({ where: { id: b.id }, data: { reminderSentAt: now } });
      await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: b.orderId, settings: p.settings, event: "booking_reminder", patient: b.order.patient, vars: { hospital: hospitalName(p), pharmacy: p.name, orderNo: b.order.orderNo, time: b.slot!.startTime, date: local.dateIso, link: trackingUrl(b.order.trackingToken) } });
    });
    sent++;
  }
  return sent;
}

/** Ready orders not collected within the grace period become no-shows; their stock reservations are released. */
export async function detectNoShows(p: PharmacyRecord, now = new Date()) {
  const grace = p.settings.booking.noShowGraceMinutes * 60_000;
  const candidates = await db.pfOrder.findMany({ where: { pharmacyId: p.id, status: "ready", readyAt: { lt: new Date(now.getTime() - grace) } }, include: { patient: { select: { id: true, fullName: true, phone: true, email: true } } } });
  let flagged = 0;
  for (const o of candidates) {
    // A scheduled order's grace runs from its slot, not from when it became ready.
    if (o.promisedAt && o.promisedAt.getTime() + grace > now.getTime()) continue;
    await db.$transaction(async (tx) => {
      const order = await lockOrder(tx, o.id);
      if (order.status !== "ready") return;
      assertTransition(order.status, "no_show");
      await releaseReservations(tx, order.id, "no-show", { tenantId: p.tenantId, pharmacyId: p.id });
      await tx.pfOrder.update({ where: { id: order.id }, data: { status: "no_show", noShowAt: now, version: { increment: 1 } } });
      await tx.pfBooking.updateMany({ where: { orderId: order.id, status: { in: ["confirmed", "rescheduled"] } }, data: { status: "no_show" } });
      await tx.pfQueueToken.updateMany({ where: { orderId: order.id, status: { in: ["ready", "called"] } }, data: { status: "skipped" } });
      await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "order", action: "no_show", fromStatus: "ready", toStatus: "no_show", actorName: "Scheduler", note: `not collected within ${p.settings.booking.noShowGraceMinutes} min` });
      await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, event: "ORDER_NO_SHOW" });
      await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, settings: p.settings, event: "no_show", patient: o.patient, vars: { hospital: hospitalName(p), pharmacy: p.name, orderNo: order.orderNo, link: bookingUrl(order.trackingToken) } });
    });
    flagged++;
  }
  return flagged;
}

/** Orders likely to miss their promised time raise one delay alert (staff see it in Exceptions; the patient is told). */
export async function detectDelays(p: PharmacyRecord, now = new Date()) {
  const threshold = p.settings.queue.delayThresholdMinutes * 60_000;
  const late = await db.pfOrder.findMany({ where: { pharmacyId: p.id, status: { in: ["queued", "verifying", "verified", "preparing", "clarification"] }, delayAlertedAt: null, promisedAt: { lt: new Date(now.getTime() - threshold) } }, include: { patient: { select: { id: true, fullName: true, phone: true, email: true } } }, take: 50 });
  for (const o of late) {
    await db.$transaction(async (tx) => {
      const mins = Math.round((now.getTime() - o.promisedAt!.getTime()) / 60_000);
      await tx.pfOrder.update({ where: { id: o.id }, data: { delayAlertedAt: now } });
      await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: o.id, kind: "order", action: "delay_alert", actorName: "Scheduler", note: `${mins} min past promised time` });
      await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: o.id, event: "ORDER_DELAYED", payload: { minutes: mins } });
      await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: o.id, settings: p.settings, event: "order_delayed", patient: o.patient, vars: { hospital: hospitalName(p), pharmacy: p.name, orderNo: o.orderNo, note: `${mins} minutes`, link: trackingUrl(o.trackingToken) } });
    });
  }
  return late.length;
}

/** Unbooked prescriptions whose link expired, and stale stock reservations. */
export async function expireStale(p: PharmacyRecord, now = new Date()) {
  const cutoff = new Date(now.getTime() - p.settings.booking.bookingLinkHours * 3_600_000);
  const stale = await db.pfOrder.findMany({ where: { pharmacyId: p.id, status: "received", createdAt: { lt: cutoff } }, select: { id: true } });
  for (const o of stale) {
    await db.$transaction(async (tx) => {
      const order = await lockOrder(tx, o.id);
      if (order.status !== "received") return;
      await tx.pfOrder.update({ where: { id: order.id }, data: { status: "expired", version: { increment: 1 } } });
      await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "order", action: "expired", fromStatus: "received", toStatus: "expired", actorName: "Scheduler", note: `no booking within ${p.settings.booking.bookingLinkHours} h` });
    });
  }
  const released = await db.pfStockReservation.updateMany({ where: { tenantId: p.tenantId, branchId: p.branchId, status: "active", expiresAt: { lt: now }, order: { status: { in: ["cancelled", "no_show", "expired", "superseded"] } } }, data: { status: "released", releasedAt: now } });
  return { expired: stale.length, released: released.count };
}

/** Prescriptions marked sent_to_pharmacy that never produced an order (integration gap): hand them over again. */
export async function sweepUnreceived(now = new Date()) {
  const rows = await db.prescriptionOrder.findMany({ where: { isSigned: true, status: "sent_to_pharmacy", pharmacyReceivedAt: null, signedAt: { lt: new Date(now.getTime() - 60_000), gt: new Date(now.getTime() - 7 * 86_400_000) }, hospital: { pfPharmacies: { some: { active: true } } } }, select: { id: true }, take: 100 });
  let n = 0;
  for (const r of rows) { try { const res = await receivePrescription(r.id); if (res.order) n++; } catch (e) { log.warn("PharmaFlow sweep: hand-over failed", { prescriptionId: r.id, err: e }); } }
  return n;
}

/** Every minute from the shared scheduler. Each job is isolated so one failure never stops the others. */
export async function pharmaFlowTick(now = new Date(), opts: { daily?: boolean } = {}) {
  const pharmacies = await activePharmacies();
  const out = { pharmacies: pharmacies.length, promoted: 0, reminders: 0, noShows: 0, delays: 0, expired: 0, released: 0, reconciled: 0, swept: 0, slots: 0 };
  for (const p of pharmacies) {
    const run = async (name: string, f: () => Promise<number | { expired: number; released: number }>) => {
      try { const r = await f(); if (typeof r === "number") (out as Record<string, number>)[name] += r; else { out.expired += r.expired; out.released += r.released; } }
      catch (e) { log.error(`PharmaFlow job ${name} failed`, { pharmacyId: p.id, err: e }); }
    };
    await run("promoted", () => promoteScheduledOrders(p, now));
    await run("reminders", () => sendReminders(p, now));
    await run("noShows", () => detectNoShows(p, now));
    await run("delays", () => detectDelays(p, now));
    await run("expired", () => expireStale(p, now));
    if (opts.daily) await run("slots", () => db.$transaction((tx) => ensureSlots(tx, p, localMinutes(now, p.timezone).dateIso, p.settings.booking.horizonDays + 1)));
    if (opts.daily) await run("slots", async () => { const old = addDays(localMinutes(now, p.timezone).dateIso, -30); await db.pfCollectionSlot.deleteMany({ where: { pharmacyId: p.id, booked: 0, slotDate: { lt: new Date(`${old}T00:00:00.000Z`) } } }); return 0; });
  }
  try { out.reconciled = (await reconcileDispensing(now)).fixed; } catch (e) { log.error("PharmaFlow reconciliation failed", { err: e }); }
  try { out.swept = await sweepUnreceived(now); } catch (e) { log.error("PharmaFlow sweep failed", { err: e }); }
  return out;
}
