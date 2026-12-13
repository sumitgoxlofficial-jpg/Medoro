import type { HmsCtx } from "@/domain/hms/context";
import { requireOrgForTenant } from "@/domain/hms/context";
import { razorpayEnabled, rzpConfirm, rzpKeyId, rzpOrder, type RzpPayment } from "@/domain/system/razorpay";
import { todayISO } from "@/lib/dates";
import { UserError } from "@/server/action";
import { writeAudit } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { nextSeq, pad } from "@/server/sequence";
import { approveCreditSchema, createInvoiceSchema, patientPaymentConfirmSchema, recordPaymentSchema, refundSchema } from "./contracts";
import { requirePharmacy, toRecord, type PharmacyRecord } from "./context";
import { publishPfEvent, recordOrderEvent } from "./events";
import { hospitalName } from "./intake";
import { queuePfNotification, trackingUrl } from "./notify";
import { lockOrder } from "./queue";

const BILLABLE = ["verified", "preparing", "ready", "arrived", "partially_dispensed"];
const inr = (p: bigint) => `₹${(Number(p) / 100).toFixed(2)}`;

/** GST included in an MRP-inclusive amount (Indian medicine MRP includes tax). */
export function includedTax(totalPaise: bigint, gstRate: number): bigint {
  if (gstRate <= 0) return 0n;
  const taxable = (totalPaise * 100n + BigInt(100 + gstRate) / 2n) / BigInt(100 + gstRate);
  return totalPaise - taxable;
}

export function invoiceLinesFor(items: { id: string; medicineName: string; strength: string | null; unit: string; requestedQty: number; verifiedQty: number | null; preparedQty: number; dispensedQty: number; status: string; unitPricePaise: bigint | null; gstRate: number | null }[], orderStatus: string) {
  const out: { itemId: string; description: string; qty: number; unitRatePaise: bigint; totalPaise: bigint; gstRate: number }[] = [];
  for (const it of items) {
    if (["withheld"].includes(it.status)) continue;
    const qty = (["preparing", "ready", "arrived", "partially_dispensed"].includes(orderStatus) ? it.preparedQty : it.verifiedQty ?? it.requestedQty) - it.dispensedQty;
    if (qty <= 0) continue;
    if (it.unitPricePaise === null) throw new UserError(`${it.medicineName} has no price: map it to a stock item during verification.`);
    out.push({ itemId: it.id, description: `${it.medicineName}${it.strength ? ` ${it.strength}` : ""} (${qty} ${it.unit})`, qty, unitRatePaise: it.unitPricePaise, totalPaise: it.unitPricePaise * BigInt(qty), gstRate: it.gstRate ?? 0 });
  }
  return out;
}

/**
 * Raises the pharmacy bill as a HospitalInvoice (billingType "pharmacy"), one line per supplied medicine at MRP, with the
 * included GST computed per line. Nothing is deducted from stock here; that happens at dispensing.
 */
