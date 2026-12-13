import { randomBytes } from "node:crypto";
import { authorizeHms, authorizeHospitalScope, type HmsCtx } from "@/domain/hms/context";
import { UserError } from "@/server/action";
import { writeAudit } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { addDays } from "@/lib/dates";
import {
  assignStaffSchema,
  createConnectionSchema,
  createPharmacySchema,
  generateSlotsSchema,
  setCounterStatusSchema,
  updatePharmacySchema,
  updateSlotSchema,
  upsertCategorySchema,
  upsertCounterSchema,
  upsertTemplateSchema,
} from "./contracts";
import { requirePharmacy, toRecord, visiblePharmacies } from "./context";
import { parseSettings, pfSettingsSchema, slotTimesFor } from "./settings";

/** Starter categories for a new pharmacy. Hospitals rename, add or remove them freely; nothing else refers to these codes. */
export const STARTER_CATEGORIES = [
  { code: "GEN", name: "General", tokenPrefix: "G", priorityRank: 4, isDefault: true, color: "teal" },
  { code: "SR", name: "Senior Citizen", tokenPrefix: "S", priorityRank: 3, isDefault: false, color: "blue" },
  { code: "PRI", name: "Priority", tokenPrefix: "P", priorityRank: 2, isDefault: false, color: "amber" },
  { code: "EMG", name: "Emergency", tokenPrefix: "E", priorityRank: 1, isDefault: false, color: "red" },
  { code: "SCH", name: "Scheduled Collection", tokenPrefix: "C", priorityRank: 4, isDefault: false, color: "purple" },
] as const;

import { keyDigest } from "./keys";

export async function listPharmacies(ctx: HmsCtx) {
  const pharmacies = await visiblePharmacies(db, ctx);
  if (pharmacies.length === 0) return [];
  const hospitals = await db.hospital.findMany({ where: { id: { in: pharmacies.map((p) => p.hospitalId) } }, select: { id: true, name: true, code: true } });
  const counters = await db.pfCounter.groupBy({ by: ["pharmacyId"], where: { pharmacyId: { in: pharmacies.map((p) => p.id) }, active: true }, _count: { _all: true } });
  return pharmacies.map((p) => ({
    ...p,
    hospital: hospitals.find((h) => h.id === p.hospitalId) ?? null,
    counterCount: counters.find((c) => c.pharmacyId === p.id)?._count._all ?? 0,
  }));
}

export async function createPharmacy(ctx: HmsCtx, raw: unknown) {
  const i = createPharmacySchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.pharmaflow.manage", hospitalId: i.hospitalId, write: true });
  return db.$transaction(async (tx) => {
    const hospital = await tx.hospital.findFirst({ where: { id: i.hospitalId, tenantId: ctx.tenantId } });
    if (!hospital) throw new UserError("Hospital not found.");
    let branchId = i.branchId ?? hospital.branchId ?? null;
    if (!branchId) {
      const b = await tx.branch.findFirst({ where: { tenantId: ctx.tenantId, active: true }, orderBy: { createdAt: "asc" }, select: { id: true } });
      if (!b) throw new UserError("No inventory branch exists for this hospital. Create a branch first.");
      branchId = b.id;
    } else {
      const b = await tx.branch.findFirst({ where: { id: branchId, tenantId: ctx.tenantId } });
      if (!b) throw new UserError("Inventory branch not found.");
    }
    const existing = await tx.pfPharmacy.findUnique({ where: { hospitalId_code: { hospitalId: i.hospitalId, code: i.code } } });
    if (existing) throw new UserError(`Pharmacy code ${i.code} already exists in this hospital.`);
    const p = await tx.pfPharmacy.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        branchId,
        code: i.code,
        name: i.name,
        location: i.location ?? null,
        timezone: i.timezone,
        settings: pfSettingsSchema.parse({}) as object,
        categories: { create: STARTER_CATEGORIES.map((c) => ({ tenantId: ctx.tenantId, ...c })) },
        counters: { create: [{ tenantId: ctx.tenantId, number: 1, name: "Counter 1" }] },
      },
    });
    await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow pharmacy created", entity: "PfPharmacy", entityId: p.id, detail: `${p.code} · ${p.name}`, ip: ctx.ip ?? null });
    return toRecord(p);
  });
}

