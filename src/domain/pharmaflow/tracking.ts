import { UserError } from "@/server/action";
import { db } from "@/server/db";
import { toRecord } from "./context";
import { queuePosition } from "./queue";
import { PATIENT_STATUS_TEXT, type OrderStatus } from "./state";

const mask = (name: string) => { const [a, ...r] = name.trim().split(/\s+/); return r.length ? `${a} ${r[r.length - 1][0]}.` : a; };

/**
 * The patient's live view of one order, keyed only by the unguessable tracking token. Carries no UHID, phone or
 * address; the name is masked. Everything else (token, counter, status, queue position, bill) is the patient's own order.
 */
export async function trackingView(token: string) {
  const o = await db.pfOrder.findUnique({
    where: { trackingToken: token },
    include: {
      pharmacy: true,
      hospital: { select: { name: true } },
      patient: { select: { fullName: true } },
      items: { select: { medicineName: true, strength: true, requestedQty: true, verifiedQty: true, preparedQty: true, dispensedQty: true, status: true, availability: true, shortageNote: true, unit: true } },
      tokens: { where: { status: { in: ["waiting", "called", "in_progress", "ready", "served"] } }, orderBy: { createdAt: "desc" }, take: 1, include: { counter: { select: { name: true, number: true } }, category: { select: { name: true } } } },
      bookings: { where: { status: { in: ["confirmed", "rescheduled", "completed"] } }, orderBy: { createdAt: "desc" }, take: 1, include: { slot: true } },
      invoice: { select: { invoiceNo: true, netPaise: true, paidPaise: true, duePaise: true, status: true } },
      events: { where: { kind: { in: ["order", "booking", "queue", "payment"] } }, orderBy: { at: "asc" }, select: { action: true, toStatus: true, at: true } },
    },
  });
  if (!o || o.trackingRevokedAt) throw new UserError("This tracking link is not valid any more.");
  const p = toRecord(o.pharmacy);
  const token0 = o.tokens[0] ?? null;
  const position = token0 ? await queuePosition(db, token0) : 0;
  const openCounters = await db.pfCounter.count({ where: { pharmacyId: p.id, status: "open", active: true } });
  const avgSec = p.settings.queue.defaultServiceMinutes * 60;
  const booking = o.bookings[0] ?? null;
  const status = o.status as OrderStatus;
  return {
    orderNo: o.orderNo,
    status,
    statusText: PATIENT_STATUS_TEXT[status] ?? status,
    paymentStatus: o.paymentStatus,
    fulfilment: o.fulfilment,
    hospitalName: o.hospital.name,
    pharmacy: { id: p.id, name: p.name, location: o.pharmacy.location },
    patientName: mask(o.patient.fullName),
    token: token0 ? { tokenNo: token0.tokenNo, status: token0.status, category: token0.category.name, counter: token0.counter ? { name: token0.counter.name, number: token0.counter.number } : null, position, estimatedWaitMinutes: ["waiting", "called", "in_progress"].includes(token0.status) ? Math.ceil(((position + 1) * avgSec) / Math.max(1, openCounters) / 60) : 0 } : null,
    booking: booking ? { type: booking.bookingType, date: booking.collectionDate.toISOString().slice(0, 10), time: booking.slot?.startTime ?? null, status: booking.status } : null,
    collection: { date: o.collectionDate ? o.collectionDate.toISOString().slice(0, 10) : null, time: o.collectionStart, promisedAt: o.promisedAt },
    medicines: o.items.map((i) => ({ name: i.medicineName, strength: i.strength, qty: i.verifiedQty ?? i.requestedQty, unit: i.unit, availability: i.status === "withheld" ? "withheld" : i.status === "short" ? "partial" : i.availability, dispensedQty: i.dispensedQty, note: i.shortageNote })),
    bill: o.invoice ? { invoiceNo: o.invoice.invoiceNo, totalPaise: Number(o.invoice.netPaise), paidPaise: Number(o.invoice.paidPaise), duePaise: Number(o.invoice.duePaise), status: o.invoice.status, canPayOnline: p.settings.payment.allowOnline && Number(o.invoice.duePaise) > 0 && !!process.env.RAZORPAY_KEY_ID } : null,
    timeline: o.events.map((e) => ({ action: e.action, status: e.toStatus, at: e.at })),
    instructions: p.settings.display.instructions,
    canBook: ["received", "no_show", "expired"].includes(o.status),
    canChange: ["booked"].includes(o.status) && booking?.bookingType === "scheduled",
    bookingToken: token,
    updatedAt: o.updatedAt,
  };
}

/** Which Postgres change tables a tracking stream should react to. */
export const TRACKING_TABLES = new Set(["PfOrder", "PfQueueToken", "PfBooking", "PfOrderItem", "PfCounter"]);
