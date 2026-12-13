import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { authorizeHms, authorizeHospitalScope, logPatientAccess, type HmsCtx } from "@/domain/hms/context";
import { HmsForbiddenError } from "@/domain/hms/permissions";
import { todayISO } from "@/lib/dates";
import { UserError } from "@/server/action";
import { writeAudit } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { log } from "@/server/log";
import { nextSeq, pad } from "@/server/sequence";
import { amendPrescriptionSchema, externalPrescriptionSchema, manualPrescriptionSchema, type ExternalPrescriptionInput, type PrescriptionLineInput } from "./contracts";
import { loadPharmacy, requirePharmacy, toRecord, type PharmacyRecord } from "./context";
import { publishPfEvent, recordOrderEvent } from "./events";
import { bookingUrl, queuePfNotification } from "./notify";
import { OPEN_ORDER_STATUSES, RESERVING_STATUSES, assertTransition } from "./state";
import { availabilityFor, classifyAvailability, releaseReservations } from "./stock";

export const newTrackingToken = () => randomBytes(24).toString("base64url");

/** Called inside the signing transaction (Doctor Desk, external connector, manual entry): publishes PRESCRIPTION_FINALIZED. */
export async function enqueuePrescriptionFinalized(tx: Tx, rx: { id: string; tenantId: string; hospitalId: string; version: number }) {
  await tx.prescriptionOrder.update({ where: { id: rx.id }, data: { transmittedAt: new Date() } });
  await publishPfEvent(tx, { tenantId: rx.tenantId, hospitalId: rx.hospitalId, pharmacyId: "", orderId: null, event: "PRESCRIPTION_FINALIZED", payload: { prescriptionId: rx.id, version: rx.version } });
}

/** Best-effort immediate hand-over after commit; the outbox retries if this throws or the process dies. */
export function handOverSoon(prescriptionId: string) {
  void receivePrescription(prescriptionId).catch((e) => log.warn("PharmaFlow immediate hand-over deferred to outbox", { prescriptionId, err: e }));
}

/** The pharmacy that serves a hospital's prescriptions: the active pharmacy flagged default in settings, else the first active one. */
export async function pharmacyForHospital(client: typeof db | Tx, tenantId: string, hospitalId: string, preferredCode?: string | null): Promise<PharmacyRecord | null> {
  const rows = await client.pfPharmacy.findMany({ where: { tenantId, hospitalId, active: true }, orderBy: { createdAt: "asc" } });
  if (!rows.length) return null;
  const byCode = preferredCode ? rows.find((r) => r.code === preferredCode) : undefined;
  return toRecord(byCode ?? rows[0]);
}

export const orderNoFor = async (tx: Tx, tenantId: string, pharmacyCode: string, pharmacyId: string, prefix = "PF") => {
  const day = todayISO().replace(/-/g, "");
  const seq = await nextSeq(tx, tenantId, `${prefix}_ORD:${pharmacyId}:${day}`);
  return `${prefix}-${pharmacyCode}-${day}-${pad(seq, 4)}`;
};

/**
 * Idempotent hand-over of a finalised prescription into the pharmacy: creates the PfOrder (status received), snapshots
 * availability, notifies the patient with the booking link and marks the prescription received. Safe to call twice:
 * the partial unique index on PfOrder(prescriptionId) makes the second call return the existing order.
 */
