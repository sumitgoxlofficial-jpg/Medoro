import { Prisma } from "@prisma/client";
import type { HmsCtx } from "@/domain/hms/context";
import { todayISO } from "@/lib/dates";
import { UserError } from "@/server/action";
import { db, type Tx } from "@/server/db";
import { nextSeq, pad } from "@/server/sequence";
import { queueActionSchema } from "./contracts";
import { requirePharmacy, type PharmacyRecord } from "./context";
import { publishPfEvent, recordOrderEvent } from "./events";
import { hospitalName } from "./intake";
import { queuePfNotification, trackingUrl } from "./notify";
import { localMinutes } from "./settings";
import { assertTokenTransition, assertTransition, type OrderStatus } from "./state";
import { releaseReservations } from "./stock";

type Actor = { id: string | null; name: string | null };
const ACTIVE_TOKEN = ["waiting", "called", "in_progress", "ready"] as const;

export const tokenLabel = (prefix: string, seq: number) => `${prefix}-${pad(seq, 3)}`;

/** Locks an order row for the rest of the transaction. */
export async function lockOrder(tx: Tx, orderId: string) {
  await tx.$queryRaw`SELECT id FROM "PfOrder" WHERE id = ${orderId} FOR UPDATE`;
  const o = await tx.pfOrder.findUnique({ where: { id: orderId } });
  if (!o) throw new UserError("Order not found.");
  return o;
}

export async function defaultCategory(client: Tx | typeof db, pharmacyId: string) {
  const c = (await client.pfQueueCategory.findFirst({ where: { pharmacyId, active: true, isDefault: true } })) ?? (await client.pfQueueCategory.findFirst({ where: { pharmacyId, active: true }, orderBy: { priorityRank: "desc" } }));
  if (!c) throw new UserError("This pharmacy has no queue categories. Configure one in PharmaFlow admin.");
  return c;
}

/**
 * Picks the most suitable open counter for a category: serves the category, has room under its maximum workload,
 * and has the least expected work ahead (open tokens × its measured service time). Returns null when no counter
 * is open; the token then waits unassigned and the first counter to call next takes it.
 */
export async function chooseCounter(tx: Tx, pharmacyId: string, categoryId: string, queueDate: Date): Promise<string | null> {
  const counters = await tx.pfCounter.findMany({ where: { pharmacyId, active: true, status: "open" } });
  const eligible = counters.filter((c) => c.categoryIds.length === 0 || c.categoryIds.includes(categoryId));
  if (!eligible.length) return null;
  const load = await tx.pfQueueToken.groupBy({ by: ["counterId"], where: { pharmacyId, queueDate, counterId: { in: eligible.map((c) => c.id) }, status: { in: [...ACTIVE_TOKEN] } }, _count: { _all: true } });
  let best: { id: string; score: number } | null = null;
  for (const c of eligible) {
    const n = load.find((l) => l.counterId === c.id)?._count._all ?? 0;
    if (n >= c.maxWorkload) continue;
    const score = n * c.avgServiceSec;
    if (!best || score < best.score) best = { id: c.id, score };
  }
  return best?.id ?? null;
}

async function estimateWait(tx: Tx, p: PharmacyRecord, categoryRank: number, queueDate: Date): Promise<number> {
  const [ahead, counters] = await Promise.all([
    tx.pfQueueToken.count({ where: { pharmacyId: p.id, queueDate, status: { in: ["waiting", "called", "in_progress"] }, priorityRank: { lte: categoryRank } } }),
    tx.pfCounter.findMany({ where: { pharmacyId: p.id, active: true, status: "open" }, select: { avgServiceSec: true } }),
  ]);
  const perOrderSec = counters.length ? counters.reduce((s, c) => s + c.avgServiceSec, 0) / counters.length : p.settings.queue.defaultServiceMinutes * 60;
  const lanes = Math.max(1, counters.length);
  return Math.ceil(((ahead + 1) * perOrderSec) / lanes / 60);
}

/**
 * Issues the next token of a category for today, atomically (Sequence row lock), assigns a counter and moves the order
 * into the live queue. Used by "collect now", walk-ins and the job that promotes scheduled orders into their window.
 */
