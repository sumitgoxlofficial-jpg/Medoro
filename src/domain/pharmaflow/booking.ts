import type { HmsCtx } from "@/domain/hms/context";
import { addDays } from "@/lib/dates";
import { UserError } from "@/server/action";
import { db, type Tx } from "@/server/db";
import { nextSeq, pad } from "@/server/sequence";
import { ensureSlots } from "./admin";
import { cancelBookingSchema, patientBookingSchema, rescheduleSchema, staffBookingSchema, walkInSchema } from "./contracts";
import { loadPharmacy, requirePharmacy, toRecord, type PharmacyRecord } from "./context";
import { publishPfEvent, recordOrderEvent } from "./events";
import { hospitalName, receivePrescription } from "./intake";
import { bookingUrl, queuePfNotification, trackingUrl } from "./notify";
import { cancelOrderTx, defaultCategory, issueTokenTx, lockOrder } from "./queue";
import { hoursFor, localMinutes, nowBookingOpen, toMinutes, zonedInstant } from "./settings";
import { assertTransition } from "./state";
import { availabilityFor, classifyAvailability } from "./stock";

type Actor = { id: string | null; name: string | null };
const REBOOKABLE = ["received", "booked", "no_show", "expired"];

export type SlotView = { id: string; date: string; startTime: string; endTime: string; capacity: number; booked: number; remaining: number; open: boolean };

/** Slots of one day, created on demand from the operating hours. Past slots (for today) are not offered. */
export async function slotsFor(client: Tx | typeof db, p: PharmacyRecord, dateIso: string, now = new Date()): Promise<SlotView[]> {
  if (!hoursFor(p.settings, dateIso)) return [];
  if ("$transaction" in client) await client.$transaction((tx) => ensureSlots(tx, p, dateIso, 1));
  else await ensureSlots(client, p, dateIso, 1);
  const rows = await client.pfCollectionSlot.findMany({ where: { pharmacyId: p.id, slotDate: new Date(`${dateIso}T00:00:00.000Z`) }, orderBy: { startTime: "asc" } });
  const local = localMinutes(now, p.timezone);
  return rows
    .filter((s) => dateIso !== local.dateIso || toMinutes(s.startTime) > local.minutes)
    .map((s) => ({ id: s.id, date: dateIso, startTime: s.startTime, endTime: s.endTime, capacity: s.capacity, booked: s.booked, remaining: Math.max(0, s.capacity - s.booked), open: s.status === "open" && s.capacity > s.booked }));
}

/** What a patient (or helpdesk) can choose right now: collect now, later today, tomorrow and further days within the horizon. */
export async function bookingOptions(client: Tx | typeof db, p: PharmacyRecord, now = new Date()) {
  const local = localMinutes(now, p.timezone);
  const nowState = nowBookingOpen(p.settings, now, p.timezone);
  let nowReason = nowState.reason;
  let nowOpen = nowState.open;
  if (nowOpen) {
    const waiting = await client.pfQueueToken.count({ where: { pharmacyId: p.id, queueDate: new Date(`${local.dateIso}T00:00:00.000Z`), status: { in: ["waiting", "called", "in_progress"] } } });
    if (waiting >= p.settings.booking.maxNowQueue) { nowOpen = false; nowReason = "The immediate queue is full right now. Please choose a collection slot."; }
  }
  const days: { date: string; label: "today" | "tomorrow" | "later"; slots: SlotView[] }[] = [];
  for (let d = 0; d < p.settings.booking.horizonDays; d++) {
    const date = addDays(local.dateIso, d);
    const slots = await slotsFor(client, p, date, now);
    days.push({ date, label: d === 0 ? "today" : d === 1 ? "tomorrow" : "later", slots });
  }
  return { now: { open: nowOpen, reason: nowReason ?? null }, days, localDate: local.dateIso };
}