export async function receivePrescription(prescriptionId: string, opts: { pharmacyCode?: string | null } = {}) {
  const rx = await db.prescriptionOrder.findUnique({ where: { id: prescriptionId }, include: { lines: true, patient: { select: { id: true, fullName: true, phone: true, email: true, uhid: true } }, doctor: { select: { fullName: true, departmentId: true } } } });
  if (!rx) throw new UserError("Prescription not found.");
  if (!rx.isSigned || ["draft", "cancelled", "superseded"].includes(rx.status)) {
    return { skipped: "not_finalised" as const, order: null };
  }
  const existing = await db.pfOrder.findFirst({ where: { prescriptionId: rx.id, status: { in: [...OPEN_ORDER_STATUSES] } } });
  if (existing) return { skipped: "exists" as const, order: existing };
  if (rx.lines.every((l) => l.dispensedQty >= l.quantity)) return { skipped: "fully_dispensed" as const, order: null };

  const pharmacy = await pharmacyForHospital(db, rx.tenantId, rx.hospitalId, opts.pharmacyCode);
  if (!pharmacy) {
    log.warn("PharmaFlow: hospital has no active pharmacy; prescription waits", { prescriptionId, hospitalId: rx.hospitalId });
    throw new UserError("No active PharmaFlow pharmacy is configured for this hospital.");
  }

  const medIds = rx.lines.map((l) => l.medicineId).filter((x): x is string => !!x);
  const avail = await availabilityFor(db, rx.tenantId, pharmacy.branchId, medIds);
  const meds = medIds.length ? await db.medicine.findMany({ where: { id: { in: medIds } }, select: { id: true, packSize: true, allowLoose: true, strength: true } }) : [];

  try {
    const order = await db.$transaction(async (tx) => {
      const orderNo = await orderNoFor(tx, rx.tenantId, pharmacy.code, pharmacy.id);
      const order = await tx.pfOrder.create({
        data: {
          tenantId: rx.tenantId,
          hospitalId: rx.hospitalId,
          pharmacyId: pharmacy.id,
          prescriptionId: rx.id,
          prescriptionVersion: rx.version,
          patientId: rx.patientId,
          orderNo,
          status: "received",
          source: rx.source,
          trackingToken: newTrackingToken(),
          items: {
            create: rx.lines
              .filter((l) => l.dispensedQty < l.quantity)
              .map((l) => {
                const med = meds.find((m) => m.id === l.medicineId);
                const unit = med && med.allowLoose && med.packSize > 1 ? "loose" : "pack";
                const need = l.quantity - l.dispensedQty;
                const units = unit === "pack" ? need * (med?.packSize ?? 1) : need;
                const a = l.medicineId ? avail.get(l.medicineId) : undefined;
                return {
                  tenantId: rx.tenantId,
                  prescriptionLineId: l.id,
                  medicineId: l.medicineId,
                  medicineName: l.medicineName,
                  genericName: l.genericName,
                  strength: l.strength ?? med?.strength ?? null,
                  dosage: l.dosage,
                  frequency: l.frequency,
                  durationDays: l.durationDays,
                  instructions: l.instructions,
                  requestedQty: need,
                  unit,
                  availability: a ? classifyAvailability(a.free, units) : "unknown",
                };
              }),
          },
        },
      });
      await tx.prescriptionOrder.update({ where: { id: rx.id }, data: { status: "received_by_pharmacy", pharmacyReceivedAt: new Date(), transmittedAt: rx.transmittedAt ?? new Date() } });
      await recordOrderEvent(tx, { tenantId: rx.tenantId, pharmacyId: pharmacy.id, orderId: order.id, kind: "order", action: "received", toStatus: "received", note: `Rx ${rx.rxNo} v${rx.version} from ${rx.source}` });
      await publishPfEvent(tx, { tenantId: rx.tenantId, hospitalId: rx.hospitalId, pharmacyId: pharmacy.id, orderId: order.id, event: "PRESCRIPTION_RECEIVED", payload: { prescriptionId: rx.id, version: rx.version, orderNo } });
      await queuePfNotification(tx, {
        tenantId: rx.tenantId,
        hospitalId: rx.hospitalId,
        pharmacyId: pharmacy.id,
        orderId: order.id,
        settings: pharmacy.settings,
        event: "prescription_received",
        patient: rx.patient,
        vars: { hospital: hospitalName(pharmacy), pharmacy: pharmacy.name, patient: rx.patient.fullName, orderNo, link: bookingUrl(order.trackingToken) },
      });
      return order;
    });
    return { skipped: null, order };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const again = await db.pfOrder.findFirst({ where: { prescriptionId: rx.id, status: { in: [...OPEN_ORDER_STATUSES] } } });
      if (again) return { skipped: "exists" as const, order: again };
    }
    throw e;
  }
}

export function hospitalName(p: PharmacyRecord) {
  return p.settings.notifications.hospitalDisplayName || p.name;
}

async function upsertLines(tx: Tx, tenantId: string, prescriptionId: string, lines: PrescriptionLineInput[]) {
  await tx.prescriptionLine.deleteMany({ where: { prescriptionId, tenantId } });
  await tx.prescriptionLine.createMany({
    data: lines.map((l) => ({
      tenantId,
      prescriptionId,
      medicineId: l.medicineId ?? null,
      medicineName: l.medicineName,
      genericName: l.genericName || null,
      strength: l.strength || null,
      dosageForm: l.dosageForm || null,
      dosage: l.dosage,
      frequency: l.frequency,
      route: l.route,
      durationDays: l.durationDays,
      quantity: l.quantity,
      instructions: l.instructions || null,
      refills: l.refills,
    })),
  });
}