export async function issueTokenTx(tx: Tx, p: PharmacyRecord, order: { id: string; status: string; priorityRank: number }, categoryId: string | null, actor: Actor, note?: string) {
  const dateIso = localMinutes(new Date(), p.timezone).dateIso;
  const queueDate = new Date(`${dateIso}T00:00:00.000Z`);
  const cat = categoryId ? await tx.pfQueueCategory.findFirst({ where: { id: categoryId, pharmacyId: p.id, active: true } }) : await defaultCategory(tx, p.id);
  if (!cat) throw new UserError("Queue category not found.");
  const existing = await tx.pfQueueToken.findFirst({ where: { orderId: order.id, status: { in: [...ACTIVE_TOKEN] } } });
  if (existing) return existing;
  assertTransition(order.status, "queued");
  const seq = await nextSeq(tx, p.tenantId, `PF_TOK:${p.id}:${cat.id}:${dateIso}`);
  const counterId = p.settings.queue.autoAssignCounter ? await chooseCounter(tx, p.id, cat.id, queueDate) : null;
  const wait = await estimateWait(tx, p, cat.priorityRank, queueDate);
  const token = await tx.pfQueueToken.create({
    data: { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, categoryId: cat.id, counterId, queueDate, tokenSeq: seq, tokenNo: tokenLabel(cat.tokenPrefix, seq), priorityRank: cat.priorityRank, status: "waiting", estimatedWaitMinutes: wait },
  });
  await tx.pfOrder.update({ where: { id: order.id }, data: { status: "queued", categoryId: cat.id, counterId, priorityRank: cat.priorityRank, promisedAt: new Date(Date.now() + wait * 60_000), version: { increment: 1 } } });
  await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "queue", action: "token_issued", fromStatus: order.status, toStatus: "queued", actorId: actor.id, actorName: actor.name, note: note ?? `${token.tokenNo}${counterId ? " · counter assigned" : ""}`, meta: { tokenId: token.id, tokenNo: token.tokenNo, counterId, estimatedWaitMinutes: wait } });
  await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, event: "QUEUE_TOKEN_ISSUED", payload: { tokenNo: token.tokenNo, counterId } });
  return token;
}

async function counterFor(tx: Tx, p: PharmacyRecord, ctx: HmsCtx, counterId?: string) {
  if (!counterId) throw new UserError("Choose a counter.");
  const c = await tx.pfCounter.findFirst({ where: { id: counterId, pharmacyId: p.id, active: true } });
  if (!c) throw new UserError("Counter not found.");
  if (c.status !== "open") throw new UserError(`Counter ${c.name} is ${c.status}. Open it before calling tokens.`);
  if (c.assignedUserId && c.assignedUserId !== ctx.userId && !ctx.hmsPerms.has("hms.pharmaflow.override")) throw new UserError(`Counter ${c.name} is assigned to another pharmacist.`);
  return c;
}

/**
 * Counter operations. Every action re-reads the current token/order state under a lock and validates the transition,
 * so a stale screen can never, for example, mark an order dispensed. Dispensing itself is never a queue action.
 */
