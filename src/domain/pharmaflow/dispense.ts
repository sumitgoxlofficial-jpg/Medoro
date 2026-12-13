import { authorizeHms, logPatientAccess, type HmsCtx } from "@/domain/hms/context";
import { commitSale } from "@/domain/sales/service";
import { isH1 } from "@/lib/rx";
import { todayISO } from "@/lib/dates";
import { UserError } from "@/server/action";
import { writeAudit } from "@/server/audit";
import type { Ctx } from "@/server/context";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { nextSeq, pad } from "@/server/sequence";
import { dispenseOrderSchema } from "./contracts";
import { requirePharmacy, type PharmacyRecord } from "./context";
import { publishPfEvent, recordOrderEvent } from "./events";
import { hospitalName } from "./intake";
import { queuePfNotification, trackingUrl } from "./notify";
import { lockOrder } from "./queue";
import { assertTransition, dispensingAllowedByPayment } from "./state";
import { reservedSaleLines } from "./stock";

/** A retail-engine context for the pharmacy's inventory branch, carrying only the permissions the dispensing step needs. */
export function retailCtxFor(ctx: HmsCtx, p: PharmacyRecord, branch: { name: string; code: string }, extraPerms: string[] = []): Ctx {
  return {
    tenantId: ctx.tenantId, tenantName: ctx.tenantName, userId: ctx.userId, userName: ctx.userName, userEmail: "", realRole: ctx.realRole, role: ctx.role,
    perms: ["sale", ...extraPerms], branchId: p.branchId, branchName: branch.name, branchCode: branch.code, branches: [{ id: p.branchId, name: branch.name, code: branch.code }],
    lang: "en", sessionId: "pharmaflow", counterId: null, counterName: null, readOnly: ctx.readOnly,
  };
}

/**
 * The only operation that deducts stock. Preconditions (all re-checked under lock): order READY/ARRIVED (or partially
 * dispensed), prescription version current, payment policy satisfied, identity check recorded, controlled-medicine
 * rules met. The reserved batches become a retail Sale through commitSale (FEFO stock decrement, GST invoice, ledger,
 * H1 register); then the order, prescription lines, dispense record and patient history are updated. Idempotent on the
 * caller's key, and recoverable: a Sale committed without the follow-up is finished by the reconciliation job.
 */