/**
 * Controlled amendment of a signed prescription by its prescriber (or a user with hms.encounter.sign). The previous
 * content is snapshotted as a PrescriptionVersion, the version number rises, and the pharmacy order follows: items are
 * refreshed when nothing has been prepared yet; a prepared order is superseded by a fresh one so no pharmacist can
 * dispense from an obsolete version.
 */
export async function amendPrescription(ctx: HmsCtx, raw: unknown) {
  const i = amendPrescriptionSchema.parse(raw);
  authorizeHms(ctx, "hms.encounter.sign", { write: true });
  const rx = await db.prescriptionOrder.findFirst({ where: { id: i.prescriptionId, tenantId: ctx.tenantId, hospitalId: i.hospitalId }, include: { lines: true, doctor: { select: { userId: true, fullName: true } } } });
  if (!rx) throw new UserError("Prescription not found.");
  if (!rx.isSigned) throw new UserError("Only a signed prescription needs an amendment; edit the draft instead.");
  if (["dispensed", "cancelled", "superseded"].includes(rx.status)) throw new UserError(`Prescription ${rx.rxNo} is ${rx.status} and cannot be amended.`);
  if (rx.doctor.userId && rx.doctor.userId !== ctx.userId && !ctx.hmsPerms.has("hms.org.manage")) throw new HmsForbiddenError("hms.encounter.sign", "Only the prescribing doctor can amend this prescription.");
  await authorizeHospitalScope(db, ctx, { perm: "hms.encounter.sign", hospitalId: rx.hospitalId, patientId: rx.patientId, write: true });

  const result = await db.$transaction(async (tx) => {
    await tx.prescriptionVersion.create({
      data: { tenantId: ctx.tenantId, prescriptionId: rx.id, version: rx.version, reason: i.reason, createdBy: ctx.userId, createdByName: ctx.userName, snapshot: { status: rx.status, notes: rx.notes, lines: rx.lines } as unknown as Prisma.InputJsonValue },
    });
    const nextVersion = rx.version + 1;
    await upsertLines(tx, ctx.tenantId, rx.id, i.lines);
    const nextStatus = ["draft", "signed", "cancelled", "superseded"].includes(rx.status) ? rx.status : "sent_to_pharmacy";
    await tx.prescriptionOrder.update({ where: { id: rx.id }, data: { version: nextVersion, notes: i.notes ?? rx.notes, amendedAt: new Date(), status: nextStatus, signedAt: new Date(), signedBy: ctx.userId, signedByName: ctx.userName } });
    await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "E-prescription amended", entity: "prescription_order", entityId: rx.id, detail: `${rx.rxNo} v${rx.version} → v${nextVersion}: ${i.reason}`, ip: ctx.ip ?? null });

    const open = await tx.pfOrder.findFirst({ where: { prescriptionId: rx.id, status: { in: [...OPEN_ORDER_STATUSES] } }, include: { pharmacy: true, bookings: { where: { status: { in: ["confirmed", "rescheduled"] } } } } });
    let superseded: string | null = null;
    if (open) {
      const pharmacy = toRecord(open.pharmacy);
      if (RESERVING_STATUSES.includes(open.status as never) || ["verified", "verifying", "clarification"].includes(open.status)) {
        // Work already done on the old version: close it and let the pharmacy restart from the new content.
        assertTransition(open.status, "superseded");
        await releaseReservations(tx, open.id, "prescription amended", { tenantId: ctx.tenantId, pharmacyId: pharmacy.id, actorId: ctx.userId, actorName: ctx.userName });
        await tx.pfOrder.update({ where: { id: open.id }, data: { status: "superseded", version: { increment: 1 } } });
        await tx.pfQueueToken.updateMany({ where: { orderId: open.id, status: { in: ["waiting", "called", "in_progress", "ready"] } }, data: { status: "cancelled" } });
        await recordOrderEvent(tx, { tenantId: ctx.tenantId, pharmacyId: pharmacy.id, orderId: open.id, kind: "order", action: "superseded", fromStatus: open.status, toStatus: "superseded", actorId: ctx.userId, actorName: ctx.userName, note: `Rx amended to v${nextVersion}: ${i.reason}` });
        superseded = open.id;
      } else {
        // Nothing prepared yet: refresh the items in place and keep the booking.
        const meds = await tx.medicine.findMany({ where: { id: { in: i.lines.map((l) => l.medicineId).filter((x): x is string => !!x) } }, select: { id: true, packSize: true, allowLoose: true, strength: true } });
        const newLines = await tx.prescriptionLine.findMany({ where: { prescriptionId: rx.id } });
        const avail = await availabilityFor(tx, ctx.tenantId, pharmacy.branchId, newLines.map((l) => l.medicineId).filter((x): x is string => !!x), open.id);
        await tx.pfOrderItem.deleteMany({ where: { orderId: open.id } });
        await tx.pfOrderItem.createMany({
          data: newLines.map((l) => {
            const med = meds.find((m) => m.id === l.medicineId);
            const unit = med && med.allowLoose && med.packSize > 1 ? "loose" : "pack";
            const units = unit === "pack" ? l.quantity * (med?.packSize ?? 1) : l.quantity;
            const a = l.medicineId ? avail.get(l.medicineId) : undefined;
            return { tenantId: ctx.tenantId, orderId: open.id, prescriptionLineId: l.id, medicineId: l.medicineId, medicineName: l.medicineName, genericName: l.genericName, strength: l.strength ?? med?.strength ?? null, dosage: l.dosage, frequency: l.frequency, durationDays: l.durationDays, instructions: l.instructions, requestedQty: l.quantity, unit, availability: a ? classifyAvailability(a.free, units) : "unknown" };
          }),
        });
        await tx.pfOrder.update({ where: { id: open.id }, data: { prescriptionVersion: nextVersion, version: { increment: 1 } } });
        await recordOrderEvent(tx, { tenantId: ctx.tenantId, pharmacyId: pharmacy.id, orderId: open.id, kind: "order", action: "prescription_updated", actorId: ctx.userId, actorName: ctx.userName, note: `Rx v${nextVersion}: ${i.reason}` });
        await publishPfEvent(tx, { tenantId: ctx.tenantId, hospitalId: rx.hospitalId, pharmacyId: pharmacy.id, orderId: open.id, event: "PRESCRIPTION_UPDATED", payload: { prescriptionId: rx.id, version: nextVersion } });
      }
    }
    if (nextStatus === "sent_to_pharmacy") await enqueuePrescriptionFinalized(tx, { id: rx.id, tenantId: ctx.tenantId, hospitalId: rx.hospitalId, version: nextVersion });
    return { version: nextVersion, superseded };
  });
  if (result.superseded) handOverSoon(rx.id);
  return result;
}