export async function createInvoice(ctx: HmsCtx, raw: unknown) {
  const i = createInvoiceSchema.parse(raw);
  const o = await db.pfOrder.findFirst({ where: { id: i.orderId, tenantId: ctx.tenantId }, include: { items: true, invoice: true } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.billing", { write: true, patientId: o.patientId });
  if (i.discountPct > p.settings.payment.discountCapPct && !ctx.hmsPerms.has("hms.pharmaflow.override")) throw new UserError(`Discounts above ${p.settings.payment.discountCapPct}% need the override permission.`);
  if (i.discountPct > p.settings.payment.discountCapPct && !i.overrideNote?.trim()) throw new UserError("Record why this discount was approved.");
  return db.$transaction(async (tx) => {
    const order = await lockOrder(tx, o.id);
    if (!BILLABLE.includes(order.status)) throw new UserError(`Bills are raised after verification (order is ${order.status.replace(/_/g, " ")}).`);
    if (order.invoiceId) {
      const inv = await tx.hospitalInvoice.findUnique({ where: { id: order.invoiceId } });
      if (inv && inv.status !== "cancelled") throw new UserError(`Invoice ${inv.invoiceNo} already exists for this order.`);
    }
    const org = await requireOrgForTenant(tx, ctx.tenantId);
    const lines = invoiceLinesFor(o.items, order.status);
    if (!lines.length) throw new UserError("Nothing to bill: no supplied medicines on this order.");
    let subtotal = 0n;
    for (const l of lines) subtotal += l.totalPaise;
    const discount = (subtotal * BigInt(Math.round(i.discountPct * 100))) / 10_000n;
    const net = subtotal - discount;
    let tax = 0n;
    for (const l of lines) tax += includedTax(l.totalPaise - (l.totalPaise * BigInt(Math.round(i.discountPct * 100))) / 10_000n, l.gstRate);
    const year = todayISO().slice(0, 4);
    const prefix = p.settings.payment.invoicePrefix || "PH";
    const invoiceNo = `${prefix}-${year}-${pad(await nextSeq(tx, ctx.tenantId, `PFINV:${org.code}:${year}`), 6)}`;
    const invoice = await tx.hospitalInvoice.create({
      data: {
        tenantId: ctx.tenantId, organizationId: org.id, hospitalId: order.hospitalId, patientId: order.patientId, invoiceNo, billingType: "pharmacy",
        subtotalPaise: subtotal, discountPaise: discount, taxPaise: tax, netPaise: net, corporateSharePaise: 0n, patientSharePaise: net, paidPaise: 0n, duePaise: net,
        status: net === 0n ? "settled" : "finalized", createdBy: ctx.userName,
        lines: { create: lines.map((l) => ({ tenantId: ctx.tenantId, description: l.description, category: "pharmacy", qty: l.qty, unitRatePaise: l.unitRatePaise, totalPaise: l.totalPaise })) },
      },
      include: { lines: true },
    });
    await tx.pfOrder.update({ where: { id: order.id }, data: { invoiceId: invoice.id, paymentStatus: net === 0n ? "waived" : "invoiced", version: { increment: 1 } } });
    await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "payment", action: "invoiced", actorId: ctx.userId, actorName: ctx.userName, note: `${invoiceNo} · ${inr(net)}${i.discountPct ? ` (${i.discountPct}% off: ${i.overrideNote ?? "within policy"})` : ""}`, meta: { invoiceId: invoice.id, netPaise: Number(net), taxPaise: Number(tax) } });
    await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow pharmacy bill raised", entity: "HospitalInvoice", entityId: invoice.id, detail: `${invoiceNo} · ${order.orderNo} · ${inr(net)}`, ip: ctx.ip ?? null });
    return invoice;
  });
}

async function paymentKeyUsed(tx: Tx, orderId: string, key: string) {
  return tx.pfOrderEvent.findFirst({ where: { orderId, kind: "payment", meta: { path: ["idempotencyKey"], equals: key } } });
}