const bookingNoFor = async (tx: Tx, p: PharmacyRecord) => {
  const day = localMinutes(new Date(), p.timezone).dateIso.replace(/-/g, "");
  return `PB-${p.code}-${day}-${pad(await nextSeq(tx, p.tenantId, `PF_BOOK:${p.id}:${day}`), 4)}`;
};

/** Takes one seat in a slot atomically: the UPDATE only succeeds while booked < capacity. */
async function reserveSeat(tx: Tx, slotId: string, p: PharmacyRecord) {
  const rows = await tx.$queryRaw<{ id: string; slotDate: Date; startTime: string; endTime: string }[]>`
    UPDATE "PfCollectionSlot" SET booked = booked + 1
    WHERE id = ${slotId} AND "pharmacyId" = ${p.id} AND status = 'open' AND booked < capacity
    RETURNING id, "slotDate", "startTime", "endTime"`;
  if (!rows.length) {
    const s = await tx.pfCollectionSlot.findFirst({ where: { id: slotId, pharmacyId: p.id } });
    if (!s) throw new UserError("That collection slot does not exist.");
    throw new UserError(`The ${s.startTime} slot just filled up. Please choose another slot.`);
  }
  return rows[0];
}

async function releaseSeat(tx: Tx, slotId: string) {
  await tx.$executeRaw`UPDATE "PfCollectionSlot" SET booked = GREATEST(booked - 1, 0) WHERE id = ${slotId}`;
}

/**
 * Core booking transaction: validates the order can be (re)booked, reserves the slot seat or issues a NOW token,
 * closes any previous booking, records history and queues the confirmation. One call per patient decision.
 */
