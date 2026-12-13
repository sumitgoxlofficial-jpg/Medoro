import { detectAllergyConflicts } from "@/domain/hms/encounter/service";
import { checkDrugInteractions } from "@/domain/hms/pharmacy/service";
import { authorizeHms, logPatientAccess, type HmsCtx } from "@/domain/hms/context";
import { isH1 } from "@/lib/rx";
import { UserError } from "@/server/action";
import { db, type Tx } from "@/server/db";
import { completePreparationSchema, startPreparationSchema, verifyOrderSchema } from "./contracts";
import { requirePharmacy, type PharmacyRecord } from "./context";
import { publishPfEvent, recordOrderEvent } from "./events";
import { hospitalName } from "./intake";
import { queuePfNotification, trackingUrl } from "./notify";
import { issueTokenTx, lockOrder } from "./queue";
import { assertTransition } from "./state";
import { availabilityFor, classifyAvailability, releaseReservations, reserveForOrder } from "./stock";

export type SafetyAlert = { kind: "allergy" | "interaction" | "duplicate" | "controlled" | "expired_rx" | "unmapped" | "version"; severity: "info" | "warning" | "critical"; text: string; source: string };

/**
 * Prescription safety checks shown to the pharmacist before verification. Sources are named and limits stated: allergy
 * matching uses the patient's recorded allergies; interactions use the hospital's own rule table plus a small baseline
 * list; nothing here is medical advice and every alert can be overridden with an audited justification.
 */
export async function safetyAlerts(client: Tx | typeof db, order: { id: string; tenantId: string; patientId: string; prescriptionId: string; prescriptionVersion: number; items: { medicineId: string | null; medicineName: string; genericName: string | null }[] }): Promise<SafetyAlert[]> {
  const [allergies, rules, meds, rx] = await Promise.all([
    client.patientAllergy.findMany({ where: { tenantId: order.tenantId, patientId: order.patientId, active: true }, select: { allergenName: true, severity: true } }),
    client.drugInteractionRule.findMany({ where: { tenantId: order.tenantId, active: true } }),
    client.medicine.findMany({ where: { id: { in: order.items.map((i) => i.medicineId).filter((x): x is string => !!x) } }, select: { id: true, name: true, generic: true, composition: true, schedule: true, saltKey: true } }),
    client.prescriptionOrder.findUnique({ where: { id: order.prescriptionId }, select: { version: true, signedAt: true, status: true } }),
  ]);
  const alerts: SafetyAlert[] = [];
  for (const a of detectAllergyConflicts(allergies, order.items.map((i) => ({ medicineName: i.medicineName, genericName: i.genericName })))) {
    alerts.push({ kind: "allergy", severity: "critical", text: a, source: "Patient allergy record" });
  }
  const tokens = order.items.flatMap((i) => { const m = meds.find((x) => x.id === i.medicineId); return [i.medicineName, i.genericName ?? "", m?.generic ?? "", m?.composition ?? ""]; });
  for (const hit of checkDrugInteractions(rules, tokens)) {
    alerts.push({ kind: "interaction", severity: hit.severity === "contraindicated" || hit.severity === "major" ? "critical" : "warning", text: `${hit.ingredientA} + ${hit.ingredientB} (${hit.severity}): ${hit.description}${hit.management ? ` — ${hit.management}` : ""}`, source: "Hospital interaction rules" });
  }
  const seen = new Map<string, string>();
  for (const i of order.items) {
    const m = meds.find((x) => x.id === i.medicineId);
    const key = (m?.saltKey || m?.generic || i.genericName || i.medicineName).toLowerCase();
    if (seen.has(key)) alerts.push({ kind: "duplicate", severity: "warning", text: `${i.medicineName} duplicates ${seen.get(key)} (same active ingredient).`, source: "Prescription lines" });
    else seen.set(key, i.medicineName);
    if (isH1(m?.schedule)) alerts.push({ kind: "controlled", severity: "warning", text: `${i.medicineName} is Schedule ${m?.schedule}: register entry, prescriber registration and a witness are required at dispensing.`, source: "Medicine master" });
    if (!i.medicineId) alerts.push({ kind: "unmapped", severity: "warning", text: `${i.medicineName} is not mapped to a stock item. Map it during verification.`, source: "Medicine master" });
  }
  if (rx && rx.signedAt && Date.now() - rx.signedAt.getTime() > 180 * 86_400_000) alerts.push({ kind: "expired_rx", severity: "warning", text: "This prescription was signed more than 180 days ago.", source: "Prescription date" });
  if (rx && rx.version !== order.prescriptionVersion) alerts.push({ kind: "version", severity: "critical", text: `Prescription is now v${rx.version}; this order is for v${order.prescriptionVersion}. Do not dispense from it.`, source: "Prescription versions" });
  return alerts;
}