async function settleTx(tx: Tx, p: PharmacyRecord, order: { id: string; orderNo: string; trackingToken: string; patientId: string; invoiceId: string | null; hospitalId: string }, pay: { mode: string; amountPaise: bigint; referenceNo: string | null; actorId: string | null; actorName: string; idempotencyKey?: string }) {
  if (!order.invoiceId) throw new UserError("Raise the bill before recording a payment.");
  await tx.$executeRaw`SELECT id FROM "HospitalInvoice" WHERE id = ${order.invoiceId} FOR UPDATE`;
  const inv = await tx.hospitalInvoice.findUniqueOrThrow({ where: { id: order.invoiceId } });
  if (inv.status === "cancelled") throw new UserError("The bill was cancelled; raise a new one.");
  // Gateway payments are identified by the provider's payment id; counter payments by the caller's idempotency key.
  if (pay.mode === "online" && pay.referenceNo) {
    const dup = await tx.hospitalPayment.findFirst({ where: { invoiceId: inv.id, referenceNo: pay.referenceNo, kind: "payment" } });
    if (dup) return { payment: dup, invoice: inv, replayed: true };
  }
  if (pay.amountPaise <= 0n) throw new UserError("Amount must be positive.");
  if (pay.amountPaise > inv.duePaise) throw new UserError(`Payment exceeds the balance due (${inr(inv.duePaise)}).`);
  const year = todayISO().slice(0, 4);
  const receiptNo = `HRCT-${year}-${pad(await nextSeq(tx, p.tenantId, `HRCT:${year}`), 6)}`;
  const payment = await tx.hospitalPayment.create({ data: { tenantId: p.tenantId, hospitalId: order.hospitalId, invoiceId: inv.id, receiptNo, kind: "payment", mode: pay.mode === "online" ? "upi" : pay.mode, amountPaise: pay.amountPaise, referenceNo: pay.referenceNo, cashierId: pay.actorId ?? "razorpay", cashierName: pay.actorName } });
  const paid = inv.paidPaise + pay.amountPaise;
  const due = inv.patientSharePaise > paid ? inv.patientSharePaise - paid : 0n;
  const status = due === 0n ? "paid" : "partially_paid";
  await tx.hospitalInvoice.update({ where: { id: inv.id }, data: { paidPaise: paid, duePaise: due, status } });
  await tx.pfOrder.update({ where: { id: order.id }, data: { paymentStatus: status, version: { increment: 1 } } });
  await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "payment", action: "payment", actorId: pay.actorId, actorName: pay.actorName, note: `${receiptNo} · ${inr(pay.amountPaise)} via ${pay.mode}${pay.referenceNo ? ` (${pay.referenceNo})` : ""}`, meta: { paymentId: payment.id, idempotencyKey: pay.idempotencyKey ?? null, mode: pay.mode } });
  await writeAudit(tx, { tenantId: p.tenantId, userId: pay.actorId, userName: pay.actorName, action: "PharmaFlow payment collected", entity: "hospital_payment", entityId: payment.id, detail: `${receiptNo} · ${inv.invoiceNo} · ${inr(pay.amountPaise)} via ${pay.mode}` });
  if (status === "paid") {
    await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, event: "PAYMENT_COMPLETED", payload: { invoiceNo: inv.invoiceNo, paidPaise: Number(paid) } });
    const patient = await tx.patient.findUniqueOrThrow({ where: { id: order.patientId }, select: { id: true, fullName: true, phone: true, email: true } });
    await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, settings: p.settings, event: "payment_received", patient, vars: { hospital: hospitalName(p), pharmacy: p.name, orderNo: order.orderNo, amount: (Number(paid) / 100).toFixed(2), link: trackingUrl(order.trackingToken) } });
  }
  return { payment, invoice: { ...inv, paidPaise: paid, duePaise: due, status }, replayed: false };
}

/** Counter payment (cash / UPI / card) or hospital credit. Idempotent on the caller's key. */
export async function recordPayment(ctx: HmsCtx, raw: unknown) {
  const i = recordPaymentSchema.parse(raw);
  const o = await db.pfOrder.findFirst({ where: { id: i.orderId, tenantId: ctx.tenantId } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.billing", { write: true, patientId: o.patientId });
  if (i.mode === "online") throw new UserError("Online payments are confirmed by the gateway, not recorded by hand.");
  return db.$transaction(async (tx) => {
    const order = await lockOrder(tx, o.id);
    const used = await paymentKeyUsed(tx, order.id, i.idempotencyKey);
    if (used) return { replayed: true };
    if (i.mode === "credit") return approveCreditTx(tx, ctx, p, order, i.referenceNo ?? "Hospital credit");
    if (!order.invoiceId) throw new UserError("Raise the bill before collecting payment.");
    const inv = await tx.hospitalInvoice.findUniqueOrThrow({ where: { id: order.invoiceId } });
    return settleTx(tx, p, order, { mode: i.mode, amountPaise: BigInt(i.amountPaise ?? Number(inv.duePaise)), referenceNo: i.referenceNo ?? null, actorId: ctx.userId, actorName: ctx.userName, idempotencyKey: i.idempotencyKey });
  });
}

async function approveCreditTx(tx: Tx, ctx: HmsCtx, p: PharmacyRecord, order: { id: string; orderNo: string; invoiceId: string | null; paymentStatus: string }, note: string) {
  if (p.settings.payment.policy !== "credit_allowed" && !ctx.hmsPerms.has("hms.pharmaflow.override")) throw new UserError("Hospital credit needs the override permission (pharmacy manager) under this pharmacy's payment policy.");
  if (!order.invoiceId) throw new UserError("Raise the bill before approving credit.");
  if (["paid", "waived"].includes(order.paymentStatus)) throw new UserError("This bill is already settled.");
  await tx.pfOrder.update({ where: { id: order.id }, data: { paymentStatus: "credit_approved", version: { increment: 1 } } });
  await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "payment", action: "credit_approved", actorId: ctx.userId, actorName: ctx.userName, note });
  await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow hospital credit approved", entity: "PfOrder", entityId: order.id, detail: `${order.orderNo}: ${note}`, ip: ctx.ip ?? null });
  return { replayed: false, credit: true };
}