export async function createBookingTx(
  tx: Tx,
  p: PharmacyRecord,
  orderId: string,
  input: { bookingType: "now" | "scheduled" | "walk_in"; slotId?: string | null; categoryId?: string | null; source: string; actor: Actor; note?: string | null; rescheduleOf?: { id: string; slotId: string | null; count: number } | null },
) {
  const order = await lockOrder(tx, orderId);
  if (order.pharmacyId !== p.id) throw new UserError("Order belongs to another pharmacy.");
  if (!REBOOKABLE.includes(order.status) && !input.rescheduleOf) throw new UserError(`This order is already ${order.status.replace(/_/g, " ")}.`);
  const rx = await tx.prescriptionOrder.findUniqueOrThrow({ where: { id: order.prescriptionId }, select: { status: true, version: true, isSigned: true } });
  if (!rx.isSigned || ["cancelled", "superseded", "dispensed"].includes(rx.status)) throw new UserError("This prescription can no longer be booked for collection.");
  if (rx.version !== order.prescriptionVersion) throw new UserError("The prescription was updated. Please reopen your link to see the current version.");
  const patient = await tx.patient.findUniqueOrThrow({ where: { id: order.patientId }, select: { id: true, fullName: true, phone: true, email: true } });
  const now = new Date();

  if (input.rescheduleOf) {
    await tx.pfBooking.update({ where: { id: input.rescheduleOf.id }, data: { status: "rescheduled" } });
    if (input.rescheduleOf.slotId) await releaseSeat(tx, input.rescheduleOf.slotId);
    await tx.pfQueueToken.updateMany({ where: { orderId: order.id, status: { in: ["waiting", "called"] } }, data: { status: "cancelled" } });
  }

  const bookingNo = await bookingNoFor(tx, p);
  const local = localMinutes(now, p.timezone);
  let collectionDate = local.dateIso;
  let collectionStart: string | null = null;
  let slotId: string | null = null;
  let statusAfter: "booked" | "queued" = "booked";

  if (input.bookingType === "scheduled") {
    if (!input.slotId) throw new UserError("Choose a collection slot.");
    const seat = await reserveSeat(tx, input.slotId, p);
    collectionDate = seat.slotDate.toISOString().slice(0, 10);
    collectionStart = seat.startTime;
    slotId = seat.id;
    const diff = (new Date(`${collectionDate}T00:00:00.000Z`).getTime() - new Date(`${local.dateIso}T00:00:00.000Z`).getTime()) / 86_400_000;
    if (diff < 0 || diff >= p.settings.booking.horizonDays) { await releaseSeat(tx, seat.id); throw new UserError(`Collection can be booked up to ${p.settings.booking.horizonDays} day(s) ahead.`); }
    if (collectionDate === local.dateIso && toMinutes(seat.startTime) <= local.minutes) { await releaseSeat(tx, seat.id); throw new UserError("That slot has already started. Choose a later slot or collect now."); }
  } else {
    const open = nowBookingOpen(p.settings, now, p.timezone);
    if (!open.open && input.bookingType === "now") throw new UserError(open.reason ?? "Immediate collection is not available right now.");
    statusAfter = "queued";
  }

  assertTransition(order.status, statusAfter);
  const cat = input.categoryId ? await tx.pfQueueCategory.findFirst({ where: { id: input.categoryId, pharmacyId: p.id, active: true } }) : await defaultCategory(tx, p.id);
  if (!cat) throw new UserError("Queue category not found.");

  const booking = await tx.pfBooking.create({
    data: {
      tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, patientId: order.patientId, prescriptionId: order.prescriptionId, prescriptionVersion: order.prescriptionVersion,
      bookingNo, bookingType: input.bookingType, collectionDate: new Date(`${collectionDate}T00:00:00.000Z`), slotId, status: "confirmed", source: input.source,
      rescheduledFromId: input.rescheduleOf?.id ?? null, rescheduleCount: input.rescheduleOf ? input.rescheduleOf.count + 1 : 0, createdBy: input.actor.id ?? "patient",
    },
  });

  const promisedAt = collectionStart ? zonedInstant(collectionDate, collectionStart, p.timezone) : null;
  await tx.pfOrder.update({
    where: { id: order.id },
    data: { status: statusAfter === "booked" ? "booked" : order.status, bookingType: input.bookingType, categoryId: cat.id, priorityRank: cat.priorityRank, collectionDate: new Date(`${collectionDate}T00:00:00.000Z`), collectionStart, promisedAt, noShowAt: null, version: { increment: 1 } },
  });
  await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "booking", action: input.rescheduleOf ? "rescheduled" : "booked", fromStatus: order.status, toStatus: statusAfter, actorId: input.actor.id, actorName: input.actor.name, note: `${bookingNo} · ${input.bookingType}${collectionStart ? ` ${collectionDate} ${collectionStart}` : ""} · ${input.source}${input.note ? ` · ${input.note}` : ""}`, meta: { bookingId: booking.id, slotId } });
  await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, event: input.rescheduleOf ? "BOOKING_RESCHEDULED" : "BOOKING_CREATED", payload: { bookingNo, bookingType: input.bookingType, collectionDate, collectionStart } });
  if (slotId) await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, event: "SLOT_RESERVED", payload: { slotId } });

  let token: { tokenNo: string; estimatedWaitMinutes: number } | null = null;
  if (statusAfter === "queued") {
    const fresh = await tx.pfOrder.findUniqueOrThrow({ where: { id: order.id } });
    token = await issueTokenTx(tx, p, fresh, cat.id, input.actor, `${bookingNo} · ${input.bookingType}`);
  }
  await queuePfNotification(tx, {
    tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, settings: p.settings,
    event: input.rescheduleOf ? "booking_rescheduled" : "booking_confirmed", patient,
    vars: { hospital: hospitalName(p), pharmacy: p.name, patient: patient.fullName, orderNo: order.orderNo, date: collectionDate, time: collectionStart ?? (token ? `now · token ${token.tokenNo} (~${token.estimatedWaitMinutes} min)` : "now"), token: token?.tokenNo ?? "", link: trackingUrl(order.trackingToken) },
  });
  return { booking, token, collectionDate, collectionStart };
}