/** Order detail for the pharmacist workstation: items, stock, alerts, history. */
export async function getOrderDetail(ctx: HmsCtx, orderId: string) {
  const o = await db.pfOrder.findFirst({ where: { id: orderId, tenantId: ctx.tenantId }, include: { items: true, patient: { select: { id: true, uhid: true, fullName: true, phone: true, gender: true, ageYears: true, dob: true, allergies: { where: { active: true }, select: { allergenName: true, severity: true } } } }, prescription: { include: { lines: true, doctor: { select: { fullName: true, registrationNo: true, department: { select: { name: true } } } } } }, bookings: { orderBy: { createdAt: "desc" }, include: { slot: true } }, tokens: { orderBy: { createdAt: "desc" }, include: { counter: true, category: true } }, events: { orderBy: { at: "desc" }, take: 60 }, reservations: { where: { status: "active" }, include: { batch: { select: { batchNo: true, expiryDate: true } } } }, preparations: { orderBy: { startedAt: "desc" } }, invoice: { include: { lines: true, payments: true } }, counter: true, category: true } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.view", { patientId: o.patientId });
  const medIds = o.items.map((i) => i.medicineId).filter((x): x is string => !!x);
  const [avail, meds, alerts] = await Promise.all([
    availabilityFor(db, ctx.tenantId, p.branchId, medIds, o.id),
    db.medicine.findMany({ where: { id: { in: medIds } }, select: { id: true, name: true, generic: true, strength: true, schedule: true, packSize: true, packUnit: true, looseUnit: true, allowLoose: true, mrpPaise: true, gstRate: true, saltKey: true } }),
    safetyAlerts(db, o),
  ]);
  const substitutes = medIds.length ? await db.medicine.findMany({ where: { tenantId: ctx.tenantId, active: true, saltKey: { in: meds.map((m) => m.saltKey).filter((x): x is string => !!x) }, id: { notIn: medIds } }, select: { id: true, name: true, strength: true, saltKey: true, mrpPaise: true }, take: 50 }) : [];
  await logPatientAccess(db, { tenantId: ctx.tenantId, hospitalId: o.hospitalId, patientId: o.patientId, userId: ctx.userId, userName: ctx.userName, accessType: "view", resource: "pharmaflow_order", resourceId: o.id, ip: ctx.ip });
  return {
    order: o,
    pharmacy: p,
    items: o.items.map((i) => { const m = meds.find((x) => x.id === i.medicineId) ?? null; const a = i.medicineId ? avail.get(i.medicineId) : undefined; const units = i.unit === "pack" ? i.requestedQty * (m?.packSize ?? 1) : i.requestedQty; return { ...i, medicine: m, stock: a ?? null, liveAvailability: a ? classifyAvailability(a.free, units) : "unknown", substitutes: m?.saltKey ? substitutes.filter((s) => s.saltKey === m.saltKey) : [] }; }),
    alerts,
    canOperate: ctx.hmsPerms.has("hms.pharmaflow.operate"),
    canBill: ctx.hmsPerms.has("hms.pharmaflow.billing"),
    canDispense: ctx.hmsPerms.has("hms.pharmacy.dispense"),
    canOverride: ctx.hmsPerms.has("hms.pharmaflow.override"),
  };
}

/**
 * Pharmacist verification. Critical alerts require an override note (audited). Items can be withheld, re-mapped to a
 * stock item or substituted (substitution needs the override permission and hospital policy; it is never silent).
 */
export async function verifyOrder(ctx: HmsCtx, raw: unknown) {
  const i = verifyOrderSchema.parse(raw);
  const o = await db.pfOrder.findFirst({ where: { id: i.orderId, tenantId: ctx.tenantId }, include: { items: true } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.operate", { write: true, patientId: o.patientId });
  if (!ctx.hmsPerms.has("hms.pharmacy.dispense")) throw new UserError("Only a pharmacist can verify a prescription.");
  return db.$transaction(async (tx) => {
    let order = await lockOrder(tx, o.id);
    if (order.status === "booked") {
      // Preparing a scheduled order ahead of its window: it joins the queue now (smart preparation scheduling).
      await issueTokenTx(tx, p, order, order.categoryId, { id: ctx.userId, name: ctx.userName }, "prepared ahead of the collection slot");
      order = await tx.pfOrder.findUniqueOrThrow({ where: { id: order.id } });
    }
    const rx = await tx.prescriptionOrder.findUniqueOrThrow({ where: { id: order.prescriptionId }, select: { version: true, isSigned: true, status: true } });
    if (!rx.isSigned) throw new UserError("Unsigned prescription cannot be verified.");
    if (rx.version !== order.prescriptionVersion) throw new UserError("The prescription was amended. This order is obsolete and will be replaced.");
    const to = i.decision === "verified" ? "verified" : "clarification";
    if (order.status === "queued") assertTransition(order.status, "verifying");
    assertTransition(order.status === "queued" ? "verifying" : order.status, to);
    const alerts = await safetyAlerts(tx, { ...order, items: o.items });
    const critical = alerts.filter((a) => a.severity === "critical" && a.kind !== "version");
    if (to === "verified" && critical.length && !i.overrideNote?.trim()) throw new UserError(`Critical safety alert: ${critical[0].text} Enter an override justification after consulting the prescriber.`);

    if (i.items) {
      for (const it of i.items) {
        const cur = o.items.find((x) => x.id === it.itemId);
        if (!cur) throw new UserError("Item does not belong to this order.");
        if (it.verifiedQty > cur.requestedQty) throw new UserError(`${cur.medicineName}: verified quantity cannot exceed the prescribed ${cur.requestedQty}.`);
        if (it.substituteMedicineId && !ctx.hmsPerms.has("hms.pharmaflow.override")) throw new UserError("Substitution needs the override permission (pharmacy manager) and prescriber approval.");
        if (it.substituteMedicineId && !it.substitutionNote?.trim()) throw new UserError(`${cur.medicineName}: record the prescriber approval / reason for substitution.`);
        const medId = it.substituteMedicineId ?? it.medicineId ?? cur.medicineId;
        const med = medId ? await tx.medicine.findFirst({ where: { id: medId, tenantId: ctx.tenantId, active: true }, select: { id: true, name: true, packSize: true, allowLoose: true, mrpPaise: true, gstRate: true } }) : null;
        if (medId && !med) throw new UserError("Selected stock item not found.");
        const unit = it.unit ?? (med && med.allowLoose && med.packSize > 1 ? "loose" : "pack");
        if (unit === "loose" && med && !(med.allowLoose && med.packSize > 1)) throw new UserError(`${med.name} cannot be supplied loose.`);
        await tx.pfOrderItem.update({
          where: { id: it.itemId },
          data: { verifiedQty: it.withhold ? 0 : it.verifiedQty, medicineId: med?.id ?? cur.medicineId, unit, status: it.withhold ? "withheld" : it.substituteMedicineId ? "substituted" : "verified", substituteMedicineId: it.substituteMedicineId ?? null, substitutionNote: it.substitutionNote ?? null, substitutionApprovedBy: it.substituteMedicineId ? ctx.userId : null, unitPricePaise: med ? (unit === "loose" ? med.mrpPaise / BigInt(Math.max(1, med.packSize)) : med.mrpPaise) : null, gstRate: med?.gstRate ?? null },
        });
      }
    } else if (to === "verified") {
      const meds = await tx.medicine.findMany({ where: { id: { in: o.items.map((x) => x.medicineId).filter((x): x is string => !!x) } }, select: { id: true, packSize: true, mrpPaise: true, gstRate: true } });
      for (const it of o.items) { const m = meds.find((x) => x.id === it.medicineId); await tx.pfOrderItem.update({ where: { id: it.id }, data: { verifiedQty: it.requestedQty, status: "verified", unitPricePaise: m ? (it.unit === "loose" ? m.mrpPaise / BigInt(Math.max(1, m.packSize)) : m.mrpPaise) : null, gstRate: m?.gstRate ?? null } }); }
    }
    if (to === "verified") {
      const unmapped = await tx.pfOrderItem.count({ where: { orderId: order.id, status: { in: ["verified", "substituted"] }, medicineId: null } });
      if (unmapped) throw new UserError("Every supplied medicine must be mapped to a stock item before verification. Withhold the line or map it.");
    }
    await tx.pfOrder.update({ where: { id: order.id }, data: { status: to, verifiedBy: to === "verified" ? ctx.userId : null, verifiedByName: to === "verified" ? ctx.userName : null, verifiedAt: to === "verified" ? new Date() : null, clarificationNote: to === "clarification" ? i.note ?? "Clarification requested" : null, safetyAlerts: alerts as object[], version: { increment: 1 } } });
    await tx.prescriptionOrder.update({ where: { id: order.prescriptionId }, data: { status: to === "verified" ? "verified" : "clarification_required" } });
    await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: to === "verified" ? "order" : "safety", action: to, fromStatus: order.status, toStatus: to, actorId: ctx.userId, actorName: ctx.userName, note: i.note ?? null, meta: { overrideNote: i.overrideNote ?? null, alerts: alerts.length } });
    if (i.overrideNote?.trim()) await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "safety", action: "alert_override", actorId: ctx.userId, actorName: ctx.userName, note: i.overrideNote, meta: { alerts: critical } });
    await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, event: to === "verified" ? "PHARMACY_VERIFIED" : "CLARIFICATION_REQUESTED", payload: { note: i.note ?? null } });
    if (to === "clarification") {
      const patient = await tx.patient.findUniqueOrThrow({ where: { id: order.patientId }, select: { id: true, fullName: true, phone: true, email: true } });
      await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, settings: p.settings, event: "clarification_required", patient, vars: { hospital: hospitalName(p), pharmacy: p.name, orderNo: order.orderNo, link: trackingUrl(order.trackingToken) } });
    }
    return { status: to, alerts };
  });
}