/** Prescriber cancels a signed prescription: the pharmacy order closes and reservations are released. */
export async function cancelPrescription(ctx: HmsCtx, input: { prescriptionId: string; hospitalId: string; reason: string }) {
  authorizeHms(ctx, "hms.encounter.sign", { write: true });
  const rx = await db.prescriptionOrder.findFirst({ where: { id: input.prescriptionId, tenantId: ctx.tenantId, hospitalId: input.hospitalId }, include: { doctor: { select: { userId: true } } } });
  if (!rx) throw new UserError("Prescription not found.");
  if (rx.doctor.userId && rx.doctor.userId !== ctx.userId && !ctx.hmsPerms.has("hms.org.manage")) throw new HmsForbiddenError("hms.encounter.sign", "Only the prescribing doctor can cancel this prescription.");
  if (["dispensed", "partially_dispensed"].includes(rx.status)) throw new UserError("Medicines were already dispensed against this prescription; it cannot be cancelled.");
  await authorizeHospitalScope(db, ctx, { perm: "hms.encounter.sign", hospitalId: rx.hospitalId, patientId: rx.patientId, write: true });
  return db.$transaction(async (tx) => {
    await tx.prescriptionOrder.update({ where: { id: rx.id }, data: { status: "cancelled", cancelledAt: new Date(), cancelReason: input.reason } });
    const open = await tx.pfOrder.findFirst({ where: { prescriptionId: rx.id, status: { in: [...OPEN_ORDER_STATUSES] } }, include: { pharmacy: true, patient: { select: { id: true, fullName: true, phone: true, email: true } } } });
    if (open) {
      const pharmacy = toRecord(open.pharmacy);
      assertTransition(open.status, "cancelled");
      await releaseReservations(tx, open.id, "prescription cancelled", { tenantId: ctx.tenantId, pharmacyId: pharmacy.id, actorId: ctx.userId, actorName: ctx.userName });
      await tx.pfOrder.update({ where: { id: open.id }, data: { status: "cancelled", cancelledAt: new Date(), cancelReason: input.reason, version: { increment: 1 } } });
      await tx.pfBooking.updateMany({ where: { orderId: open.id, status: { in: ["confirmed", "rescheduled"] } }, data: { status: "cancelled", cancelReason: input.reason } });
      await tx.pfQueueToken.updateMany({ where: { orderId: open.id, status: { in: ["waiting", "called", "in_progress", "ready"] } }, data: { status: "cancelled" } });
      await recordOrderEvent(tx, { tenantId: ctx.tenantId, pharmacyId: pharmacy.id, orderId: open.id, kind: "order", action: "cancelled", fromStatus: open.status, toStatus: "cancelled", actorId: ctx.userId, actorName: ctx.userName, note: input.reason });
      await publishPfEvent(tx, { tenantId: ctx.tenantId, hospitalId: rx.hospitalId, pharmacyId: pharmacy.id, orderId: open.id, event: "ORDER_CANCELLED", payload: { reason: input.reason } });
      await queuePfNotification(tx, { tenantId: ctx.tenantId, hospitalId: rx.hospitalId, pharmacyId: pharmacy.id, orderId: open.id, settings: pharmacy.settings, event: "booking_cancelled", patient: open.patient, vars: { hospital: hospitalName(pharmacy), pharmacy: pharmacy.name, orderNo: open.orderNo, link: bookingUrl(open.trackingToken) } });
    }
    await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "E-prescription cancelled", entity: "prescription_order", entityId: rx.id, detail: `${rx.rxNo}: ${input.reason}`, ip: ctx.ip ?? null });
    return { ok: true };
  });
}