export async function dispenseOrder(ctx: HmsCtx, raw: unknown) {
  const i = dispenseOrderSchema.parse(raw);
  const o = await db.pfOrder.findFirst({ where: { id: i.orderId, tenantId: ctx.tenantId }, include: { items: true, prescription: { include: { doctor: { select: { fullName: true, registrationNo: true, legacyDoctorId: true } } } }, patient: { select: { id: true, uhid: true, fullName: true, phone: true, email: true } } } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.operate", { write: true, patientId: o.patientId });
  authorizeHms(ctx, "hms.pharmacy.dispense", { write: true });
  const branch = await db.branch.findUniqueOrThrow({ where: { id: p.branchId }, select: { name: true, code: true } });

  // Phase 1: validate under lock and mark the reservations as being consumed by this key.
  const prep = await db.$transaction(async (tx) => {
    const order = await lockOrder(tx, o.id);
    if (order.saleId && (order.status === "dispensed" || order.status === "partially_dispensed")) return { replay: true as const, order };
    const existingSale = await tx.sale.findUnique({ where: { tenantId_idempotencyKey: { tenantId: ctx.tenantId, idempotencyKey: i.idempotencyKey } }, select: { id: true } });
    if (existingSale && order.saleId === existingSale.id) return { replay: true as const, order };
    if (!["ready", "arrived", "partially_dispensed"].includes(order.status)) throw new UserError(`Only a ready order can be dispensed (this one is ${order.status.replace(/_/g, " ")}).`);
    const rx = await tx.prescriptionOrder.findUniqueOrThrow({ where: { id: order.prescriptionId }, select: { version: true, status: true, isSigned: true } });
    if (!rx.isSigned || ["cancelled", "superseded"].includes(rx.status)) throw new UserError("This prescription is no longer valid for dispensing.");
    if (rx.version !== order.prescriptionVersion) throw new UserError(`The prescription was amended (now v${rx.version}). This order is obsolete; do not dispense from it.`);
    const pay = dispensingAllowedByPayment(p.settings.payment.policy, order.paymentStatus);
    if (!pay.ok) throw new UserError(pay.reason!);
    if (!order.invoiceId && p.settings.payment.policy !== "credit_allowed") throw new UserError("Raise the bill before dispensing.");
    const reservations = await reservedSaleLines(tx, order.id);
    if (!reservations.length) throw new UserError("No prepared stock is reserved for this order. Complete preparation first.");
    const controlled = reservations.filter((r) => isH1(r.batch.medicine.schedule));
    if (controlled.length) {
      authorizeHms(ctx, "hms.pharmacy.controlled", { write: true });
      if (!i.witnessName?.trim()) throw new UserError(`Schedule ${controlled[0].batch.medicine.schedule} medicine (${controlled[0].batch.medicine.name}) needs a second-person witness name.`);
      if (!o.prescription.doctor.registrationNo?.trim()) throw new UserError("Prescriber registration number is mandatory for controlled medicines.");
    }
    await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "order", action: "dispensing_started", fromStatus: order.status, actorId: ctx.userId, actorName: ctx.userName, note: `identity: ${i.identityCheck}${i.identityNote ? ` (${i.identityNote})` : ""}`, meta: { idempotencyKey: i.idempotencyKey } });
    return { replay: false as const, order, reservations, controlled: controlled.length };
  });
  if (prep.replay) return { replayed: true, orderId: o.id, saleId: prep.order.saleId, status: prep.order.status };

  // Phase 2: the stock-deducting sale (own transaction, idempotent on the key). Pay mode mirrors how the bill was settled.
  const payments = o.invoiceId ? await db.hospitalPayment.findMany({ where: { invoiceId: o.invoiceId, kind: "payment" } }) : [];
  const invoice = o.invoiceId ? await db.hospitalInvoice.findUnique({ where: { id: o.invoiceId } }) : null;
  const unpaid = !invoice || invoice.duePaise > 0n; // hospital credit / pay-at-counter: the sale is a receivable, never a fabricated cash or UPI receipt
  const modes = new Set(payments.map((x) => x.mode));
  const mode: "cash" | "upi" | "card" | "split" | "credit" = unpaid ? "credit" : modes.size === 1 ? (([...modes][0] === "card" ? "card" : [...modes][0] === "cash" ? "cash" : "upi") as "cash" | "upi" | "card") : modes.size > 1 && payments.some((x) => x.mode === "cash") ? "split" : "upi";
  const cashPaise = mode === "split" ? payments.filter((x) => x.mode === "cash").reduce((s, x) => s + Number(x.amountPaise), 0) : undefined;
  const discountPct = invoice && invoice.subtotalPaise > 0n ? Math.round((Number(invoice.discountPaise) / Number(invoice.subtotalPaise)) * 10000) / 100 : 0;
  const retail = retailCtxFor(ctx, p, branch, [...(discountPct > 5 ? ["disc"] : []), ...(unpaid ? ["credit"] : [])]);
  const customerId = unpaid ? await creditCustomerFor(ctx.tenantId, o.patient, prep.reservations.reduce((s, r) => s + Number(r.batch.mrpPaise) * r.qty, 0)) : null;
  const saleLines = prep.reservations.map((r) => {
    const item = o.items.find((it) => it.id === r.orderItemId)!;
    const loose = item.unit === "loose";
    return { medicineId: r.medicineId, batchId: r.batchId, qty: loose ? r.qty : Math.floor(r.qty / Math.max(1, r.batch.medicine.packSize)), unit: item.unit as "pack" | "loose" };
  }).filter((l) => l.qty > 0);
  const sale = await commitSale(retail, {
    idempotencyKey: i.idempotencyKey, lines: saleLines, customerId, discountPct,
    pay: { mode, ...(cashPaise !== undefined && cashPaise > 0 ? { cashPaise } : {}), ref: invoice?.invoiceNo },
    prescriber: `Dr. ${o.prescription.doctor.fullName}${o.prescription.doctor.registrationNo ? ` (Reg ${o.prescription.doctor.registrationNo})` : ""}`,
    rxNo: o.prescription.rxNo, prescriberReg: o.prescription.doctor.registrationNo ?? undefined, patientName: `${o.patient.fullName} (${o.patient.uhid})`, doctorId: o.prescription.doctor.legacyDoctorId ?? null,
  }, { note: `PharmaFlow ${o.orderNo}${invoice ? ` · bill ${invoice.invoiceNo}` : ""}` });

  // Phase 3: close the order against the sale. Retried by the reconciliation job if this process dies here.
  return finishDispense(ctx, p, o.id, sale.saleId, sale.invoiceNo, Number(sale.total), { identityCheck: i.identityCheck, identityNote: i.identityNote ?? null, witnessName: i.witnessName ?? null, counselingNotes: i.counselingNotes ?? null, barcodeVerified: i.barcodeVerified, counterId: i.counterId ?? null });
}