/** Patient confirms booking actions with the last 4 digits of the mobile number on their record (when the pharmacy requires it). */
export function checkPhoneLast4(p: PharmacyRecord, patientPhone: string | null, given?: string) {
  if (!p.settings.booking.requirePhoneLast4) return;
  const digits = (patientPhone ?? "").replace(/\D/g, "");
  if (!digits) return; // nothing on record to check against; the capability link alone is accepted
  if (!given || digits.slice(-4) !== given) throw new UserError("The last 4 digits of your registered mobile number do not match.");
}

async function orderByToken(client: Tx | typeof db, token: string) {
  const o = await client.pfOrder.findUnique({ where: { trackingToken: token }, include: { pharmacy: true, patient: { select: { id: true, fullName: true, phone: true, email: true } }, items: true, prescription: { select: { rxNo: true, version: true, status: true, signedAt: true, doctor: { select: { fullName: true, department: { select: { name: true } } } } } }, bookings: { where: { status: { in: ["confirmed", "rescheduled"] } }, orderBy: { createdAt: "desc" }, take: 1, include: { slot: true } }, tokens: { where: { status: { in: ["waiting", "called", "in_progress", "ready"] } }, take: 1, include: { counter: { select: { name: true, number: true } } } } } });
  if (!o || o.trackingRevokedAt) throw new UserError("This link is not valid any more. Contact the pharmacy helpdesk.");
  return { order: o, pharmacy: toRecord(o.pharmacy) };
}

const mask = (name: string) => { const [a, ...r] = name.trim().split(/\s+/); return r.length ? `${a} ${r[r.length - 1][0]}.` : a; };

/** Everything the patient's booking screen needs, with no PII beyond a masked name. */
export async function patientBookingView(token: string, now = new Date()) {
  const { order, pharmacy } = await orderByToken(db, token);
  const hospital = await db.hospital.findUnique({ where: { id: order.hospitalId }, select: { name: true } });
  const avail = await availabilityFor(db, order.tenantId, pharmacy.branchId, order.items.map((i) => i.medicineId).filter((x): x is string => !!x), order.id);
  const medicines = order.items.map((i) => {
    const a = i.medicineId ? avail.get(i.medicineId) : undefined;
    return { name: i.medicineName, strength: i.strength, qty: i.requestedQty, availability: a ? classifyAvailability(a.free, i.requestedQty) : i.availability };
  });
  const expiresAt = new Date(order.createdAt.getTime() + pharmacy.settings.booking.bookingLinkHours * 3_600_000);
  const options = REBOOKABLE.includes(order.status) ? await bookingOptions(db, pharmacy, now) : null;
  const booking = order.bookings[0] ?? null;
  return {
    orderNo: order.orderNo,
    status: order.status,
    hospitalName: hospital?.name ?? hospitalName(pharmacy),
    pharmacy: { id: pharmacy.id, name: pharmacy.name, location: null as string | null },
    patientName: mask(order.patient.fullName),
    requirePhoneLast4: pharmacy.settings.booking.requirePhoneLast4 && !!order.patient.phone,
    prescription: { ref: order.prescription.rxNo, date: order.prescription.signedAt, doctor: order.prescription.doctor.fullName, department: order.prescription.doctor.department.name, version: order.prescriptionVersion },
    medicines,
    expired: REBOOKABLE.includes(order.status) && now > expiresAt,
    options,
    booking: booking ? { id: booking.id, bookingNo: booking.bookingNo, type: booking.bookingType, date: booking.collectionDate.toISOString().slice(0, 10), time: booking.slot?.startTime ?? null, rescheduleCount: booking.rescheduleCount, canChange: canPatientChange(pharmacy, booking, now) } : null,
    token: order.tokens[0] ? { tokenNo: order.tokens[0].tokenNo, counter: order.tokens[0].counter?.name ?? null } : null,
    trackingToken: token,
    languages: pharmacy.settings.notifications.languages,
  };
}