/** Finds or creates the external prescriber's DoctorProfile and an encounter shell for a prescription that did not come from Doctor Desk. */
async function externalEncounter(tx: Tx, p: { tenantId: string; hospitalId: string; organizationId: string }, patientId: string, doctor: { registrationNo: string; fullName?: string | null; departmentName?: string | null; doctorId?: string | null }, createdBy: string, type: "external" | "manual") {
  let doc = doctor.doctorId
    ? await tx.doctorProfile.findFirst({ where: { id: doctor.doctorId, tenantId: p.tenantId } })
    : await tx.doctorProfile.findFirst({ where: { organizationId: p.organizationId, registrationNo: doctor.registrationNo } });
  const depts = await tx.hospitalDepartment.findMany({ where: { hospitalId: p.hospitalId, active: true }, orderBy: { createdAt: "asc" } });
  const dept = depts.find((d) => doctor.departmentName && d.name.toLowerCase() === doctor.departmentName.toLowerCase()) ?? depts.find((d) => d.category === "pharmacy") ?? depts[0];
  if (!dept) throw new UserError("The hospital has no departments; create one before importing prescriptions.");
  if (!doc) {
    doc = await tx.doctorProfile.create({
      data: { tenantId: p.tenantId, organizationId: p.organizationId, primaryHospitalId: p.hospitalId, departmentId: dept.id, fullName: doctor.fullName?.trim() || `Dr ${doctor.registrationNo}`, qualification: type === "external" ? "External prescriber" : "Paper prescription", specialization: "External", registrationNo: doctor.registrationNo, status: "active" },
    });
  }
  const year = todayISO().slice(0, 4);
  const org = await tx.hospitalOrganization.findUniqueOrThrow({ where: { id: p.organizationId }, select: { code: true } });
  const seq = await nextSeq(tx, p.tenantId, `ENC:${org.code}:${year}`);
  const enc = await tx.clinicalEncounter.create({
    data: { tenantId: p.tenantId, organizationId: p.organizationId, hospitalId: p.hospitalId, departmentId: doc.departmentId, doctorId: doc.id, patientId, encounterNo: `ENC-${year}-${pad(seq, 6)}`, encounterType: type, status: "signed", signedAt: new Date(), signedBy: createdBy, createdBy },
  });
  return { doc, enc };
}