/**
 * Hospital credit is booked as a credit sale against the patient's retail customer record (created on demand), so the
 * receivable is visible in accounts. The limit is raised by the order value because the credit was approved in PharmaFlow.
 */
async function creditCustomerFor(tenantId: string, patient: { id: string; uhid: string; fullName: string; phone: string | null }, upToPaise: number) {
  const existing = patient.phone ? await db.customer.findFirst({ where: { tenantId, phone: patient.phone, erasedAt: null } }) : await db.customer.findFirst({ where: { tenantId, name: `${patient.fullName} (${patient.uhid})`, erasedAt: null } });
  const c = existing ?? (await db.customer.create({ data: { tenantId, name: `${patient.fullName} (${patient.uhid})`, phone: patient.phone } }));
  await db.customer.update({ where: { id: c.id }, data: { creditLimitPaise: { increment: BigInt(Math.max(0, upToPaise)) } } });
  return c.id;
}

export async function finishDispense(ctx: { tenantId: string; userId: string | null; userName: string; ip?: string | null }, p: PharmacyRecord, orderId: string, saleId: string, saleInvoiceNo: string, totalPaise: number, meta: { identityCheck: string; identityNote: string | null; witnessName: string | null; counselingNotes: string | null; barcodeVerified: boolean; counterId: string | null }) {
  return db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (order.saleId === saleId && ["dispensed", "partially_dispensed"].includes(order.status)) return { replayed: true, orderId, saleId, status: order.status };
    const saleRow = await tx.sale.findUniqueOrThrow({ where: { id: saleId } });
    const saleItems = await tx.saleItem.findMany({ where: { saleId } });
    const saleBatches = await tx.batch.findMany({ where: { id: { in: saleItems.map((x) => x.batchId) } }, select: { id: true, batchNo: true, medicine: { select: { name: true, schedule: true } } } });
    const sale = { ...saleRow, items: saleItems.map((x) => ({ ...x, batch: saleBatches.find((b) => b.id === x.batchId)! })) };
    const reservations = await tx.pfStockReservation.findMany({ where: { orderId, status: "active" } });
    await tx.pfStockReservation.updateMany({ where: { orderId, status: "active" }, data: { status: "consumed", consumedAt: new Date() } });
    const items = await tx.pfOrderItem.findMany({ where: { orderId } });
    const now = new Date();
    let allDone = true;
    for (const it of items) {
      const units = reservations.filter((r) => r.orderItemId === it.id).reduce((s, r) => s + r.qty, 0);
      const med = it.medicineId ? await tx.medicine.findUnique({ where: { id: it.medicineId }, select: { packSize: true } }) : null;
      const qty = it.unit === "loose" ? units : Math.floor(units / Math.max(1, med?.packSize ?? 1));
      const dispensedQty = it.dispensedQty + qty;
      const target = it.status === "withheld" ? 0 : it.verifiedQty ?? it.requestedQty;
      if (dispensedQty < target) allDone = false;
      await tx.pfOrderItem.update({ where: { id: it.id }, data: { dispensedQty, status: it.status === "withheld" ? "withheld" : dispensedQty >= target ? "dispensed" : "short" } });
      if (it.prescriptionLineId && qty > 0) await tx.prescriptionLine.update({ where: { id: it.prescriptionLineId }, data: { dispensedQty: { increment: qty } } });
    }
    const nextStatus = allDone ? "dispensed" : "partially_dispensed";
    assertTransition(order.status, nextStatus);
    const year = todayISO().slice(0, 4);
    const dispenseNo = `HPH-${year}-${pad(await nextSeq(tx, p.tenantId, `HPH:${year}`), 6)}`;
    const dispense = await tx.hospitalPharmacyDispense.create({
      data: { tenantId: p.tenantId, hospitalId: p.hospitalId, branchId: p.branchId, prescriptionId: order.prescriptionId, patientId: order.patientId, saleId, dispenseNo, invoiceNo: saleInvoiceNo, totalPaise: BigInt(totalPaise), barcodeVerified: meta.barcodeVerified, counselingNotes: meta.counselingNotes, interactionWarnings: ((order.safetyAlerts as { text?: string }[]) ?? []).map((a) => a.text ?? "").filter(Boolean), status: allDone ? "completed" : "partial", dispensedBy: ctx.userId ?? "system", dispensedByName: ctx.userName },
    });
    const rx = await tx.prescriptionOrder.findUniqueOrThrow({ where: { id: order.prescriptionId }, include: { lines: true, doctor: { select: { registrationNo: true } } } });
    const rxDone = rx.lines.every((l) => l.dispensedQty >= l.quantity);
    await tx.prescriptionOrder.update({ where: { id: rx.id }, data: { status: rxDone ? "dispensed" : "partially_dispensed" } });
    for (const si of sale.items) {
      if (isH1(si.batch.medicine.schedule)) {
        await tx.controlledMedicineLog.create({ data: { tenantId: p.tenantId, hospitalId: p.hospitalId, patientId: order.patientId, saleId, invoiceNo: saleInvoiceNo, medicineId: si.medicineId, medicineName: si.batch.medicine.name, schedule: si.batch.medicine.schedule!, batchNo: si.batch.batchNo, qty: si.qty, prescriberReg: rx.doctor.registrationNo, pharmacistId: ctx.userId ?? "system", pharmacist: ctx.userName, witnessName: meta.witnessName } });
      }
    }
    const servedAt = new Date();
    const token = await tx.pfQueueToken.findFirst({ where: { orderId, status: { in: ["waiting", "called", "in_progress", "ready"] } } });
    if (token) await tx.pfQueueToken.updateMany({ where: { id: token.id }, data: { status: "served", servedAt } });
    const counterId = meta.counterId ?? token?.counterId ?? order.counterId;
    if (counterId && token?.calledAt) {
      const sec = Math.max(30, Math.min(3600, Math.round((servedAt.getTime() - token.calledAt.getTime()) / 1000)));
      const c = await tx.pfCounter.findUnique({ where: { id: counterId } });
      if (c) await tx.pfCounter.update({ where: { id: counterId }, data: { avgServiceSec: Math.round(c.avgServiceSec * 0.8 + sec * 0.2) } });
    }
    await tx.pfBooking.updateMany({ where: { orderId, status: { in: ["confirmed", "rescheduled"] } }, data: { status: "completed" } });
    await tx.pfOrder.update({ where: { id: orderId }, data: { status: nextStatus, dispensedAt: now, dispensedBy: ctx.userId, saleId, dispenseId: dispense.id, counterId, fulfilment: allDone ? order.fulfilment === "partial" ? "partial" : "full" : "partial", version: { increment: 1 } } });
    await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId, kind: "order", action: "dispensed", fromStatus: order.status, toStatus: nextStatus, actorId: ctx.userId, actorName: ctx.userName, note: `${dispenseNo} · sale ${saleInvoiceNo} · ${meta.identityCheck}`, meta: { saleId, dispenseId: dispense.id, witness: meta.witnessName } });
    await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId, event: "DISPENSING_COMPLETED", payload: { saleId, invoiceNo: saleInvoiceNo, status: nextStatus } });
    await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId, event: "INVENTORY_UPDATED", payload: { saleId, batches: sale.items.map((x) => ({ batchId: x.batchId, qty: x.qty, loose: x.loose })) } });
    await logPatientAccess(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, patientId: order.patientId, userId: ctx.userId ?? "system", userName: ctx.userName, accessType: "dispense", resource: "HospitalPharmacyDispense", resourceId: dispense.id, reason: `PharmaFlow ${order.orderNo} → ${saleInvoiceNo}`, ip: ctx.ip ?? null });
    await writeAudit(tx, { tenantId: p.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow medicines dispensed", entity: "HospitalPharmacyDispense", entityId: dispense.id, detail: `${order.orderNo} · ${dispenseNo} · ${saleInvoiceNo} · ${nextStatus}`, ip: ctx.ip ?? null });
    const patient = await tx.patient.findUniqueOrThrow({ where: { id: order.patientId }, select: { id: true, fullName: true, phone: true, email: true } });
    await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId, settings: p.settings, event: "collection_confirmed", patient, vars: { hospital: hospitalName(p), pharmacy: p.name, orderNo: order.orderNo, link: trackingUrl(order.trackingToken) } });
    return { replayed: false, orderId, saleId, dispenseId: dispense.id, status: nextStatus };
  });
}