function canPatientChange(p: PharmacyRecord, b: { bookingType: string; collectionDate: Date; slot: { startTime: string } | null; rescheduleCount: number }, now: Date): { ok: boolean; reason?: string } {
  if (b.bookingType === "now") return { ok: false, reason: "An immediate collection cannot be rescheduled; ask the helpdesk." };
  if (!b.slot) return { ok: true };
  const start = zonedInstant(b.collectionDate.toISOString().slice(0, 10), b.slot.startTime, p.timezone);
  if (start.getTime() - now.getTime() < p.settings.booking.cancelWindowMinutes * 60_000) return { ok: false, reason: `Changes close ${p.settings.booking.cancelWindowMinutes} minutes before the slot.` };
  return { ok: true };
}

/** Patient books from the secure link. */
export async function patientBook(token: string, raw: unknown) {
  const i = patientBookingSchema.parse(raw);
  const { order, pharmacy } = await orderByToken(db, token);
  checkPhoneLast4(pharmacy, order.patient.phone, i.phoneLast4);
  if (!REBOOKABLE.includes(order.status)) throw new UserError("A collection is already booked for this prescription.");
  const expiresAt = new Date(order.createdAt.getTime() + pharmacy.settings.booking.bookingLinkHours * 3_600_000);
  if (new Date() > expiresAt && order.status === "received") throw new UserError("This booking link has expired. Please contact the pharmacy helpdesk.");
  return db.$transaction((tx) => createBookingTx(tx, pharmacy, order.id, { bookingType: i.bookingType, slotId: i.slotId, source: "web", actor: { id: null, name: "Patient" } }));
}

export async function patientReschedule(token: string, raw: unknown) {
  const i = rescheduleSchema.parse(raw);
  const { order, pharmacy } = await orderByToken(db, token);
  checkPhoneLast4(pharmacy, order.patient.phone, i.phoneLast4);
  const b = order.bookings.find((x) => x.id === i.bookingId);
  if (!b) throw new UserError("Booking not found.");
  const can = canPatientChange(pharmacy, b, new Date());
  if (!can.ok) throw new UserError(can.reason!);
  if (b.rescheduleCount >= pharmacy.settings.booking.maxReschedules) throw new UserError("This booking has been rescheduled the maximum number of times. Please contact the helpdesk.");
  if (!["booked", "queued"].includes(order.status)) throw new UserError("This order is already being prepared and cannot be rescheduled.");
  return db.$transaction((tx) => createBookingTx(tx, pharmacy, order.id, { bookingType: i.bookingType, slotId: i.slotId, source: "web", actor: { id: null, name: "Patient" }, note: i.reason, rescheduleOf: { id: b.id, slotId: b.slotId, count: b.rescheduleCount } }));
}

