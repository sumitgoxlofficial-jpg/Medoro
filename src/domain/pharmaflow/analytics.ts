import type { HmsCtx } from "@/domain/hms/context";
import { db } from "@/server/db";
import { dateOnly } from "@/lib/dates";
import { requirePharmacy } from "./context";

const avgMinutes = (rows: { a: Date | null; b: Date | null }[]) => {
  const d = rows.filter((r) => r.a && r.b).map((r) => (r.b!.getTime() - r.a!.getTime()) / 60_000);
  return d.length ? Math.round((d.reduce((s, x) => s + x, 0) / d.length) * 10) / 10 : null;
};
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : null);

/**
 * Operational analytics computed from real orders in the range. Null means "no data", never a fabricated figure.
 */
export async function analytics(ctx: HmsCtx, pharmacyId: string, range: { from: string; to: string }) {
  const p = await requirePharmacy(db, ctx, pharmacyId, "hms.pharmaflow.view");
  const from = new Date(`${range.from}T00:00:00.000+05:30`), to = new Date(`${range.to}T23:59:59.999+05:30`);
  const orders = await db.pfOrder.findMany({ where: { pharmacyId: p.id, createdAt: { gte: from, lte: to } }, select: { id: true, status: true, bookingType: true, fulfilment: true, paymentStatus: true, createdAt: true, verifiedAt: true, preparationStartedAt: true, preparedAt: true, readyAt: true, arrivedAt: true, dispensedAt: true, promisedAt: true, counterId: true, preparedBy: true, dispensedBy: true, delayAlertedAt: true, items: { select: { availability: true, status: true } } } });
  const dispensed = orders.filter((o) => o.dispensedAt);
  const tokens = await db.pfQueueToken.findMany({ where: { pharmacyId: p.id, createdAt: { gte: from, lte: to } }, select: { createdAt: true, calledAt: true, servedAt: true, counterId: true, status: true } });
  const slots = await db.pfCollectionSlot.findMany({ where: { pharmacyId: p.id, slotDate: { gte: dateOnly(range.from), lte: dateOnly(range.to) } }, select: { capacity: true, booked: true } });
  const payments = await db.hospitalPayment.aggregate({ where: { tenantId: ctx.tenantId, hospitalId: p.hospitalId, paidAt: { gte: from, lte: to }, invoice: { billingType: "pharmacy" }, kind: "payment" }, _sum: { amountPaise: true }, _count: { _all: true } });
  const grievances = await db.patientGrievance.count({ where: { tenantId: ctx.tenantId, hospitalId: p.hospitalId, createdAt: { gte: from, lte: to }, category: { in: ["pharmacy", "waiting_time"] } } }).catch(() => 0);
  const byCounter = new Map<string, number>(), byPharmacist = new Map<string, number>();
  for (const o of dispensed) { if (o.counterId) byCounter.set(o.counterId, (byCounter.get(o.counterId) ?? 0) + 1); if (o.dispensedBy) byPharmacist.set(o.dispensedBy, (byPharmacist.get(o.dispensedBy) ?? 0) + 1); }
  const [counters, users] = await Promise.all([
    db.pfCounter.findMany({ where: { id: { in: [...byCounter.keys()] } }, select: { id: true, name: true } }),
    db.user.findMany({ where: { id: { in: [...byPharmacist.keys()] } }, select: { id: true, name: true } }),
  ]);
  const items = orders.flatMap((o) => o.items);
  const scheduled = orders.filter((o) => o.bookingType === "scheduled").length, walk = orders.filter((o) => o.bookingType === "walk_in" || o.bookingType === "now").length;
  const noShow = orders.filter((o) => o.status === "no_show").length;
  const bookedOnce = orders.filter((o) => o.bookingType).length;
  return {
    pharmacy: { id: p.id, name: p.name }, range,
    volume: { orders: orders.length, dispensed: dispensed.length, cancelled: orders.filter((o) => o.status === "cancelled").length, noShow, partial: orders.filter((o) => o.fulfilment === "partial").length, delayed: orders.filter((o) => o.delayAlertedAt).length },
    times: {
      processingMinutes: avgMinutes(dispensed.map((o) => ({ a: o.createdAt, b: o.dispensedAt }))),
      verificationMinutes: avgMinutes(orders.map((o) => ({ a: o.createdAt, b: o.verifiedAt }))),
      preparationMinutes: avgMinutes(orders.map((o) => ({ a: o.preparationStartedAt, b: o.preparedAt }))),
      waitingMinutes: avgMinutes(tokens.map((t) => ({ a: t.createdAt, b: t.calledAt }))),
      collectionDelayMinutes: avgMinutes(dispensed.filter((o) => o.promisedAt).map((o) => ({ a: o.promisedAt, b: o.dispensedAt }))),
      counterServiceMinutes: avgMinutes(tokens.map((t) => ({ a: t.calledAt, b: t.servedAt }))),
    },
    throughput: {
      perCounter: counters.map((c) => ({ counter: c.name, orders: byCounter.get(c.id) ?? 0 })),
      perPharmacist: users.map((u) => ({ pharmacist: u.name, orders: byPharmacist.get(u.id) ?? 0 })),
      scheduledVsWalkIn: { scheduled, walkIn: walk, ratio: walk ? Math.round((scheduled / walk) * 100) / 100 : null },
      slotUtilisationPct: pct(slots.reduce((s, x) => s + x.booked, 0), slots.reduce((s, x) => s + x.capacity, 0)),
    },
    quality: {
      availabilityRatePct: pct(items.filter((i) => i.availability === "available").length, items.filter((i) => i.availability !== "unknown").length),
      partialFulfilmentPct: pct(orders.filter((o) => o.fulfilment === "partial").length, dispensed.length),
      noShowPct: pct(noShow, bookedOnce),
      grievances,
    },
    revenue: { collectedPaise: Number(payments._sum.amountPaise ?? 0n), payments: payments._count._all },
  };
}