/** Starts preparation: reserves stock FEFO for every verified item and tells the patient. */
export async function startPreparation(ctx: HmsCtx, raw: unknown) {
  const i = startPreparationSchema.parse(raw);
  const o = await db.pfOrder.findFirst({ where: { id: i.orderId, tenantId: ctx.tenantId }, include: { items: true } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.operate", { write: true, patientId: o.patientId });
  return db.$transaction(async (tx) => {
    const order = await lockOrder(tx, o.id);
    assertTransition(order.status, "preparing");
    const rx = await tx.prescriptionOrder.findUniqueOrThrow({ where: { id: order.prescriptionId }, select: { version: true } });
    if (rx.version !== order.prescriptionVersion) throw new UserError("The prescription was amended; this order is obsolete.");
    const items = o.items.filter((it) => ["verified", "substituted"].includes(it.status) && (it.verifiedQty ?? 0) > 0 && it.medicineId);
    const meds = await tx.medicine.findMany({ where: { id: { in: items.map((x) => x.medicineId!) } }, select: { id: true, packSize: true } });
    const lines = items.map((it) => ({ orderItemId: it.id, medicineId: it.medicineId!, stockUnits: it.unit === "pack" ? (it.verifiedQty ?? 0) * (meds.find((m) => m.id === it.medicineId)?.packSize ?? 1) : it.verifiedQty ?? 0 }));
    const expiresAt = new Date(Date.now() + p.settings.queue.reservationHours * 3_600_000);
    const reserved = await reserveForOrder(tx, { tenantId: p.tenantId, branchId: p.branchId, pharmacyId: p.id }, order.id, lines, expiresAt);
    for (const r of reserved) {
      const it = items.find((x) => x.id === r.orderItemId)!;
      const per = it.unit === "pack" ? meds.find((m) => m.id === it.medicineId)?.packSize ?? 1 : 1;
      const availableQty = Math.floor(r.reserved / per);
      await tx.pfOrderItem.update({ where: { id: it.id }, data: { availability: classifyAvailability(r.reserved, r.requested), preparedQty: availableQty, status: r.reserved >= r.requested ? it.status : "short", shortageNote: r.reserved >= r.requested ? null : `Only ${availableQty} of ${it.verifiedQty} in stock` } });
    }
    const counterId = i.counterId ?? order.counterId;
    const prep = await tx.pfPreparation.create({ data: { tenantId: p.tenantId, orderId: order.id, pharmacistId: ctx.userId, pharmacistName: ctx.userName } });
    await tx.pfOrder.update({ where: { id: order.id }, data: { status: "preparing", preparationStartedAt: new Date(), preparedBy: ctx.userId, preparedByName: ctx.userName, counterId, version: { increment: 1 } } });
    await tx.pfQueueToken.updateMany({ where: { orderId: order.id, status: { in: ["waiting", "called"] } }, data: { status: "in_progress", counterId: counterId ?? undefined } });
    await tx.prescriptionOrder.update({ where: { id: order.prescriptionId }, data: { status: "preparing" } });
    await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "order", action: "preparation_started", fromStatus: order.status, toStatus: "preparing", actorId: ctx.userId, actorName: ctx.userName, meta: { preparationId: prep.id, reserved: reserved.map((r) => ({ item: r.orderItemId, reserved: r.reserved, requested: r.requested })) } });
    await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, event: "PREPARATION_STARTED" });
    await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, event: "MEDICINE_RESERVED", payload: { lines: reserved.length } });
    const patient = await tx.patient.findUniqueOrThrow({ where: { id: order.patientId }, select: { id: true, fullName: true, phone: true, email: true } });
    await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, settings: p.settings, event: "preparation_started", patient, vars: { hospital: hospitalName(p), pharmacy: p.name, orderNo: order.orderNo, link: trackingUrl(order.trackingToken) } });
    const short = reserved.filter((r) => r.reserved < r.requested);
    if (short.length) {
      const names = short.map((r) => items.find((x) => x.id === r.orderItemId)?.medicineName).filter(Boolean).join(", ");
      await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, settings: p.settings, event: "availability_update", patient, vars: { hospital: hospitalName(p), pharmacy: p.name, orderNo: order.orderNo, medicines: `short: ${names}`, link: trackingUrl(order.trackingToken) } });
    }
    return { preparationId: prep.id, reserved, shortages: short.length };
  });
}