export async function patientCancel(token: string, raw: unknown) {
  const i = cancelBookingSchema.parse(raw);
  const { order, pharmacy } = await orderByToken(db, token);
  checkPhoneLast4(pharmacy, order.patient.phone, i.phoneLast4);
  const b = order.bookings.find((x) => x.id === i.bookingId);
  if (!b) throw new UserError("Booking not found.");
  const can = canPatientChange(pharmacy, b, new Date());
  if (!can.ok && b.bookingType !== "now") throw new UserError(can.reason!);
  if (!["booked", "queued"].includes(order.status)) throw new UserError("Preparation has started; please contact the pharmacy to cancel.");
  // The patient keeps the prescription: the order returns to "received" so they can book again later.
  return db.$transaction(async (tx) => {
    const o = await lockOrder(tx, order.id);
    await tx.pfBooking.update({ where: { id: b.id }, data: { status: "cancelled", cancelReason: i.reason ?? "Cancelled by patient" } });
    if (b.slotId) await releaseSeat(tx, b.slotId);
    await tx.pfQueueToken.updateMany({ where: { orderId: o.id, status: { in: ["waiting", "called", "in_progress"] } }, data: { status: "cancelled" } });
    await tx.pfOrder.update({ where: { id: o.id }, data: { status: "received", bookingType: null, collectionDate: null, collectionStart: null, promisedAt: null, counterId: null, version: { increment: 1 } } });
    await recordOrderEvent(tx, { tenantId: pharmacy.tenantId, pharmacyId: pharmacy.id, orderId: o.id, kind: "booking", action: "cancelled_by_patient", fromStatus: o.status, toStatus: "received", actorName: "Patient", note: i.reason ?? null, meta: { bookingId: b.id } });
    await publishPfEvent(tx, { tenantId: pharmacy.tenantId, hospitalId: pharmacy.hospitalId, pharmacyId: pharmacy.id, orderId: o.id, event: "BOOKING_CANCELLED" });
    await queuePfNotification(tx, { tenantId: pharmacy.tenantId, hospitalId: pharmacy.hospitalId, pharmacyId: pharmacy.id, orderId: o.id, settings: pharmacy.settings, event: "booking_cancelled", patient: order.patient, vars: { hospital: hospitalName(pharmacy), pharmacy: pharmacy.name, orderNo: o.orderNo, link: bookingUrl(o.trackingToken) } });
    return { ok: true };
  });
}

/** Staff books on a patient's behalf (helpdesk, kiosk, phone). */
export async function staffBook(ctx: HmsCtx, raw: unknown) {
  const i = staffBookingSchema.parse(raw);
  const o = await db.pfOrder.findFirst({ where: { id: i.orderId, tenantId: ctx.tenantId } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.helpdesk", { write: true, patientId: o.patientId });
  return db.$transaction((tx) => createBookingTx(tx, p, o.id, { bookingType: i.bookingType, slotId: i.slotId, categoryId: i.categoryId, source: i.source, actor: { id: ctx.userId, name: ctx.userName }, note: i.note }));
}

export async function staffReschedule(ctx: HmsCtx, raw: unknown) {
  const i = rescheduleSchema.parse(raw);
  const b = await db.pfBooking.findFirst({ where: { id: i.bookingId, tenantId: ctx.tenantId }, include: { order: true } });
  if (!b || !["confirmed", "rescheduled"].includes(b.status)) throw new UserError("Active booking not found.");
  const p = await requirePharmacy(db, ctx, b.pharmacyId, "hms.pharmaflow.helpdesk", { write: true, patientId: b.patientId });
  if (!["booked", "queued", "no_show"].includes(b.order.status)) throw new UserError("Preparation has started; this order cannot be rescheduled.");
  return db.$transaction(async (tx) => {
    if (b.order.status === "no_show") await tx.pfOrder.update({ where: { id: b.orderId }, data: { status: "booked", noShowAt: null } });
    return createBookingTx(tx, p, b.orderId, { bookingType: i.bookingType, slotId: i.slotId, source: "helpdesk", actor: { id: ctx.userId, name: ctx.userName }, note: i.reason, rescheduleOf: { id: b.id, slotId: b.slotId, count: b.rescheduleCount } });
  });
}

/** Helpdesk cancels a booking but keeps the prescription open for rebooking (order returns to "received"). */
export async function staffCancelBooking(ctx: HmsCtx, bookingId: string, reason: string) {
  const b = await db.pfBooking.findFirst({ where: { id: bookingId, tenantId: ctx.tenantId }, include: { order: true } });
  if (!b || !["confirmed", "rescheduled"].includes(b.status)) throw new UserError("Active booking not found.");
  const p = await requirePharmacy(db, ctx, b.pharmacyId, "hms.pharmaflow.helpdesk", { write: true, patientId: b.patientId });
  if (!["booked", "queued"].includes(b.order.status)) throw new UserError("Preparation has started; cancel the order instead.");
  if (!reason.trim()) throw new UserError("Give a reason.");
  return db.$transaction(async (tx) => {
    const o = await lockOrder(tx, b.orderId);
    await tx.pfBooking.update({ where: { id: b.id }, data: { status: "cancelled", cancelReason: reason } });
    if (b.slotId) await releaseSeat(tx, b.slotId);
    await tx.pfQueueToken.updateMany({ where: { orderId: o.id, status: { in: ["waiting", "called", "in_progress"] } }, data: { status: "cancelled" } });
    await tx.pfOrder.update({ where: { id: o.id }, data: { status: "received", bookingType: null, collectionDate: null, collectionStart: null, promisedAt: null, counterId: null, version: { increment: 1 } } });
    await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: o.id, kind: "booking", action: "cancelled_by_staff", fromStatus: o.status, toStatus: "received", actorId: ctx.userId, actorName: ctx.userName, note: reason, meta: { bookingId: b.id } });
    await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: o.id, event: "BOOKING_CANCELLED" });
    const patient = await tx.patient.findUniqueOrThrow({ where: { id: o.patientId }, select: { id: true, fullName: true, phone: true, email: true } });
    await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: o.id, settings: p.settings, event: "booking_cancelled", patient, vars: { hospital: hospitalName(p), pharmacy: p.name, orderNo: o.orderNo, link: bookingUrl(o.trackingToken) } });
    return { ok: true };
  });
}