export async function updatePharmacy(ctx: HmsCtx, raw: unknown) {
  const i = updatePharmacySchema.parse(raw);
  const p = await requirePharmacy(db, ctx, i.pharmacyId, "hms.pharmaflow.manage", { write: true });
  const merged = i.settings ? pfSettingsSchema.parse(deepMerge(p.settings as unknown as Record<string, unknown>, i.settings as Record<string, unknown>)) : undefined;
  return db.$transaction(async (tx) => {
    const row = await tx.pfPharmacy.update({
      where: { id: p.id },
      data: {
        ...(i.name !== undefined ? { name: i.name } : {}),
        ...(i.location !== undefined ? { location: i.location } : {}),
        ...(i.timezone !== undefined ? { timezone: i.timezone } : {}),
        ...(i.active !== undefined ? { active: i.active } : {}),
        ...(merged ? { settings: merged as object } : {}),
        version: { increment: 1 },
      },
    });
    await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow pharmacy settings updated", entity: "PfPharmacy", entityId: p.id, detail: Object.keys(i).filter((k) => k !== "pharmacyId").join(", "), ip: ctx.ip ?? null, after: merged ? { settings: merged } : undefined });
    return toRecord(row);
  });
}

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** Merges a settings patch into the stored settings. Only own, non-prototype keys are written; the result is re-validated by the schema. */
function deepMerge(base: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || UNSAFE_KEYS.has(k) || !Object.prototype.hasOwnProperty.call(patch, k)) continue;
    const cur = out[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) && cur && typeof cur === "object" && !Array.isArray(cur) ? deepMerge(cur as Record<string, unknown>, v as Record<string, unknown>) : v;
  }
  return out;
}