/**
 * Completes preparation: confirms quantities, records shortages, moves the order to READY and notifies the patient.
 * Partial supply needs the pharmacy's policy to allow it and, when any line is short, an approval note (audited).
 */
export async function completePreparation(ctx: HmsCtx, raw: unknown) {
  const i = completePreparationSchema.parse(raw);
  const o = await db.pfOrder.findFirst({ where: { id: i.orderId, tenantId: ctx.tenantId }, include: { items: true, reservations: { where: { status: "active" } } } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.operate", { write: true, patientId: o.patientId });
  return db.$transaction(async (tx) => {
    const order = await lockOrder(tx, o.id);
    assertTransition(order.status, "ready");
    const meds = await tx.medicine.findMany({ where: { id: { in: o.items.map((x) => x.medicineId).filter((x): x is string => !!x) } }, select: { id: true, packSize: true } });
    let anyShort = false, anySupplied = false;
    for (const it of i.items) {
      const cur = o.items.find((x) => x.id === it.itemId);
      if (!cur) throw new UserError("Item does not belong to this order.");
      const target = cur.verifiedQty ?? cur.requestedQty;
      if (it.preparedQty > target) throw new UserError(`${cur.medicineName}: prepared quantity cannot exceed the verified ${target}.`);
      const per = cur.unit === "pack" ? meds.find((m) => m.id === cur.medicineId)?.packSize ?? 1 : 1;
      const reservedUnits = o.reservations.filter((r) => r.orderItemId === cur.id).reduce((s, r) => s + r.qty, 0);
      if (it.preparedQty * per > reservedUnits) throw new UserError(`${cur.medicineName}: only ${Math.floor(reservedUnits / per)} are reserved in stock. Re-run preparation to reserve more.`);
      const short = it.preparedQty < target;
      if (short) anyShort = true;
      if (it.preparedQty > 0) anySupplied = true;
      await tx.pfOrderItem.update({ where: { id: cur.id }, data: { preparedQty: it.preparedQty, status: cur.status === "withheld" ? "withheld" : short ? "short" : "prepared", shortageNote: short ? it.shortageNote ?? cur.shortageNote ?? "Short supply" : null } });
      // Trim reservations down to what was actually packed so other orders can use the rest.
      if (it.preparedQty * per < reservedUnits) {
        let release = reservedUnits - it.preparedQty * per;
        for (const r of o.reservations.filter((x) => x.orderItemId === cur.id).reverse()) {
          if (release <= 0) break;
          const cut = Math.min(release, r.qty);
          if (cut === r.qty) await tx.pfStockReservation.update({ where: { id: r.id }, data: { status: "released", releasedAt: new Date() } });
          else await tx.pfStockReservation.update({ where: { id: r.id }, data: { qty: r.qty - cut } });
          release -= cut;
        }
      }
    }
    if (!anySupplied) throw new UserError("Nothing could be prepared. Request clarification or cancel the order instead.");
    if (anyShort) {
      if (!p.settings.payment.allowPartialFulfilment) throw new UserError("This pharmacy does not allow partial supply. Resolve the shortage first.");
      if (!i.partialApprovalNote?.trim()) throw new UserError("Some medicines are short: record the partial-supply approval note (who authorised it and what the patient was told).");
    }
    await tx.pfPreparation.updateMany({ where: { orderId: order.id, completedAt: null }, data: { completedAt: new Date(), notes: i.notes ?? null, shortages: i.items.filter((x) => { const cur = o.items.find((c) => c.id === x.itemId)!; return x.preparedQty < (cur.verifiedQty ?? cur.requestedQty); }).map((x) => ({ itemId: x.itemId, preparedQty: x.preparedQty, note: x.shortageNote ?? null })) } });
    await tx.pfOrder.update({ where: { id: order.id }, data: { status: "ready", preparedAt: new Date(), readyAt: new Date(), fulfilment: anyShort ? "partial" : "full", version: { increment: 1 } } });
    await tx.pfQueueToken.updateMany({ where: { orderId: order.id, status: { in: ["waiting", "called", "in_progress"] } }, data: { status: "ready" } });
    await tx.prescriptionOrder.update({ where: { id: order.prescriptionId }, data: { status: "ready" } });
    await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "order", action: "ready", fromStatus: order.status, toStatus: "ready", actorId: ctx.userId, actorName: ctx.userName, note: anyShort ? `partial supply: ${i.partialApprovalNote}` : i.notes ?? null });
    await publishPfEvent(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, event: "ORDER_READY", payload: { fulfilment: anyShort ? "partial" : "full" } });
    const [patient, token, counter] = await Promise.all([
      tx.patient.findUniqueOrThrow({ where: { id: order.patientId }, select: { id: true, fullName: true, phone: true, email: true } }),
      tx.pfQueueToken.findFirst({ where: { orderId: order.id, status: "ready" } }),
      order.counterId ? tx.pfCounter.findUnique({ where: { id: order.counterId } }) : null,
    ]);
    await queuePfNotification(tx, { tenantId: p.tenantId, hospitalId: p.hospitalId, pharmacyId: p.id, orderId: order.id, settings: p.settings, event: "order_ready", patient, vars: { hospital: hospitalName(p), pharmacy: p.name, orderNo: order.orderNo, token: token?.tokenNo ?? order.orderNo, counter: counter ? `, ${counter.name}` : "", link: trackingUrl(order.trackingToken) } });
    return { status: "ready", fulfilment: anyShort ? "partial" : "full" };
  });
}