export async function approveCredit(ctx: HmsCtx, raw: unknown) {
  const i = approveCreditSchema.parse(raw);
  const o = await db.pfOrder.findFirst({ where: { id: i.orderId, tenantId: ctx.tenantId } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.billing", { write: true, patientId: o.patientId });
  return db.$transaction(async (tx) => approveCreditTx(tx, ctx, p, await lockOrder(tx, o.id), i.note));
}

/** Refund against the pharmacy bill (billing refund permission). Stock returns are handled by the inventory module's returns. */
export async function refundPayment(ctx: HmsCtx, raw: unknown) {
  const i = refundSchema.parse(raw);
  const o = await db.pfOrder.findFirst({ where: { id: i.orderId, tenantId: ctx.tenantId } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.billing", { write: true, patientId: o.patientId });
  if (!ctx.hmsPerms.has("hms.billing.refund")) throw new UserError("Refunds need the billing refund permission.");
  return db.$transaction(async (tx) => {
    const order = await lockOrder(tx, o.id);
    if (await paymentKeyUsed(tx, order.id, i.idempotencyKey)) return { replayed: true };
    if (!order.invoiceId) throw new UserError("No bill to refund.");
    await tx.$executeRaw`SELECT id FROM "HospitalInvoice" WHERE id = ${order.invoiceId} FOR UPDATE`;
    const inv = await tx.hospitalInvoice.findUniqueOrThrow({ where: { id: order.invoiceId } });
    const amount = BigInt(i.amountPaise);
    if (amount > inv.paidPaise) throw new UserError(`Refund exceeds the ${inr(inv.paidPaise)} paid.`);
    const year = todayISO().slice(0, 4);
    const receiptNo = `HRFD-${year}-${pad(await nextSeq(tx, p.tenantId, `HRCT:${year}`), 6)}`;
    const payment = await tx.hospitalPayment.create({ data: { tenantId: p.tenantId, hospitalId: order.hospitalId, invoiceId: inv.id, receiptNo, kind: "refund", mode: "cash", amountPaise: amount, referenceNo: i.reason, cashierId: ctx.userId, cashierName: ctx.userName } });
    const paid = inv.paidPaise - amount;
    const due = inv.patientSharePaise > paid ? inv.patientSharePaise - paid : 0n;
    await tx.hospitalInvoice.update({ where: { id: inv.id }, data: { paidPaise: paid, duePaise: due, status: paid === 0n ? "refunded" : "partially_paid" } });
    await tx.pfOrder.update({ where: { id: order.id }, data: { paymentStatus: paid === 0n ? "refunded" : "partially_paid", version: { increment: 1 } } });
    await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "payment", action: "refund", actorId: ctx.userId, actorName: ctx.userName, note: `${receiptNo} · ${inr(amount)}: ${i.reason}`, meta: { paymentId: payment.id, idempotencyKey: i.idempotencyKey } });
    await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow refund posted", entity: "hospital_payment", entityId: payment.id, detail: `${receiptNo} · ${inv.invoiceNo} · ${inr(amount)}: ${i.reason}`, ip: ctx.ip ?? null });
    return { replayed: false, payment };
  });
}

// ── Patient online payment (Razorpay) through the secure tracking link ──

async function orderByTrackingToken(token: string) {
  const o = await db.pfOrder.findUnique({ where: { trackingToken: token }, include: { pharmacy: true, invoice: true, patient: { select: { fullName: true, phone: true, email: true } }, hospital: { select: { name: true } } } });
  if (!o || o.trackingRevokedAt) throw new UserError("This link is not valid any more.");
  return o;
}

export async function createPatientPaymentOrder(token: string) {
  const o = await orderByTrackingToken(token);
  const p = toRecord(o.pharmacy);
  if (!p.settings.payment.allowOnline) throw new UserError("Online payment is not offered by this pharmacy.");
  if (!razorpayEnabled()) throw new UserError("Online payment is not configured on this server.");
  if (!o.invoice || o.invoice.status === "cancelled") throw new UserError("The bill has not been raised yet.");
  if (o.invoice.duePaise <= 0n) throw new UserError("This bill is already paid.");
  const amount = Number(o.invoice.duePaise);
  const rzpOrderId = await rzpOrder(amount, o.invoice.invoiceNo, { pfOrderId: o.id, tenantId: o.tenantId, hospitalId: o.hospitalId });
  await db.pfOrderEvent.create({ data: { tenantId: o.tenantId, pharmacyId: o.pharmacyId, orderId: o.id, kind: "payment", action: "gateway_order_created", actorName: "Patient", note: rzpOrderId, meta: { amountPaise: amount } } });
  return { keyId: rzpKeyId(), orderId: rzpOrderId, amountPaise: amount, currency: "INR", invoiceNo: o.invoice.invoiceNo, hospitalName: o.hospital.name, patientContact: o.patient.phone ?? "", patientEmail: o.patient.email ?? "" };
}

async function applyGatewayPayment(pfOrderId: string, paymentId: string, amountPaise: bigint, actorName: string) {
  return db.$transaction(async (tx) => {
    const order = await lockOrder(tx, pfOrderId);
    const p = toRecord(await tx.pfPharmacy.findUniqueOrThrow({ where: { id: order.pharmacyId } }));
    return settleTx(tx, p, order, { mode: "online", amountPaise, referenceNo: paymentId, actorId: null, actorName });
  });
}

/** Checkout success callback from the tracking page: verified with Razorpay before anything is recorded. */
export async function confirmPatientPayment(token: string, raw: unknown) {
  const i = patientPaymentConfirmSchema.parse(raw);
  const o = await orderByTrackingToken(token);
  if (!o.invoice || o.invoice.duePaise <= 0n) return { ok: true, alreadyPaid: true };
  const verifiedId = await rzpConfirm(i.orderId, i.paymentId, i.signature, Number(o.invoice.duePaise));
  const r = await applyGatewayPayment(o.id, verifiedId, o.invoice.duePaise, "Razorpay (patient checkout)");
  return { ok: true, replayed: r.replayed, paymentStatus: r.invoice.status };
}

/** Razorpay webhook branch for pharmacy orders. Returns null when the payment is not a PharmaFlow one. */
export async function handlePfRazorpayWebhook(pay: RzpPayment, event: string): Promise<string | null> {
  const pfOrderId = pay.notes?.pfOrderId;
  if (!pfOrderId) return null;
  if (event === "payment.failed" || pay.status !== "captured") return "pharmaflow payment ignored";
  const exists = await db.pfOrder.findUnique({ where: { id: pfOrderId }, select: { id: true } });
  if (!exists) return "unknown pharmaflow order";
  const r = await applyGatewayPayment(pfOrderId, pay.id, BigInt(pay.amount), "Razorpay (webhook)");
  return r.replayed ? "pharmaflow payment already applied" : "pharmaflow payment applied";
}

/** Payments received for a day, for cashier reconciliation. */
export async function paymentReconciliation(ctx: HmsCtx, pharmacyId: string, dateIso: string) {
  const p = await requirePharmacy(db, ctx, pharmacyId, "hms.pharmaflow.billing");
  const from = new Date(`${dateIso}T00:00:00.000Z`), to = new Date(from.getTime() + 86_400_000);
  const payments = await db.hospitalPayment.findMany({ where: { tenantId: ctx.tenantId, hospitalId: p.hospitalId, paidAt: { gte: from, lt: to }, invoice: { billingType: "pharmacy" } }, include: { invoice: { select: { invoiceNo: true, pfOrders: { select: { orderNo: true } } } } }, orderBy: { paidAt: "asc" } });
  const byMode: Record<string, { count: number; paise: number }> = {};
  for (const x of payments) { const k = `${x.kind}:${x.mode}`; byMode[k] ??= { count: 0, paise: 0 }; byMode[k].count++; byMode[k].paise += Number(x.amountPaise) * (x.kind === "refund" ? -1 : 1); }
  return { date: dateIso, payments, byMode };
}