async function createSignedPrescription(tx: Tx, p: { tenantId: string; hospitalId: string; organizationId: string }, enc: { id: string; patientId: string; doctorId: string }, lines: PrescriptionLineInput[], meta: { source: "external" | "manual"; externalRef?: string | null; notes?: string | null; signedBy: string; signedByName: string; version?: number }) {
  const year = todayISO().slice(0, 4);
  const seq = await nextSeq(tx, p.tenantId, `RX:${p.organizationId}:${year}`);
  const rxNo = `RX-${year}-${pad(seq, 6)}`;
  const allergies = await tx.patientAllergy.findMany({ where: { tenantId: p.tenantId, patientId: enc.patientId, active: true }, select: { allergenName: true } });
  const warnings = allergies.flatMap((a) => lines.filter((l) => `${l.medicineName} ${l.genericName ?? ""}`.toLowerCase().includes(a.allergenName.toLowerCase())).map((l) => `${l.medicineName} matches recorded allergy ${a.allergenName}`));
  const rx = await tx.prescriptionOrder.create({
    data: {
      tenantId: p.tenantId, organizationId: p.organizationId, hospitalId: p.hospitalId, encounterId: enc.id, patientId: enc.patientId, doctorId: enc.doctorId, rxNo,
      status: "sent_to_pharmacy", isSigned: true, signedAt: new Date(), signedBy: meta.signedBy, signedByName: meta.signedByName,
      source: meta.source, externalRef: meta.externalRef ?? null, notes: meta.notes ?? null, allergyWarnings: warnings, version: meta.version ?? 1,
    },
  });
  await upsertLines(tx, p.tenantId, rx.id, lines);
  return rx;
}

/**
 * Authorised manual entry of a paper prescription (standalone mode, or a patient without a digital prescription).
 * Requires the operate permission plus a verification note that is kept in the audit trail. A kiosk never calls this.
 */
export async function createManualPrescription(ctx: HmsCtx, raw: unknown) {
  const i = manualPrescriptionSchema.parse(raw);
  const pharmacy = await requirePharmacy(db, ctx, i.pharmacyId, "hms.pharmaflow.operate", { write: true, patientId: i.patientId });
  if (!ctx.hmsPerms.has("hms.pharmacy.dispense")) throw new HmsForbiddenError("hms.pharmacy.dispense", "Only a pharmacist may enter a paper prescription.");
  if (!i.doctorId && !i.externalDoctorReg) throw new UserError("Choose the prescribing doctor or enter their registration number.");
  const rxId = await db.$transaction(async (tx) => {
    const hospital = await tx.hospital.findUniqueOrThrow({ where: { id: pharmacy.hospitalId }, select: { organizationId: true } });
    const patient = await tx.patient.findFirst({ where: { id: i.patientId, tenantId: ctx.tenantId, status: "active" } });
    if (!patient) throw new UserError("Patient not found.");
    const p = { tenantId: ctx.tenantId, hospitalId: pharmacy.hospitalId, organizationId: hospital.organizationId };
    const { enc } = await externalEncounter(tx, p, patient.id, { registrationNo: i.externalDoctorReg ?? "", fullName: i.externalDoctorName, doctorId: i.doctorId }, ctx.userId, "manual");
    const rx = await createSignedPrescription(tx, p, enc, i.lines, { source: "manual", notes: i.notes, signedBy: ctx.userId, signedByName: ctx.userName });
    await logPatientAccess(tx, { tenantId: ctx.tenantId, hospitalId: pharmacy.hospitalId, patientId: patient.id, userId: ctx.userId, userName: ctx.userName, accessType: "edit", resource: "prescription_manual_entry", resourceId: rx.id, reason: i.verificationNote, ip: ctx.ip });
    await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "Paper prescription entered at pharmacy", entity: "prescription_order", entityId: rx.id, detail: `${rx.rxNo} · ${i.lines.length} line(s) · ${i.verificationNote}`, ip: ctx.ip ?? null });
    await enqueuePrescriptionFinalized(tx, { id: rx.id, tenantId: ctx.tenantId, hospitalId: pharmacy.hospitalId, version: 1 });
    return rx.id;
  });
  const r = await receivePrescription(rxId, { pharmacyCode: pharmacy.code });
  return { prescriptionId: rxId, order: r.order };
}

/**
 * Inbound prescription from an external HMIS through an authenticated connector. Idempotent on (connection, externalId):
 * a repeated event is acknowledged without creating anything; a higher `version` for a known externalId is treated as an
 * amendment. Failures are stored on the integration event and surfaced in integration health, never discarded.
 */