/**
 * Reconciliation: finds sales committed for PharmaFlow orders whose follow-up never ran (process died between the sale
 * and finishDispense) and completes them. Keyed on the idempotency key recorded in the order history.
 */
export async function reconcileDispensing(now = new Date()) {
  const started = await db.pfOrderEvent.findMany({ where: { kind: "order", action: "dispensing_started", at: { lt: new Date(now.getTime() - 2 * 60_000), gt: new Date(now.getTime() - 48 * 3_600_000) } }, orderBy: { at: "desc" }, take: 200 });
  let fixed = 0;
  for (const ev of started) {
    const key = (ev.meta as { idempotencyKey?: string } | null)?.idempotencyKey;
    if (!key) continue;
    const order = await db.pfOrder.findUnique({ where: { id: ev.orderId } });
    if (!order || ["dispensed", "partially_dispensed", "cancelled"].includes(order.status)) continue;
    const sale = await db.sale.findUnique({ where: { tenantId_idempotencyKey: { tenantId: ev.tenantId, idempotencyKey: key } } });
    if (!sale) continue;
    const p = await db.pfPharmacy.findUnique({ where: { id: order.pharmacyId } });
    if (!p) continue;
    try {
      const { toRecord } = await import("./context");
      await finishDispense({ tenantId: ev.tenantId, userId: ev.actorId, userName: ev.actorName ?? "Reconciliation" }, toRecord(p), order.id, sale.id, sale.invoiceNo, Number(sale.totalPaise), { identityCheck: "token", identityNote: "reconciled", witnessName: null, counselingNotes: null, barcodeVerified: false, counterId: order.counterId });
      fixed++;
    } catch (e) {
      log.error("PharmaFlow dispensing reconciliation failed", { orderId: order.id, err: e });
    }
  }
  return { scanned: started.length, fixed };
}