/** Rotates the waiting-area display key. The key is shown once; only its hash is stored. */
export async function rotateDisplayKey(ctx: HmsCtx, pharmacyId: string) {
  const p = await requirePharmacy(db, ctx, pharmacyId, "hms.pharmaflow.manage", { write: true });
  const key = randomBytes(18).toString("base64url");
  await db.pfPharmacy.update({ where: { id: p.id }, data: { displayTokenHash: keyDigest(key) } });
  await writeAudit(db, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow display key rotated", entity: "PfPharmacy", entityId: p.id, ip: ctx.ip ?? null });
  return { key, url: `/pharmacy/display/${p.id}?key=${key}` };
}

export async function getPharmacyAdmin(ctx: HmsCtx, pharmacyId: string) {
  const p = await requirePharmacy(db, ctx, pharmacyId, "hms.pharmaflow.view");
  const [hospital, branch, categories, counters, staff, templates, connections, users, slotsAhead] = await Promise.all([
    db.hospital.findUnique({ where: { id: p.hospitalId }, select: { id: true, name: true, code: true } }),
    db.branch.findUnique({ where: { id: p.branchId }, select: { id: true, name: true, code: true } }),
    db.pfQueueCategory.findMany({ where: { pharmacyId: p.id }, orderBy: [{ priorityRank: "asc" }, { code: "asc" }] }),
    db.pfCounter.findMany({ where: { pharmacyId: p.id }, orderBy: { number: "asc" } }),
    db.pfStaffAssignment.findMany({ where: { pharmacyId: p.id }, orderBy: { createdAt: "asc" } }),
    db.pfMessageTemplate.findMany({ where: { pharmacyId: p.id }, orderBy: [{ eventType: "asc" }, { channel: "asc" }, { language: "asc" }] }),
    db.pfIntegrationConnection.findMany({ where: { tenantId: ctx.tenantId, hospitalId: p.hospitalId }, orderBy: { createdAt: "asc" }, select: { id: true, kind: true, name: true, status: true, apiKeyPrefix: true, lastEventAt: true, lastSuccessAt: true, lastError: true, lastErrorAt: true, createdAt: true, config: true } }),
    db.user.findMany({ where: { tenantId: ctx.tenantId, active: true, isSupport: false }, select: { id: true, name: true, role: { select: { name: true } } }, orderBy: { name: "asc" }, take: 300 }),
    db.pfCollectionSlot.findMany({ where: { pharmacyId: p.id, slotDate: { gte: new Date(new Date().toISOString().slice(0, 10)) } }, orderBy: [{ slotDate: "asc" }, { startTime: "asc" }], take: 400 }),
  ]);
  return { pharmacy: p, hospital, branch, categories, counters, staff, templates, connections, users, slots: slotsAhead, hasDisplayKey: !!p.displayTokenHash };
}

export async function upsertCategory(ctx: HmsCtx, raw: unknown) {
  const i = upsertCategorySchema.parse(raw);
  const p = await requirePharmacy(db, ctx, i.pharmacyId, "hms.pharmaflow.manage", { write: true });
  return db.$transaction(async (tx) => {
    if (i.isDefault) await tx.pfQueueCategory.updateMany({ where: { pharmacyId: p.id, isDefault: true }, data: { isDefault: false } });
    const data = { code: i.code, name: i.name, tokenPrefix: i.tokenPrefix, priorityRank: i.priorityRank, color: i.color ?? null, isDefault: i.isDefault, active: i.active };
    const row = i.categoryId
      ? await tx.pfQueueCategory.update({ where: { id: i.categoryId, pharmacyId: p.id }, data })
      : await tx.pfQueueCategory.upsert({ where: { pharmacyId_code: { pharmacyId: p.id, code: i.code } }, update: data, create: { tenantId: ctx.tenantId, pharmacyId: p.id, ...data } });
    const defaults = await tx.pfQueueCategory.count({ where: { pharmacyId: p.id, isDefault: true, active: true } });
    if (defaults === 0) throw new UserError("One active category must remain the default.");
    await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow queue category saved", entity: "PfQueueCategory", entityId: row.id, detail: `${row.code} ${row.name}`, ip: ctx.ip ?? null });
    return row;
  });
}

export async function upsertCounter(ctx: HmsCtx, raw: unknown) {
  const i = upsertCounterSchema.parse(raw);
  const p = await requirePharmacy(db, ctx, i.pharmacyId, "hms.pharmaflow.manage", { write: true });
  if (i.categoryIds.length) {
    const n = await db.pfQueueCategory.count({ where: { pharmacyId: p.id, id: { in: i.categoryIds } } });
    if (n !== i.categoryIds.length) throw new UserError("One of the selected categories does not belong to this pharmacy.");
  }
  if (i.assignedUserId) {
    const u = await db.user.findFirst({ where: { id: i.assignedUserId, tenantId: ctx.tenantId, active: true } });
    if (!u) throw new UserError("Assigned user not found.");
  }
  const data = { number: i.number, name: i.name, categoryIds: i.categoryIds, assignedUserId: i.assignedUserId ?? null, status: i.status, maxWorkload: i.maxWorkload, avgServiceSec: i.avgServiceSec, active: i.active };
  return db.$transaction(async (tx) => {
    const row = i.counterId
      ? await tx.pfCounter.update({ where: { id: i.counterId, pharmacyId: p.id }, data: { ...data, version: { increment: 1 } } })
      : await tx.pfCounter.upsert({ where: { pharmacyId_number: { pharmacyId: p.id, number: i.number } }, update: data, create: { tenantId: ctx.tenantId, pharmacyId: p.id, ...data } });
    await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow counter saved", entity: "PfCounter", entityId: row.id, detail: `#${row.number} ${row.name} · ${row.status}`, ip: ctx.ip ?? null });
    return row;
  });
}

/** Open / pause / close a counter. Pharmacists may do this for their own counter; managers for any. */
export async function setCounterStatus(ctx: HmsCtx, raw: unknown) {
  const i = setCounterStatusSchema.parse(raw);
  const p = await requirePharmacy(db, ctx, i.pharmacyId, "hms.pharmaflow.operate", { write: true });
  const c = await db.pfCounter.findFirst({ where: { id: i.counterId, pharmacyId: p.id, active: true } });
  if (!c) throw new UserError("Counter not found.");
  if (!ctx.hmsPerms.has("hms.pharmaflow.manage") && c.assignedUserId && c.assignedUserId !== ctx.userId) {
    throw new UserError("This counter is assigned to another pharmacist. A pharmacy manager can change it.");
  }
  return db.$transaction(async (tx) => {
    const row = await tx.pfCounter.update({ where: { id: c.id }, data: { status: i.status, assignedUserId: i.status === "open" && !c.assignedUserId ? ctx.userId : c.assignedUserId, version: { increment: 1 } } });
    await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: `PharmaFlow counter ${i.status}`, entity: "PfCounter", entityId: row.id, detail: `#${row.number} ${row.name}`, ip: ctx.ip ?? null });
    return row;
  });
}