/** Sends a ready order back to preparation (e.g. a batch recalled before collection). Reservations are kept. */
export async function reopenPreparation(ctx: HmsCtx, orderId: string, reason: string) {
  const o = await db.pfOrder.findFirst({ where: { id: orderId, tenantId: ctx.tenantId } });
  if (!o) throw new UserError("Order not found.");
  const p = await requirePharmacy(db, ctx, o.pharmacyId, "hms.pharmaflow.operate", { write: true, patientId: o.patientId });
  return db.$transaction(async (tx) => {
    const order = await lockOrder(tx, o.id);
    assertTransition(order.status, "preparing");
    await tx.pfOrder.update({ where: { id: order.id }, data: { status: "preparing", readyAt: null, version: { increment: 1 } } });
    await tx.pfQueueToken.updateMany({ where: { orderId: order.id, status: { in: ["ready", "called"] } }, data: { status: "in_progress" } });
    await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: p.id, orderId: order.id, kind: "order", action: "reopened", fromStatus: order.status, toStatus: "preparing", actorId: ctx.userId, actorName: ctx.userName, note: reason });
    return { ok: true };
  });
}

export async function releaseOrderReservations(tx: Tx, p: PharmacyRecord, orderId: string, reason: string, actor: { id: string | null; name: string | null }) {
  return releaseReservations(tx, orderId, reason, { tenantId: p.tenantId, pharmacyId: p.id, actorId: actor.id, actorName: actor.name });
}

export { authorizeHms };
