import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import type { Ctx } from "@/server/context";
import { toHmsCtx, type HmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { registerPatient } from "@/domain/hms/patient/service";
import { createClinicalDoctor } from "@/domain/hms/doctor/service";
import { createPrescription, openEncounter } from "@/domain/hms/encounter/service";
import { createMedicine, receiveBatch } from "@/domain/inventory/service";
import { addDays, todayISO } from "@/lib/dates";
import * as admin from "@/domain/pharmaflow/admin";
import * as booking from "@/domain/pharmaflow/booking";
import * as billing from "@/domain/pharmaflow/billing";
import { dispenseOrder } from "@/domain/pharmaflow/dispense";
import { amendPrescription, ingestExternalPrescription, receivePrescription } from "@/domain/pharmaflow/intake";
import { detectNoShows, promoteScheduledOrders } from "@/domain/pharmaflow/jobs";
import { queueAction } from "@/domain/pharmaflow/queue";
import { trackingView } from "@/domain/pharmaflow/tracking";
import { completePreparation, startPreparation, verifyOrder } from "@/domain/pharmaflow/workflow";
import { dashboard, displayBoard } from "@/domain/pharmaflow/dashboard";
import { analytics } from "@/domain/pharmaflow/analytics";
import { hmsOutboxTick } from "@/domain/hms/outbox";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

const key = () => `k${Date.now()}${Math.random().toString(36).slice(2, 12)}`.padEnd(20, "x");
const allDay = { 0: { open: "00:00", close: "23:59" }, 1: { open: "00:00", close: "23:59" }, 2: { open: "00:00", close: "23:59" }, 3: { open: "00:00", close: "23:59" }, 4: { open: "00:00", close: "23:59" }, 5: { open: "00:00", close: "23:59" }, 6: { open: "00:00", close: "23:59" } };

let shop: Ctx, hms: HmsCtx, hospitalId: string, departmentId: string, doctorId: string, pharmacyId: string, counterId: string;
const patients: string[] = [];
const meds: Record<string, string> = {};

async function signedRx(patientId: string, lines: { medicineId: string; medicineName: string; quantity: number }[]) {
  const enc = await openEncounter(hms, { hospitalId, departmentId, doctorId, patientId });
  const rx = await createPrescription(hms, { encounterId: enc.id, hospitalId, signNow: true, lines: lines.map((l) => ({ ...l, genericName: "", dosage: "1 tab", frequency: "1-0-1", durationDays: 5, route: "oral" })) });
  return rx;
}
async function orderFor(prescriptionId: string) {
  const r = await receivePrescription(prescriptionId);
  return (r.order ?? (await db.pfOrder.findFirstOrThrow({ where: { prescriptionId } })))!;
}

describe("MEDORO PharmaFlow end-to-end", () => {
  beforeAll(async () => {
    await resetDb();
    await makePharmacy();
    shop = await ctxFor("Owner");
    hms = toHmsCtx(shop);
    const { hospital } = await bootstrapHospitalOrg(hms, { orgCode: "TST", orgName: "Test Hospital Org", firstHospital: { code: "MAIN", name: "Main Hospital", city: "Pune", state: "MH", bedCapacity: 50, branchId: shop.branchId } } as never);
    hospitalId = hospital.id;
    departmentId = (await db.hospitalDepartment.findFirstOrThrow({ where: { hospitalId } })).id;
    doctorId = (await createClinicalDoctor(hms, { primaryHospitalId: hospitalId, departmentId, fullName: "Nisha Test", qualification: "MD", specialization: "Medicine", registrationNo: "NMC-T-1", consultationFeeRupees: 100, followUpFeeRupees: 50 })).id;
    for (let i = 0; i < 8; i++) patients.push((await registerPatient(hms, { hospitalId, firstName: `Pat${i}`, lastName: "Test", gender: "male", phone: `90000000${10 + i}` } as never)).id);
    for (const [name, generic, qty] of [["Para 650", "Paracetamol", 100], ["Metf 500", "Metformin", 6], ["Azi 500", "Azithromycin", 20]] as const) {
      const id = await createMedicine(shop, { name, generic, strength: "500 mg", form: "Tablet", manufacturer: "Test Pharma", pack: "10", mrp: "50.00", gstRate: 12, reorderLevel: 5, hsn: "3004", schedule: generic === "Azithromycin" ? "H1" : "" } as never);
      meds[generic] = id;
      await receiveBatch(shop, { medicineId: id, batchNo: `B-${generic.slice(0, 3).toUpperCase()}`, expiry: addDays(todayISO(), 400), qty, cost: "30.00", mrp: "50.00", supplierId: null, invoiceNo: "" } as never);
    }
    const p = await admin.createPharmacy(hms, { hospitalId, code: "MAIN", name: "Main OPD Pharmacy" });
    pharmacyId = p.id;
    await admin.updatePharmacy(hms, { pharmacyId, settings: { operatingHours: allDay, booking: { nowCutoffMinutes: 0, requirePhoneLast4: true, maxPerSlot: 1, horizonDays: 3 }, payment: { policy: "pay_before_dispense" } } });
    counterId = (await db.pfCounter.findFirstOrThrow({ where: { pharmacyId } })).id;
    await admin.setCounterStatus(hms, { pharmacyId, counterId, status: "open" });
  });

  it("hands a signed prescription to the pharmacy exactly once and notifies the patient with a booking link", async () => {
    const rx = await signedRx(patients[0], [{ medicineId: meds.Paracetamol, medicineName: "Para 650", quantity: 2 }]);
    expect((await db.prescriptionOrder.findUniqueOrThrow({ where: { id: rx.id } })).transmittedAt).toBeTruthy();
    const [a, b, c] = await Promise.all([receivePrescription(rx.id), receivePrescription(rx.id), receivePrescription(rx.id)]);
    const orders = await db.pfOrder.findMany({ where: { prescriptionId: rx.id } });
    expect(orders).toHaveLength(1);
    expect([a, b, c].filter((r) => r.skipped === null).length + [a, b, c].filter((r) => r.skipped === "exists").length).toBe(3);
    expect(orders[0].status).toBe("received");
    const items = await db.pfOrderItem.findMany({ where: { orderId: orders[0].id } });
    expect(items[0]).toMatchObject({ requestedQty: 2, availability: "available" });
    const rxAfter = await db.prescriptionOrder.findUniqueOrThrow({ where: { id: rx.id } });
    expect(rxAfter.status).toBe("received_by_pharmacy");
    const notif = await db.hmsNotification.findFirst({ where: { patientId: patients[0], eventType: "pharmaflow_prescription_received" } });
    expect(notif?.message).toContain(`/pharmacy/book/${orders[0].trackingToken}`);
    // the outbox event for the hand-over is processed idempotently as well
    await hmsOutboxTick();
    expect(await db.pfOrder.count({ where: { prescriptionId: rx.id } })).toBe(1);
  });

  it("runs the full NOW journey: book → token → verify → prepare (FEFO reservation) → bill → pay → dispense → stock & history", async () => {
    const rx = await signedRx(patients[1], [{ medicineId: meds.Paracetamol, medicineName: "Para 650", quantity: 3 }, { medicineId: meds.Azithromycin, medicineName: "Azi 500", quantity: 1 }]);
    const order = await orderFor(rx.id);
    const view = await booking.patientBookingView(order.trackingToken);
    expect(view.options?.now.open).toBe(true);
    expect(view.patientName).toBe("Pat1 T.");
    await expect(booking.patientBook(order.trackingToken, { bookingType: "now", phoneLast4: "0000" })).rejects.toThrow(/last 4 digits/);
    const booked = await booking.patientBook(order.trackingToken, { bookingType: "now", phoneLast4: "0011" });
    expect(booked.token?.tokenNo).toMatch(/^G-\d{3}$/);
    expect((await db.pfOrder.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("queued");
    await expect(booking.patientBook(order.trackingToken, { bookingType: "now", phoneLast4: "0011" })).rejects.toThrow(/already booked/);

    // Counter calls the next token
    const called = await queueAction(hms, { pharmacyId, counterId, action: "call_next" });
    expect(called).toMatchObject({ called: { orderId: order.id } });
    expect((await db.pfOrder.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("verifying");

    // Dispensing before verification is refused; billing before verification is refused
    await expect(dispenseOrder(hms, { orderId: order.id, idempotencyKey: key(), identityCheck: "token" })).rejects.toThrow(/ready order/);
    await expect(billing.createInvoice(hms, { orderId: order.id })).rejects.toThrow(/after verification/);

    const v = await verifyOrder(hms, { orderId: order.id, decision: "verified" });
    expect(v.status).toBe("verified");
    expect(v.alerts.some((a) => a.kind === "controlled")).toBe(true);
    const prep = await startPreparation(hms, { orderId: order.id });
    expect(prep.shortages).toBe(0);
    const res = await db.pfStockReservation.findMany({ where: { orderId: order.id, status: "active" } });
    expect(res.reduce((s, r) => s + r.qty, 0)).toBe(4);
    const items = await db.pfOrderItem.findMany({ where: { orderId: order.id } });
    await completePreparation(hms, { orderId: order.id, items: items.map((i) => ({ itemId: i.id, preparedQty: i.verifiedQty ?? i.requestedQty })) });
    const ready = await db.pfOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(ready.status).toBe("ready");
    expect(await db.hmsNotification.count({ where: { patientId: patients[1], eventType: "pharmaflow_order_ready" } })).toBe(1);

    // Payment policy: pay before dispense
    await expect(dispenseOrder(hms, { orderId: order.id, idempotencyKey: key(), identityCheck: "token", witnessName: "W" })).rejects.toThrow(/Raise the bill|payment/i);
    const inv = await billing.createInvoice(hms, { orderId: order.id });
    expect(Number(inv.netPaise)).toBe(4 * 5000);
    expect(Number(inv.taxPaise)).toBeGreaterThan(0);
    const payKey = key();
    const pay1 = await billing.recordPayment(hms, { orderId: order.id, mode: "upi", idempotencyKey: payKey, referenceNo: "UPI-1" });
    const pay2 = await billing.recordPayment(hms, { orderId: order.id, mode: "upi", idempotencyKey: payKey, referenceNo: "UPI-1" });
    expect(pay1.replayed).toBe(false);
    expect(pay2.replayed).toBe(true);
    expect(await db.hospitalPayment.count({ where: { invoiceId: inv.id } })).toBe(1);
    expect((await db.pfOrder.findUniqueOrThrow({ where: { id: order.id } })).paymentStatus).toBe("paid");

    // Controlled medicine needs a witness; then dispensing deducts stock exactly once
    await expect(dispenseOrder(hms, { orderId: order.id, idempotencyKey: key(), identityCheck: "token" })).rejects.toThrow(/witness/);
    const before = await db.batch.findMany({ where: { medicineId: { in: [meds.Paracetamol, meds.Azithromycin] } } });
    const dk = key();
    const d1 = await dispenseOrder(hms, { orderId: order.id, idempotencyKey: dk, identityCheck: "uhid", witnessName: "Nurse Lata", counselingNotes: "After food" });
    const d2 = await dispenseOrder(hms, { orderId: order.id, idempotencyKey: dk, identityCheck: "uhid", witnessName: "Nurse Lata" });
    expect(d1.replayed).toBe(false);
    expect(d2.replayed).toBe(true);
    const after = await db.batch.findMany({ where: { medicineId: { in: [meds.Paracetamol, meds.Azithromycin] } } });
    const dec = (id: string) => before.find((b) => b.medicineId === id)!.qtyAvailable - after.find((b) => b.medicineId === id)!.qtyAvailable;
    expect(dec(meds.Paracetamol)).toBe(3);
    expect(dec(meds.Azithromycin)).toBe(1);
    const done = await db.pfOrder.findUniqueOrThrow({ where: { id: order.id }, include: { items: true } });
    expect(done.status).toBe("dispensed");
    expect(done.saleId).toBeTruthy();
    expect(done.items.every((i) => i.dispensedQty === i.requestedQty)).toBe(true);
    expect(await db.pfStockReservation.count({ where: { orderId: order.id, status: "active" } })).toBe(0);
    expect(await db.hospitalPharmacyDispense.count({ where: { prescriptionId: rx.id } })).toBe(1);
    expect(await db.controlledMedicineLog.count({ where: { patientId: patients[1] } })).toBe(1);
    expect((await db.prescriptionOrder.findUniqueOrThrow({ where: { id: rx.id } })).status).toBe("dispensed");
    expect((await db.prescriptionLine.findMany({ where: { prescriptionId: rx.id } })).every((l) => l.dispensedQty === l.quantity)).toBe(true);
    const t = await trackingView(order.trackingToken);
    expect(t.status).toBe("dispensed");
    expect(JSON.stringify(t)).not.toContain(patients[1]);
    expect(JSON.stringify(t)).not.toContain("900000");
    expect(t.timeline.map((e) => e.action)).toEqual(expect.arrayContaining(["received", "booked", "token_issued", "verified", "preparation_started", "ready", "invoiced", "payment", "dispensed"]));
    expect(await db.auditEvent.count({ where: { action: "PharmaFlow medicines dispensed" } })).toBe(1);
  });

  it("never oversells a collection slot under concurrent bookings, and supports reschedule / cancel / scheduled promotion", async () => {
    const p = await admin.getPharmacyAdmin(hms, pharmacyId);
    const tomorrow = addDays(todayISO(), 1);
    const slots = await booking.slotsFor(db, p.pharmacy, tomorrow);
    expect(slots.length).toBeGreaterThan(2);
    const slot = slots[0];
    expect(slot.capacity).toBe(1);
    const orders = [] as { id: string; trackingToken: string }[];
    for (const pid of [patients[2], patients[3], patients[4]]) orders.push(await orderFor((await signedRx(pid, [{ medicineId: meds.Paracetamol, medicineName: "Para 650", quantity: 1 }])).id));
    const last4 = ["0012", "0013", "0014"]; // registered mobiles of patients 2, 3 and 4
    const results = await Promise.allSettled(orders.map((o, i) => booking.patientBook(o.trackingToken, { bookingType: "scheduled", slotId: slot.id, phoneLast4: last4[i] })));
    const ok = results.filter((r) => r.status === "fulfilled");
    expect(ok).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected" && /filled up/.test(String((r as PromiseRejectedResult).reason))).length).toBe(2);
    const s = await db.pfCollectionSlot.findUniqueOrThrow({ where: { id: slot.id } });
    expect(s.booked).toBe(1);

    const winnerIdx = results.findIndex((r) => r.status === "fulfilled");
    const loser = orders[(winnerIdx + 1) % 3];
    const loserPhone = (await db.patient.findUniqueOrThrow({ where: { id: (await db.pfOrder.findUniqueOrThrow({ where: { id: loser.id } })).patientId } })).phone!;
    const b2 = await booking.patientBook(loser.trackingToken, { bookingType: "scheduled", slotId: slots[1].id, phoneLast4: loserPhone.slice(-4) });
    expect(b2.collectionStart).toBe(slots[1].startTime);
    const bk = (await db.pfBooking.findFirstOrThrow({ where: { orderId: loser.id, status: "confirmed" } }));
    const r2 = await booking.patientReschedule(loser.trackingToken, { bookingId: bk.id, bookingType: "scheduled", slotId: slots[2].id, phoneLast4: loserPhone.slice(-4) });
    expect(r2.collectionStart).toBe(slots[2].startTime);
    expect((await db.pfCollectionSlot.findUniqueOrThrow({ where: { id: slots[1].id } })).booked).toBe(0);
    expect((await db.pfCollectionSlot.findUniqueOrThrow({ where: { id: slots[2].id } })).booked).toBe(1);
    const bk2 = (await db.pfBooking.findFirstOrThrow({ where: { orderId: loser.id, status: "confirmed" } }));
    await booking.patientCancel(loser.trackingToken, { bookingId: bk2.id, phoneLast4: loserPhone.slice(-4) });
    expect((await db.pfCollectionSlot.findUniqueOrThrow({ where: { id: slots[2].id } })).booked).toBe(0);
    expect((await db.pfOrder.findUniqueOrThrow({ where: { id: loser.id } })).status).toBe("received");

    // Scheduled → queued when the preparation window opens (simulate: today, late slot, generous lead time)
    const winner = orders[winnerIdx];
    await admin.updatePharmacy(hms, { pharmacyId, settings: { booking: { prepLeadMinutes: 24 * 60 } } });
    await db.pfOrder.update({ where: { id: winner.id }, data: { collectionDate: new Date(`${todayISO()}T00:00:00.000Z`), collectionStart: "23:59" } });
    const fresh = await admin.getPharmacyAdmin(hms, pharmacyId);
    expect(await promoteScheduledOrders(fresh.pharmacy)).toBe(1);
    const promoted = await db.pfOrder.findUniqueOrThrow({ where: { id: winner.id }, include: { tokens: true } });
    expect(promoted.status).toBe("queued");
    expect(promoted.tokens).toHaveLength(1);
    await admin.updatePharmacy(hms, { pharmacyId, settings: { booking: { prepLeadMinutes: 60 } } });
  });

  it("issues unique tokens under simultaneous walk-ins and never reserves the same stock units twice", async () => {
    const rxs = await Promise.all([patients[5], patients[6], patients[7]].map((pid) => signedRx(pid, [{ medicineId: meds.Metformin, medicineName: "Metf 500", quantity: 4 }])));
    const walk = await Promise.all(rxs.map((rx) => booking.walkIn(hms, { pharmacyId, prescriptionId: rx.id })));
    const tokens = walk.map((w) => w.token!.tokenNo);
    expect(new Set(tokens).size).toBe(3);
    const orders = await db.pfOrder.findMany({ where: { prescriptionId: { in: rxs.map((r) => r.id) } } });
    for (const o of orders) await verifyOrder(hms, { orderId: o.id, decision: "verified" });
    // Metformin stock is 6 units; three orders want 4 each, started at the same moment.
    const preps = await Promise.all(orders.map((o) => startPreparation(hms, { orderId: o.id })));
    const reserved = await db.pfStockReservation.aggregate({ where: { medicineId: meds.Metformin, status: "active" }, _sum: { qty: true } });
    expect(reserved._sum.qty).toBe(6);
    expect(preps.map((p) => p.reserved[0].reserved).sort()).toEqual([0, 2, 4]);
    expect(preps.filter((p) => p.shortages > 0)).toHaveLength(2);
    // Partial supply needs the approval note; a fully short order cannot be marked ready.
    const full = orders.find((o, i) => preps[i].reserved[0].reserved === 4)!;
    const part = orders.find((o, i) => preps[i].reserved[0].reserved === 2)!;
    const none = orders.find((o, i) => preps[i].reserved[0].reserved === 0)!;
    const item = (o: { id: string }) => db.pfOrderItem.findFirstOrThrow({ where: { orderId: o.id } });
    await expect(completePreparation(hms, { orderId: none.id, items: [{ itemId: (await item(none)).id, preparedQty: 0 }] })).rejects.toThrow(/Nothing could be prepared/);
    await expect(completePreparation(hms, { orderId: part.id, items: [{ itemId: (await item(part)).id, preparedQty: 2 }] })).rejects.toThrow(/approval note/);
    await completePreparation(hms, { orderId: part.id, items: [{ itemId: (await item(part)).id, preparedQty: 2, shortageNote: "stock out" }], partialApprovalNote: "Manager approved; patient informed" });
    expect((await db.pfOrder.findUniqueOrThrow({ where: { id: part.id } })).fulfilment).toBe("partial");
    await completePreparation(hms, { orderId: full.id, items: [{ itemId: (await item(full)).id, preparedQty: 4 }] });
    // Cancelling the empty order releases nothing but closes the token; cancelling the full one frees its 4 units
    await queueAction(hms, { pharmacyId, tokenId: (await db.pfQueueToken.findFirstOrThrow({ where: { orderId: none.id } })).id, action: "cancel", note: "stock out, patient referred" });
    await booking.staffCancelOrder(hms, full.id, "patient left");
    const freed = await db.pfStockReservation.aggregate({ where: { medicineId: meds.Metformin, status: "active" }, _sum: { qty: true } });
    expect(freed._sum.qty).toBe(2);
    // Dashboard and display reflect the state without leaking names on the board
    const dash = await dashboard(hms, pharmacyId);
    expect(dash.stats.ready).toBeGreaterThanOrEqual(1);
    const board = await displayBoard(pharmacyId, { ctx: hms });
    expect(JSON.stringify(board)).not.toContain("Pat5");
    await expect(displayBoard(pharmacyId, { key: "wrong" })).rejects.toThrow(/display key/);
    const { key: dk } = await admin.rotateDisplayKey(hms, pharmacyId);
    expect((await displayBoard(pharmacyId, { key: dk })).pharmacy.id).toBe(pharmacyId);
  });

  it("supersedes a prepared order when the doctor amends the prescription, and refuses to dispense the obsolete version", async () => {
    const rx = await signedRx(patients[0], [{ medicineId: meds.Paracetamol, medicineName: "Para 650", quantity: 2 }]);
    const order = await orderFor(rx.id);
    await booking.walkIn(hms, { pharmacyId, prescriptionId: rx.id });
    await verifyOrder(hms, { orderId: order.id, decision: "verified" });
    await startPreparation(hms, { orderId: order.id });
    const r = await amendPrescription(hms, { prescriptionId: rx.id, hospitalId, reason: "Dose changed", lines: [{ medicineName: "Para 650", medicineId: meds.Paracetamol, dosage: "1 tab", frequency: "1-1-1", durationDays: 3, quantity: 9 }] });
    expect(r.version).toBe(2);
    expect(r.superseded).toBe(order.id);
    expect((await db.pfOrder.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("superseded");
    expect(await db.pfStockReservation.count({ where: { orderId: order.id, status: "active" } })).toBe(0);
    expect(await db.prescriptionVersion.count({ where: { prescriptionId: rx.id } })).toBe(1);
    const replacement = await orderFor(rx.id);
    expect(replacement.id).not.toBe(order.id);
    expect(replacement.prescriptionVersion).toBe(2);
    expect((await db.pfOrderItem.findFirstOrThrow({ where: { orderId: replacement.id } })).requestedQty).toBe(9);
  });

  it("imports prescriptions from an external HMIS idempotently and quarantines bad ones", async () => {
    const { connection, apiKey } = await admin.createConnection(hms, { hospitalId, kind: "rest", name: "Legacy HIS", config: { allowCreatePatient: true, pharmacyCode: "MAIN" } });
    expect(apiKey.startsWith("pfk_")).toBe(true);
    const payload = { externalId: "EXT-1", patient: { uhid: "EXT-UHID-1", fullName: "Ravi External", phone: "9333333333" }, doctor: { registrationNo: "EXT-REG-9", fullName: "Dr Ext" }, lines: [{ medicineName: "Para 650", medicineId: meds.Paracetamol, dosage: "1 tab", frequency: "1-0-1" }] };
    const a = await ingestExternalPrescription(connection, payload);
    const b = await ingestExternalPrescription(connection, payload);
    expect(a.duplicate).toBe(false);
    expect(b).toMatchObject({ duplicate: true, prescriptionId: a.prescriptionId });
    expect(await db.pfOrder.count({ where: { prescriptionId: a.prescriptionId! } })).toBe(1);
    expect((await db.prescriptionOrder.findUniqueOrThrow({ where: { id: a.prescriptionId! } })).source).toBe("external");
    await expect(ingestExternalPrescription(connection, { ...payload, externalId: "EXT-2", patient: { uhid: "EXT-UHID-2" } })).rejects.toThrow(/name is required/);
    const bad = await db.pfIntegrationEvent.findFirst({ where: { connectionId: connection.id, externalId: "EXT-2#v1" } });
    expect(bad?.status).toBe("quarantined");
    expect(bad?.error).toMatch(/name is required/);
  });

  it("enforces permissions and tenant scope on the server", async () => {
    const recep: HmsCtx = toHmsCtx({ ...shop, role: "Receptionist", realRole: "Receptionist", perms: [] });
    const order = await db.pfOrder.findFirstOrThrow({ where: { pharmacyId, status: "ready" } });
    await expect(verifyOrder(recep, { orderId: order.id, decision: "verified" })).rejects.toThrow();
    await expect(dispenseOrder(recep, { orderId: order.id, idempotencyKey: key(), identityCheck: "token" })).rejects.toThrow();
    await expect(admin.updatePharmacy(recep, { pharmacyId, name: "x" })).rejects.toThrow();
    const other: HmsCtx = { ...hms, tenantId: "00000000-0000-4000-8000-000000000000" };
    await expect(dashboard(other, pharmacyId)).rejects.toThrow(/not found/);
    await expect(trackingView("not-a-real-token")).rejects.toThrow(/not valid/);
  });

  it("books hospital credit as a credit sale and keeps a scheduled order verifiable ahead of its window", async () => {
    const rx = await signedRx(patients[2], [{ medicineId: meds.Paracetamol, medicineName: "Para 650", quantity: 2 }]);
    const order = await orderFor(rx.id);
    const p = await admin.getPharmacyAdmin(hms, pharmacyId);
    const slots = await booking.slotsFor(db, p.pharmacy, addDays(todayISO(), 2));
    await booking.staffBook(hms, { orderId: order.id, bookingType: "scheduled", slotId: slots[3].id, source: "helpdesk" });
    expect((await db.pfOrder.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("booked");
    // Prepare ahead: verification from "booked" issues the token and proceeds
    await verifyOrder(hms, { orderId: order.id, decision: "verified" });
    const after = await db.pfOrder.findUniqueOrThrow({ where: { id: order.id }, include: { tokens: true } });
    expect(after.status).toBe("verified");
    expect(after.tokens).toHaveLength(1);
    await startPreparation(hms, { orderId: order.id });
    const it = await db.pfOrderItem.findFirstOrThrow({ where: { orderId: order.id } });
    await completePreparation(hms, { orderId: order.id, items: [{ itemId: it.id, preparedQty: 2 }] });
    await billing.createInvoice(hms, { orderId: order.id });
    await billing.approveCredit(hms, { orderId: order.id, note: "Employee scheme, approval E-77" });
    const d = await dispenseOrder(hms, { orderId: order.id, idempotencyKey: key(), identityCheck: "id_proof" });
    const sale = await db.sale.findUniqueOrThrow({ where: { id: d.saleId! }, include: { customer: true } });
    expect(sale.payMode).toBe("credit");
    expect(sale.customer?.name).toContain("Pat2");
    expect(await db.payment.count({ where: { saleId: sale.id, mode: "upi" } })).toBe(0);
  });

  it("skips hand-over quietly for a hospital without a PharmaFlow pharmacy", async () => {
    await db.pfPharmacy.update({ where: { id: pharmacyId }, data: { active: false } });
    const rx = await signedRx(patients[3], [{ medicineId: meds.Paracetamol, medicineName: "Para 650", quantity: 1 }]);
    const r = await receivePrescription(rx.id);
    expect(r).toMatchObject({ skipped: "no_pharmacy", order: null });
    await db.pfPharmacy.update({ where: { id: pharmacyId }, data: { active: true } });
    expect((await receivePrescription(rx.id)).order).toBeTruthy();
  });

  it("detects no-shows after the grace period and reports real analytics", async () => {
    const ready = await db.pfOrder.findFirstOrThrow({ where: { pharmacyId, status: "ready" } });
    await db.pfOrder.update({ where: { id: ready.id }, data: { readyAt: new Date(Date.now() - 10 * 3_600_000), promisedAt: new Date(Date.now() - 10 * 3_600_000) } });
    const p = await admin.getPharmacyAdmin(hms, pharmacyId);
    expect(await detectNoShows(p.pharmacy)).toBe(1);
    expect((await db.pfOrder.findUniqueOrThrow({ where: { id: ready.id } })).status).toBe("no_show");
    expect(await db.pfStockReservation.count({ where: { orderId: ready.id, status: "active" } })).toBe(0);
    const a = await analytics(hms, pharmacyId, { from: todayISO(), to: todayISO() });
    expect(a.volume.dispensed).toBe(2); // the paid NOW order and the credit order
    expect(a.volume.noShow).toBe(1);
    expect(a.times.processingMinutes).not.toBeNull();
    expect(a.revenue.collectedPaise).toBe(20000);
  });
});