export async function ingestExternalPrescription(connection: { id: string; tenantId: string; hospitalId: string; kind: string; config: unknown }, raw: unknown) {
  const i: ExternalPrescriptionInput = externalPrescriptionSchema.parse(raw);
  const externalId = `${i.externalId}#v${i.version}`;
  const existing = await db.pfIntegrationEvent.findUnique({ where: { connectionId_externalId: { connectionId: connection.id, externalId } } });
  if (existing?.status === "processed") return { duplicate: true, prescriptionId: existing.prescriptionId, orderId: existing.orderId };
  const evt = existing ?? (await db.pfIntegrationEvent.create({ data: { tenantId: connection.tenantId, connectionId: connection.id, externalId, eventType: "prescription", payload: i as unknown as Prisma.InputJsonValue, status: "received" } }));
  try {
    const cfg = (connection.config ?? {}) as { allowCreatePatient?: boolean; pharmacyCode?: string };
    const rxId = await db.$transaction(async (tx) => {
      const hospital = await tx.hospital.findFirstOrThrow({ where: { id: connection.hospitalId, tenantId: connection.tenantId }, select: { organizationId: true, id: true } });
      let patient = await tx.patient.findUnique({ where: { organizationId_uhid: { organizationId: hospital.organizationId, uhid: i.patient.uhid } } });
      if (!patient) {
        if (!cfg.allowCreatePatient) throw new UserError(`Patient UHID ${i.patient.uhid} is not registered in this hospital. Register the patient or enable patient creation on the connector.`);
        if (!i.patient.fullName) throw new UserError("Patient name is required to register a new patient from the connector.");
        const [first, ...rest] = i.patient.fullName.split(/\s+/);
        patient = await tx.patient.create({
          data: { tenantId: connection.tenantId, organizationId: hospital.organizationId, registeredHospitalId: hospital.id, uhid: i.patient.uhid, firstName: first, lastName: rest.join(" ") || null, fullName: i.patient.fullName, gender: i.patient.gender ?? "unknown", phone: i.patient.phone ?? null, dob: i.patient.dob ? new Date(`${i.patient.dob}T00:00:00.000Z`) : null, qrToken: randomBytes(16).toString("base64url"), createdBy: `connector:${connection.id}` },
        });
      }
      const prior = i.version > 1 ? await tx.prescriptionOrder.findFirst({ where: { tenantId: connection.tenantId, hospitalId: hospital.id, source: "external", externalRef: i.externalId, status: { notIn: ["cancelled", "superseded"] } }, include: { lines: true } }) : null;
      const p = { tenantId: connection.tenantId, hospitalId: hospital.id, organizationId: hospital.organizationId };
      if (prior) {
        await tx.prescriptionVersion.create({ data: { tenantId: p.tenantId, prescriptionId: prior.id, version: prior.version, reason: `Amended by ${connection.kind} connector`, createdBy: `connector:${connection.id}`, createdByName: connection.kind, snapshot: { status: prior.status, notes: prior.notes, lines: prior.lines } as unknown as Prisma.InputJsonValue } });
        await upsertLines(tx, p.tenantId, prior.id, i.lines);
        await tx.prescriptionOrder.update({ where: { id: prior.id }, data: { version: i.version, amendedAt: new Date(), notes: i.notes ?? prior.notes, status: prior.status === "dispensed" ? prior.status : "sent_to_pharmacy" } });
        const open = await tx.pfOrder.findFirst({ where: { prescriptionId: prior.id, status: { in: [...OPEN_ORDER_STATUSES] } }, include: { pharmacy: true } });
        if (open) {
          const pharmacy = toRecord(open.pharmacy);
          await releaseReservations(tx, open.id, "prescription amended by connector", { tenantId: p.tenantId, pharmacyId: pharmacy.id });
          await tx.pfOrder.update({ where: { id: open.id }, data: { status: "superseded", version: { increment: 1 } } });
          await tx.pfQueueToken.updateMany({ where: { orderId: open.id, status: { in: ["waiting", "called", "in_progress", "ready"] } }, data: { status: "cancelled" } });
          await recordOrderEvent(tx, { tenantId: p.tenantId, pharmacyId: pharmacy.id, orderId: open.id, kind: "integration", action: "superseded", fromStatus: open.status, toStatus: "superseded", note: `${connection.kind}: ${i.externalId} v${i.version}` });
        }
        await enqueuePrescriptionFinalized(tx, { id: prior.id, tenantId: p.tenantId, hospitalId: p.hospitalId, version: i.version });
        return prior.id;
      }
      const { enc } = await externalEncounter(tx, p, patient.id, { registrationNo: i.doctor.registrationNo, fullName: i.doctor.fullName, departmentName: i.doctor.department }, `connector:${connection.id}`, "external");
      const rx = await createSignedPrescription(tx, p, enc, i.lines, { source: "external", externalRef: i.externalId, notes: i.notes, signedBy: `connector:${connection.id}`, signedByName: i.doctor.fullName ?? connection.kind, version: i.version });
      await enqueuePrescriptionFinalized(tx, { id: rx.id, tenantId: p.tenantId, hospitalId: p.hospitalId, version: i.version });
      return rx.id;
    });
    const r = await receivePrescription(rxId, { pharmacyCode: i.pharmacyCode ?? cfg.pharmacyCode ?? null });
    await db.pfIntegrationEvent.update({ where: { id: evt.id }, data: { status: "processed", prescriptionId: rxId, orderId: r.order?.id ?? null, processedAt: new Date(), attempts: { increment: 1 }, error: null } });
    await db.pfIntegrationConnection.update({ where: { id: connection.id }, data: { lastEventAt: new Date(), lastSuccessAt: new Date(), lastError: null, status: "active" } });
    return { duplicate: false, prescriptionId: rxId, orderId: r.order?.id ?? null };
  } catch (e) {
    const msg = e instanceof Error ? e.message.slice(0, 400) : "Import failed";
    await db.pfIntegrationEvent.update({ where: { id: evt.id }, data: { status: e instanceof UserError ? "quarantined" : "failed", error: msg, attempts: { increment: 1 } } });
    await db.pfIntegrationConnection.update({ where: { id: connection.id }, data: { lastEventAt: new Date(), lastError: msg, lastErrorAt: new Date(), status: "error" } });
    throw e;
  }
}