export async function staffCancelOrder(ctx: HmsCtx, orderId: string, reason: string) {
  const o = await db.pfOrder.findFirst({ where: { id: orderId, tenantId: ctx.tenantId } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.helpdesk", { write: true, patientId: o.patientId });
  if (["preparing", "ready", "arrived", "partially_dispensed"].includes(o.status) && !ctx.hmsPerms.has("hms.pharmaflow.override")) throw new UserError("Cancelling a prepared order needs the override permission.");
  if (!reason.trim()) throw new UserError("Give a reason.");
  return db.$transaction(async (tx) => { const locked = await lockOrder(tx, o.id); await cancelOrderTx(tx, p, locked, reason, { id: ctx.userId, name: ctx.userName }); return { ok: true }; });
}

/**
 * Walk-in at the helpdesk / kiosk: the patient has a finalised prescription but no booking. Creates the pharmacy order
 * if the hand-over has not happened yet, then books an immediate collection. A kiosk cannot create a prescription.
 */
export async function walkIn(ctx: HmsCtx, raw: unknown) {
  const i = walkInSchema.parse(raw);
  const p = await requirePharmacy(db, ctx, i.pharmacyId, "hms.pharmaflow.helpdesk", { write: true });
  const rx = await db.prescriptionOrder.findFirst({ where: { id: i.prescriptionId, tenantId: ctx.tenantId, hospitalId: p.hospitalId } });
  if (!rx) throw new UserError("Prescription not found in this hospital.");
  if (!rx.isSigned || rx.status === "draft") throw new UserError("Only a finalised (signed) prescription can be booked. Ask the doctor to sign it.");
  let order = await db.pfOrder.findFirst({ where: { prescriptionId: rx.id, status: { in: REBOOKABLE } } });
  if (!order) {
    const r = await receivePrescription(rx.id, { pharmacyCode: p.code });
    if (!r.order) throw new UserError(r.skipped === "fully_dispensed" ? "This prescription has already been fully dispensed." : r.skipped === "no_pharmacy" ? "No active PharmaFlow pharmacy is configured for this hospital." : "This prescription is already in progress at the pharmacy.");
    if (!REBOOKABLE.includes(r.order.status)) throw new UserError(`This prescription already has an active order (${r.order.status.replace(/_/g, " ")}).`);
    order = r.order;
  }
  const o = order;
  return db.$transaction((tx) => createBookingTx(tx, p, o.id, { bookingType: "walk_in", categoryId: i.categoryId, source: "kiosk", actor: { id: ctx.userId, name: ctx.userName }, note: i.note }));
}

export { loadPharmacy };