export async function queueAction(ctx: HmsCtx, raw: unknown) {
  const i = queueActionSchema.parse(raw);
  const p = await requirePharmacy(db, ctx, i.pharmacyId, "hms.pharmaflow.operate", { write: true });
  const actor = { id: ctx.userId, name: ctx.userName };
  const dateIso = localMinutes(new Date(), p.timezone).dateIso;
  const queueDate = new Date(`${dateIso}T00:00:00.000Z`);

  return db.$transaction(async (tx) => {
    if (i.action === "call_next" || i.action === "call_collection") {
      const counter = await counterFor(tx, p, ctx, i.counterId);
      const wantStatus = i.action === "call_next" ? "waiting" : "ready";
      // Oldest, highest-priority token this counter may serve; SKIP LOCKED keeps two counters from calling the same one.
      const catFilter = counter.categoryIds.length ? Prisma.sql`AND "categoryId" IN (${Prisma.join(counter.categoryIds)})` : Prisma.empty;
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT t.id FROM "PfQueueToken" t JOIN "PfOrder" o ON o.id = t."orderId"
        WHERE t."pharmacyId" = ${p.id} AND t."queueDate" = ${queueDate} AND t.status = ${wantStatus}
          AND (t."counterId" IS NULL OR t."counterId" = ${counter.id}) ${catFilter}
          AND o.status IN (${Prisma.join(i.action === "call_next" ? ["queued"] : ["ready"])})
        ORDER BY t."priorityRank" ASC, t."tokenSeq" ASC FOR UPDATE OF t SKIP LOCKED LIMIT 1`;
      if (!rows.length) return { called: null as null | { tokenNo: string; orderId: string } };
      const token = await tx.pfQueueToken.findUniqueOrThrow({ where: { id: rows[0].id }, include: { order: { include: { patient: { select: { id: true, fullName: true, phone: true, email: true } } } } } });
      const order = token.order;
      if (i.action === "call_next") {
        assertTokenTransition(token.status, "in_progress");
        assertTransition(order.status, "verifying");
        await tx.pfQueueToken.update({ where: { id: token.id }, data: { status: "in_progress", counterId: counter.id, calledAt: new Date(), callCount: { increment: 1 } } });
        await tx.pfOrder.update({ where: { id: order.id }, data: { status: "verifying", counterId: counter.id, version: { increment: 1 } } });
        await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "queue", action: "call_next", fromStatus: order.status, toStatus: "verifying", actorId: actor.id, actorName: actor.name, note: `${token.tokenNo} → ${counter.name}` });
      } else {
        assertTokenTransition(token.status, "called");
        await tx.pfQueueToken.update({ where: { id: token.id }, data: { status: "called", counterId: counter.id, calledAt: new Date(), callCount: { increment: 1 } } });
        await tx.pfOrder.update({ where: { id: order.id }, data: { counterId: counter.id, version: { increment: 1 } } });
        await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "queue", action: "call_collection", actorId: actor.id, actorName: actor.name, note: `${token.tokenNo} called to ${counter.name}` });
        await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, settings: p.settings, event: "counter_assigned", patient: order.patient, vars: { hospital: hospitalName(p), pharmacy: p.name, token: token.tokenNo, counter: counter.name, orderNo: order.orderNo, link: trackingUrl(order.trackingToken) } });
      }
      return { called: { tokenNo: token.tokenNo, orderId: order.id } };
    }

    if (!i.tokenId) throw new UserError("Choose a token.");
    const token = await tx.pfQueueToken.findFirst({ where: { id: i.tokenId, pharmacyId: p.id }, include: { order: { include: { patient: { select: { id: true, fullName: true, phone: true, email: true } } } } } });
    if (!token) throw new UserError("Token not found.");
    const order = await lockOrder(tx, token.orderId);
    if (i.expectedVersion !== undefined && i.expectedVersion !== order.version) throw new UserError("This order changed on another screen. Refresh and try again.");
    const base = { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, actorId: actor.id, actorName: actor.name };

    switch (i.action) {
      case "recall": {
        if (!["called", "ready"].includes(token.status)) throw new UserError("Only a called or ready token can be recalled.");
        await tx.pfQueueToken.update({ where: { id: token.id }, data: { status: "called", calledAt: new Date(), callCount: { increment: 1 } } });
        await recordOrderEvent(tx, { ...base, kind: "queue", action: "recall", note: token.tokenNo });
        return { ok: true };
      }
      case "arrived": {
        if (order.status !== "ready") throw new UserError("The order must be ready before the patient is marked arrived.");
        assertTransition(order.status, "arrived");
        await tx.pfOrder.update({ where: { id: order.id }, data: { status: "arrived", arrivedAt: new Date(), counterId: token.counterId ?? order.counterId, version: { increment: 1 } } });
        if (token.status !== "called") await tx.pfQueueToken.update({ where: { id: token.id }, data: { status: "called", calledAt: token.calledAt ?? new Date() } });
        await recordOrderEvent(tx, { ...base, kind: "queue", action: "arrived", fromStatus: "ready", toStatus: "arrived", note: i.note ?? null });
        await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, event: "PATIENT_ARRIVED" });
        return { ok: true };
      }
      case "skip": {
        assertTokenTransition(token.status, "skipped");
        await tx.pfQueueToken.update({ where: { id: token.id }, data: { status: "skipped" } });
        if (order.status === "verifying") await tx.pfOrder.update({ where: { id: order.id }, data: { status: "queued", version: { increment: 1 } } });
        await recordOrderEvent(tx, { ...base, kind: "queue", action: "skip", note: i.note ?? token.tokenNo });
        return { ok: true };
      }
      case "requeue": {
        const back = order.status === "ready" || order.status === "arrived" ? "ready" : "waiting";
        assertTokenTransition(token.status, back);
        await tx.pfQueueToken.update({ where: { id: token.id }, data: { status: back, estimatedWaitMinutes: await estimateWait(tx, p, token.priorityRank, queueDate) } });
        if (order.status === "arrived") await tx.pfOrder.update({ where: { id: order.id }, data: { status: "ready", arrivedAt: null, version: { increment: 1 } } });
        else if (order.status === "verifying") await tx.pfOrder.update({ where: { id: order.id }, data: { status: "queued", version: { increment: 1 } } });
        else if (order.status === "no_show") { assertTransition("no_show", "queued"); await tx.pfOrder.update({ where: { id: order.id }, data: { status: "queued", noShowAt: null, version: { increment: 1 } } }); }
        await recordOrderEvent(tx, { ...base, kind: "queue", action: "requeue", note: i.note ?? token.tokenNo });
        return { ok: true };
      }
      case "reassign": {
        if (!ctx.hmsPerms.has("hms.pharmaflow.override") && !ctx.hmsPerms.has("hms.pharmaflow.manage")) throw new UserError("Reassigning a token needs the pharmacy manager (override) permission.");
        if (!i.targetCounterId) throw new UserError("Choose the counter to move this token to.");
        const target = await tx.pfCounter.findFirst({ where: { id: i.targetCounterId, pharmacyId: p.id, active: true } });
        if (!target || target.status === "closed") throw new UserError("Target counter is closed or missing.");
        await tx.pfQueueToken.update({ where: { id: token.id }, data: { counterId: target.id } });
        await tx.pfOrder.update({ where: { id: order.id }, data: { counterId: target.id, version: { increment: 1 } } });
        await recordOrderEvent(tx, { ...base, kind: "queue", action: "reassign", note: `${token.tokenNo} → ${target.name}${i.note ? ` · ${i.note}` : ""}` });
        if (order.status === "ready" || order.status === "arrived") {
          await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, settings: p.settings, event: "counter_assigned", patient: token.order.patient, vars: { hospital: hospitalName(p), pharmacy: p.name, token: token.tokenNo, counter: target.name, orderNo: order.orderNo, link: trackingUrl(order.trackingToken) } });
        }
        return { ok: true };
      }
      case "cancel": {
        if (!i.note?.trim()) throw new UserError("Give a reason for cancelling this order.");
        if (["ready", "arrived", "preparing", "partially_dispensed"].includes(order.status) && !ctx.hmsPerms.has("hms.pharmaflow.override")) throw new UserError("Cancelling a prepared order needs the override permission.");
        await cancelOrderTx(tx, p, order, i.note, actor);
        return { ok: true };
      }
    }
    throw new UserError("Unknown queue action.");
  });
}

/** Cancels an order (staff or patient): closes bookings and tokens, frees the slot seat and releases stock reservations. */
export async function cancelOrderTx(tx: Tx, p: PharmacyRecord, order: { id: string; status: string; orderNo: string; trackingToken: string; patientId: string }, reason: string, actor: Actor, notify = true) {
  assertTransition(order.status, "cancelled");
  await releaseReservations(tx, order.id, reason, { tenantId: p.tenantId, pharmacyId: p.id, actorId: actor.id, actorName: actor.name });
  const bookings = await tx.pfBooking.findMany({ where: { orderId: order.id, status: { in: ["confirmed", "rescheduled"] } } });
  for (const b of bookings) {
    await tx.pfBooking.update({ where: { id: b.id }, data: { status: "cancelled", cancelReason: reason } });
    if (b.slotId) await tx.$executeRaw`UPDATE "PfCollectionSlot" SET booked = GREATEST(booked - 1, 0) WHERE id = ${b.slotId}`;
  }
  await tx.pfQueueToken.updateMany({ where: { orderId: order.id, status: { in: [...ACTIVE_TOKEN] } }, data: { status: "cancelled" } });
  await tx.pfOrder.update({ where: { id: order.id }, data: { status: "cancelled", cancelledAt: new Date(), cancelReason: reason, version: { increment: 1 } } });
  await tx.prescriptionOrder.updateMany({ where: { pfOrders: { some: { id: order.id } }, status: { notIn: ["dispensed", "partially_dispensed", "cancelled", "superseded"] } }, data: { status: "sent_to_pharmacy" } });
  await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "order", action: "cancelled", fromStatus: order.status, toStatus: "cancelled", actorId: actor.id, actorName: actor.name, note: reason });
  await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, event: "ORDER_CANCELLED", payload: { reason } });
  if (notify) {
    const patient = await tx.patient.findUniqueOrThrow({ where: { id: order.patientId }, select: { id: true, fullName: true, phone: true, email: true } });
    await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, settings: p.settings, event: "booking_cancelled", patient, vars: { hospital: hospitalName(p), pharmacy: p.name, orderNo: order.orderNo, link: trackingUrl(order.trackingToken) } });
  }
}

/** Live queue position of an order's active token: how many active tokens of equal or higher priority are ahead today. */
export async function queuePosition(client: Tx | typeof db, token: { pharmacyId: string; queueDate: Date; priorityRank: number; tokenSeq: number; status: string; categoryId: string }) {
  if (!["waiting", "called", "in_progress"].includes(token.status)) return 0;
  return client.pfQueueToken.count({
    where: {
      pharmacyId: token.pharmacyId,
      queueDate: token.queueDate,
      status: { in: ["waiting", "called", "in_progress"] },
      OR: [{ priorityRank: { lt: token.priorityRank } }, { priorityRank: token.priorityRank, categoryId: token.categoryId, tokenSeq: { lt: token.tokenSeq } }],
    },
  });
}

export function statusAfterToken(status: string): OrderStatus {
  return status as OrderStatus;
}

export { todayISO };