export async function assignStaff(ctx: HmsCtx, raw: unknown) {
  const i = assignStaffSchema.parse(raw);
  const p = await requirePharmacy(db, ctx, i.pharmacyId, "hms.pharmaflow.manage", { write: true });
  const u = await db.user.findFirst({ where: { id: i.userId, tenantId: ctx.tenantId } });
  if (!u) throw new UserError("User not found in this hospital.");
  const data = { role: i.role, counterId: i.counterId ?? null, active: i.active };
  return db.$transaction(async (tx) => {
    const row = await tx.pfStaffAssignment.upsert({ where: { pharmacyId_userId: { pharmacyId: p.id, userId: i.userId } }, update: data, create: { tenantId: ctx.tenantId, pharmacyId: p.id, userId: i.userId, ...data } });
    await writeAudit(tx, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow staff assignment saved", entity: "PfStaffAssignment", entityId: row.id, detail: `${u.name} → ${i.role}${i.active ? "" : " (inactive)"}`, ip: ctx.ip ?? null });
    return row;
  });
}

/** Creates the missing collection slots for the next `days` days from the operating hours. Existing slots are kept. */
export async function generateSlots(ctx: HmsCtx, raw: unknown) {
  const i = generateSlotsSchema.parse(raw);
  const p = await requirePharmacy(db, ctx, i.pharmacyId, "hms.pharmaflow.manage", { write: true });
  const created = await db.$transaction((tx) => ensureSlots(tx, p, i.fromDate, i.days, i.capacity));
  await writeAudit(db, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow collection slots generated", entity: "PfPharmacy", entityId: p.id, detail: `${i.fromDate} +${i.days}d · ${created} new slots`, ip: ctx.ip ?? null });
  return { created };
}

/** Idempotent slot creation used by the admin action, the booking engine (on demand) and the nightly job. */
export async function ensureSlots(tx: Tx, p: { id: string; tenantId: string; settings: ReturnType<typeof parseSettings> }, fromDate: string, days: number, capacity?: number): Promise<number> {
  let created = 0;
  for (let d = 0; d < days; d++) {
    const dateIso = addDays(fromDate, d);
    const times = slotTimesFor(p.settings, dateIso);
    if (!times.length) continue;
    const r = await tx.pfCollectionSlot.createMany({
      data: times.map((t) => ({ tenantId: p.tenantId, pharmacyId: p.id, slotDate: new Date(`${dateIso}T00:00:00.000Z`), startTime: t.startTime, endTime: t.endTime, capacity: capacity ?? p.settings.booking.maxPerSlot })),
      skipDuplicates: true,
    });
    created += r.count;
  }
  return created;
}

export async function updateSlot(ctx: HmsCtx, raw: unknown) {
  const i = updateSlotSchema.parse(raw);
  const p = await requirePharmacy(db, ctx, i.pharmacyId, "hms.pharmaflow.manage", { write: true });
  const s = await db.pfCollectionSlot.findFirst({ where: { id: i.slotId, pharmacyId: p.id } });
  if (!s) throw new UserError("Slot not found.");
  if (i.capacity !== undefined && i.capacity < s.booked) throw new UserError(`${s.booked} patients are already booked in this slot; capacity cannot go below that.`);
  return db.pfCollectionSlot.update({ where: { id: s.id }, data: { ...(i.capacity !== undefined ? { capacity: i.capacity } : {}), ...(i.status ? { status: i.status } : {}) } });
}

export async function upsertTemplate(ctx: HmsCtx, raw: unknown) {
  const i = upsertTemplateSchema.parse(raw);
  const p = await requirePharmacy(db, ctx, i.pharmacyId, "hms.pharmaflow.manage", { write: true });
  const data = { body: i.body, metaTemplateName: i.metaTemplateName ?? null, active: i.active };
  const row = await db.pfMessageTemplate.upsert({
    where: { pharmacyId_eventType_channel_language: { pharmacyId: p.id, eventType: i.eventType, channel: i.channel, language: i.language } },
    update: data,
    create: { tenantId: ctx.tenantId, pharmacyId: p.id, eventType: i.eventType, channel: i.channel, language: i.language, ...data },
  });
  await writeAudit(db, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow message template saved", entity: "PfMessageTemplate", entityId: row.id, detail: `${i.eventType} · ${i.channel} · ${i.language}`, ip: ctx.ip ?? null });
  return row;
}

/** Creates an HMIS connector. The API key is returned once; only its SHA-256 is stored. */
export async function createConnection(ctx: HmsCtx, raw: unknown) {
  const i = createConnectionSchema.parse(raw);
  authorizeHms(ctx, "hms.pharmaflow.manage", { write: true });
  await authorizeHospitalScope(db, ctx, { perm: "hms.pharmaflow.manage", hospitalId: i.hospitalId, write: true });
  const key = `pfk_${randomBytes(24).toString("base64url")}`;
  const row = await db.pfIntegrationConnection.create({
    data: { tenantId: ctx.tenantId, hospitalId: i.hospitalId, kind: i.kind, name: i.name, config: i.config as object, apiKeyHash: keyDigest(key), apiKeyPrefix: key.slice(0, 10), createdBy: ctx.userId },
  });
  await writeAudit(db, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: "PharmaFlow HMIS connector created", entity: "PfIntegrationConnection", entityId: row.id, detail: `${i.kind} · ${i.name}`, ip: ctx.ip ?? null });
  return { connection: row, apiKey: key };
}

export async function setConnectionStatus(ctx: HmsCtx, connectionId: string, status: "active" | "paused") {
  authorizeHms(ctx, "hms.pharmaflow.manage", { write: true });
  const c = await db.pfIntegrationConnection.findFirst({ where: { id: connectionId, tenantId: ctx.tenantId } });
  if (!c) throw new UserError("Connector not found.");
  await authorizeHospitalScope(db, ctx, { perm: "hms.pharmaflow.manage", hospitalId: c.hospitalId, write: true });
  const row = await db.pfIntegrationConnection.update({ where: { id: c.id }, data: { status } });
  await writeAudit(db, { tenantId: ctx.tenantId, userId: ctx.userId, userName: ctx.userName, action: `PharmaFlow HMIS connector ${status}`, entity: "PfIntegrationConnection", entityId: c.id, ip: ctx.ip ?? null });
  return row;
}

/** Integration health for the admin screen and the dashboard's exceptions panel. */
export async function integrationHealth(ctx: HmsCtx, hospitalId: string) {
  await authorizeHospitalScope(db, ctx, { perm: "hms.pharmaflow.view", hospitalId });
  const [connections, failed, pendingOutbox, failedOutbox] = await Promise.all([
    db.pfIntegrationConnection.findMany({ where: { tenantId: ctx.tenantId, hospitalId }, select: { id: true, kind: true, name: true, status: true, lastEventAt: true, lastSuccessAt: true, lastError: true, lastErrorAt: true } }),
    db.pfIntegrationEvent.findMany({ where: { tenantId: ctx.tenantId, status: { in: ["failed", "quarantined"] }, connection: { hospitalId } }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, externalId: true, eventType: true, status: true, error: true, attempts: true, createdAt: true, connectionId: true } }),
    db.hmsOutboxEvent.count({ where: { tenantId: ctx.tenantId, hospitalId, status: "pending", eventType: { startsWith: "pharmaflow." } } }),
    db.hmsOutboxEvent.findMany({ where: { tenantId: ctx.tenantId, hospitalId, status: "failed", eventType: { startsWith: "pharmaflow." } }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, eventType: true, aggregateId: true, lastError: true, attempts: true, createdAt: true } }),
  ]);
  return { connections, failedEvents: failed, pendingOutbox, failedOutbox };
}
