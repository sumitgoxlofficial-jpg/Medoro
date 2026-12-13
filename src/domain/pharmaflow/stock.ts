import { Prisma } from "@prisma/client";
import { fefoOrder, isSellable } from "@/domain/inventory/fefo";
import { todayISO } from "@/lib/dates";
import { UserError } from "@/server/action";
import type { DbOrTx, Tx } from "@/server/db";
import { recordOrderEvent } from "./events";

export type Availability = "available" | "partial" | "unavailable" | "unknown";

/**
 * Free units per medicine in a branch: sellable batch stock minus units reserved by other open PharmaFlow orders.
 * Read-only view for intake, verification and the patient's availability display.
 */
export async function availabilityFor(client: DbOrTx, tenantId: string, branchId: string, medicineIds: string[], excludeOrderId?: string): Promise<Map<string, { free: number; physical: number; reserved: number }>> {
  const out = new Map<string, { free: number; physical: number; reserved: number }>();
  const ids = [...new Set(medicineIds.filter(Boolean))];
  if (!ids.length) return out;
  const today = todayISO();
  const [batches, reservations] = await Promise.all([
    client.batch.findMany({ where: { tenantId, branchId, medicineId: { in: ids }, status: "ok", qtyAvailable: { gt: 0 } }, select: { id: true, medicineId: true, expiryDate: true, qtyAvailable: true, status: true } }),
    client.pfStockReservation.groupBy({ by: ["medicineId"], where: { tenantId, branchId, medicineId: { in: ids }, status: "active", ...(excludeOrderId ? { orderId: { not: excludeOrderId } } : {}) }, _sum: { qty: true } }),
  ]);
  for (const id of ids) {
    const physical = batches.filter((b) => b.medicineId === id && isSellable(b, today)).reduce((s, b) => s + b.qtyAvailable, 0);
    const reserved = reservations.find((r) => r.medicineId === id)?._sum.qty ?? 0;
    out.set(id, { physical, reserved, free: Math.max(0, physical - reserved) });
  }
  return out;
}

export function classifyAvailability(freeUnits: number, neededUnits: number): Availability {
  if (neededUnits <= 0) return "available";
  if (freeUnits >= neededUnits) return "available";
  if (freeUnits > 0) return "partial";
  return "unavailable";
}

export type ReservationLine = { orderItemId: string; medicineId: string; stockUnits: number };

/**
 * Reserves stock units for an order, FEFO, under a row lock on the medicine's batches, so two orders prepared at the
 * same moment can never earmark the same units. Returns what could be reserved per item (short items are reported, never
 * silently substituted). Existing active reservations of this order are replaced.
 */
export async function reserveForOrder(tx: Tx, p: { tenantId: string; branchId: string; pharmacyId: string }, orderId: string, lines: ReservationLine[], expiresAt: Date | null) {
  const today = todayISO();
  await tx.pfStockReservation.updateMany({ where: { orderId, status: "active" }, data: { status: "released", releasedAt: new Date() } });
  const medIds = [...new Set(lines.map((l) => l.medicineId))];
  if (medIds.length) {
    // Lock every candidate batch of these medicines; other reservers and the retail counter (commitSale) take the same locks.
    await tx.$queryRaw`SELECT id FROM "Batch" WHERE "tenantId" = ${p.tenantId} AND "branchId" = ${p.branchId} AND "medicineId" IN (${Prisma.join(medIds)}) AND status = 'ok' AND "qtyAvailable" > 0 ORDER BY id FOR UPDATE`;
  }
  const batches = medIds.length ? await tx.batch.findMany({ where: { tenantId: p.tenantId, branchId: p.branchId, medicineId: { in: medIds }, status: "ok", qtyAvailable: { gt: 0 } } }) : [];
  const reservedByBatch = new Map<string, number>();
  if (batches.length) {
    const rs = await tx.pfStockReservation.groupBy({ by: ["batchId"], where: { batchId: { in: batches.map((b) => b.id) }, status: "active" }, _sum: { qty: true } });
    for (const r of rs) reservedByBatch.set(r.batchId, r._sum.qty ?? 0);
  }
  const result: { orderItemId: string; medicineId: string; requested: number; reserved: number; batches: { batchId: string; batchNo: string; expiryDate: string; qty: number }[] }[] = [];
  for (const line of lines) {
    let left = line.stockUnits;
    const picked: { batchId: string; batchNo: string; expiryDate: string; qty: number }[] = [];
    for (const b of fefoOrder(batches, line.medicineId, today)) {
      if (left <= 0) break;
      const free = b.qtyAvailable - (reservedByBatch.get(b.id) ?? 0);
      if (free <= 0) continue;
      const take = Math.min(free, left);
      reservedByBatch.set(b.id, (reservedByBatch.get(b.id) ?? 0) + take);
      picked.push({ batchId: b.id, batchNo: b.batchNo, expiryDate: b.expiryDate.toISOString().slice(0, 10), qty: take });
      left -= take;
    }
    if (picked.length) {
      await tx.pfStockReservation.createMany({ data: picked.map((pk) => ({ tenantId: p.tenantId, branchId: p.branchId, orderId, orderItemId: line.orderItemId, batchId: pk.batchId, medicineId: line.medicineId, qty: pk.qty, status: "active", expiresAt })) });
    }
    result.push({ orderItemId: line.orderItemId, medicineId: line.medicineId, requested: line.stockUnits, reserved: line.stockUnits - left, batches: picked });
  }
  return result;
}

/** Releases every active reservation of an order (cancel, no-show, supersede, expiry). */
export async function releaseReservations(tx: Tx, orderId: string, reason: string, meta?: { tenantId: string; pharmacyId: string; actorId?: string | null; actorName?: string | null }) {
  const r = await tx.pfStockReservation.updateMany({ where: { orderId, status: "active" }, data: { status: "released", releasedAt: new Date() } });
  if (r.count && meta) {
    await recordOrderEvent(tx, { tenantId: meta.tenantId, pharmacyId: meta.pharmacyId, orderId, kind: "order", action: "reservations_released", note: `${r.count} reservation(s) released: ${reason}`, actorId: meta.actorId, actorName: meta.actorName });
  }
  return r.count;
}

/** The active reservations of an order as commitSale lines (batch-level), checking every batch is still sellable. */
export async function reservedSaleLines(tx: Tx, orderId: string) {
  const rows = await tx.pfStockReservation.findMany({ where: { orderId, status: "active" }, include: { batch: { include: { medicine: { select: { id: true, name: true, packSize: true, allowLoose: true, schedule: true, generic: true, composition: true } } } } } });
  const today = todayISO();
  for (const r of rows) {
    if (!isSellable(r.batch, today)) throw new UserError(`Batch ${r.batch.batchNo} of ${r.batch.medicine.name} is no longer sellable (expired or quarantined). Re-run preparation.`);
    if (r.batch.qtyAvailable < r.qty) throw new UserError(`Batch ${r.batch.batchNo} of ${r.batch.medicine.name} no longer has ${r.qty} units. Re-run preparation.`);
  }
  return rows;
}