/** Retries a failed/quarantined integration event after the cause was fixed (authorised manual recovery). */
export async function retryIntegrationEvent(ctx: HmsCtx, eventId: string) {
  authorizeHms(ctx, "hms.pharmaflow.manage", { write: true });
  const evt = await db.pfIntegrationEvent.findFirst({ where: { id: eventId, tenantId: ctx.tenantId }, include: { connection: true } });
  if (!evt) throw new UserError("Integration event not found.");
  await authorizeHospitalScope(db, ctx, { perm: "hms.pharmaflow.manage", hospitalId: evt.connection.hospitalId, write: true });
  if (evt.status === "processed") return { duplicate: true };
  await db.pfIntegrationEvent.update({ where: { id: evt.id }, data: { status: "received", error: null } });
  return ingestExternalPrescription(evt.connection, evt.payload);
}

/** Resolves a connector from its API key (constant-time hash comparison happens in the DB lookup of the hash). */
export async function connectionForApiKey(apiKey: string | null) {
  if (!apiKey || !apiKey.startsWith("pfk_")) return null;
  const { createHash } = await import("node:crypto");
  const c = await db.pfIntegrationConnection.findUnique({ where: { apiKeyHash: createHash("sha256").update(apiKey).digest("hex") } });
  return c && c.status !== "paused" ? c : null;
}

/** Orders for a prescriber's own prescriptions, with dispensing feedback (doctor view). */
export async function prescriberFeedback(ctx: HmsCtx, hospitalId: string, take = 40) {
  authorizeHms(ctx, "hms.encounter.write");
  await authorizeHospitalScope(db, ctx, { perm: "hms.encounter.write", hospitalId });
  const profile = await db.doctorProfile.findUnique({ where: { userId: ctx.userId }, select: { id: true } });
  if (!profile) return [];
  return db.pfOrder.findMany({
    where: { tenantId: ctx.tenantId, hospitalId, prescription: { doctorId: profile.id } },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, orderNo: true, status: true, paymentStatus: true, fulfilment: true, clarificationNote: true, createdAt: true, dispensedAt: true, prescription: { select: { rxNo: true, version: true } }, patient: { select: { uhid: true, fullName: true } }, items: { select: { medicineName: true, requestedQty: true, dispensedQty: true, status: true, availability: true, shortageNote: true } } },
  });
}

export { loadPharmacy };
