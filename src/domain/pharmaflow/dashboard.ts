import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { HmsCtx } from "@/domain/hms/context";
import { authorizeHospitalScope } from "@/domain/hms/context";
import { UserError } from "@/server/action";
import { db } from "@/server/db";
import { requirePharmacy, type PharmacyRecord } from "./context";
import { localMinutes } from "./settings";
import { OPEN_ORDER_STATUSES } from "./state";

const dayRange = (p: PharmacyRecord, offsetDays = 0, now = new Date()) => {
  const d = localMinutes(now, p.timezone).dateIso;
  const base = new Date(`${d}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + offsetDays);
  return { dateIso: base.toISOString().slice(0, 10), date: base };
};

export type DashboardFilters = { q?: string; departmentId?: string; doctorId?: string; priority?: number; counterId?: string; bookingType?: string; from?: string; to?: string };

const orderSelect = {
  id: true, orderNo: true, status: true, bookingType: true, priorityRank: true, collectionDate: true, collectionStart: true, paymentStatus: true, fulfilment: true, promisedAt: true, readyAt: true, createdAt: true, updatedAt: true, clarificationNote: true, counterId: true, version: true,
  patient: { select: { uhid: true, fullName: true } },
  prescription: { select: { rxNo: true, version: true, doctor: { select: { fullName: true, department: { select: { name: true } } } } } },
  category: { select: { name: true, tokenPrefix: true, color: true } },
  counter: { select: { name: true, number: true } },
  tokens: { where: { status: { in: ["waiting", "called", "in_progress", "ready"] } }, take: 1, select: { tokenNo: true, status: true, estimatedWaitMinutes: true } },
  items: { select: { medicineName: true, availability: true, status: true, requestedQty: true } },
} satisfies Prisma.PfOrderSelect;

/** The pharmacist command centre: counts, every queue section and inventory alerts for one pharmacy, filtered. */
export async function dashboard(ctx: HmsCtx, pharmacyId: string, f: DashboardFilters = {}) {
  const p = await requirePharmacy(db, ctx, pharmacyId, "hms.pharmaflow.view");
  const today = dayRange(p), tomorrow = dayRange(p, 1);
  const where = {
    tenantId: ctx.tenantId, pharmacyId: p.id,
    ...(f.q ? { OR: [{ orderNo: { contains: f.q, mode: "insensitive" as const } }, { patient: { OR: [{ uhid: { contains: f.q, mode: "insensitive" as const } }, { fullName: { contains: f.q, mode: "insensitive" as const } }] } }, { prescription: { rxNo: { contains: f.q, mode: "insensitive" as const } } }, { tokens: { some: { tokenNo: { contains: f.q.toUpperCase() } } } }] } : {}),
    ...(f.departmentId ? { prescription: { doctor: { departmentId: f.departmentId } } } : {}),
    ...(f.doctorId ? { prescription: { doctorId: f.doctorId } } : {}),
    ...(f.priority ? { priorityRank: f.priority } : {}),
    ...(f.counterId ? { counterId: f.counterId } : {}),
    ...(f.bookingType ? { bookingType: f.bookingType } : {}),
  };
  const list = (extra: object, take = 80, orderBy: object = { createdAt: "asc" }) => db.pfOrder.findMany({ where: { ...where, ...extra }, select: orderSelect, orderBy, take });
  const [counts, newRx, collectNow, scheduledToday, scheduledTomorrow, verification, preparation, ready, billingPending, history, exceptions, lowStock, shortages, counters] = await Promise.all([
    db.pfOrder.groupBy({ by: ["status"], where: { tenantId: ctx.tenantId, pharmacyId: p.id, OR: [{ status: { in: [...OPEN_ORDER_STATUSES] } }, { updatedAt: { gte: today.date } }] }, _count: { _all: true } }),
    list({ status: "received" }),
    list({ status: { in: ["queued", "verifying"] }, bookingType: { in: ["now", "walk_in"] } }, 80, [{ priorityRank: "asc" }, { createdAt: "asc" }]),
    list({ bookingType: "scheduled", collectionDate: today.date, status: { in: [...OPEN_ORDER_STATUSES] } }, 120, { collectionStart: "asc" }),
    list({ bookingType: "scheduled", collectionDate: tomorrow.date, status: { in: [...OPEN_ORDER_STATUSES] } }, 120, { collectionStart: "asc" }),
    list({ status: { in: ["queued", "verifying", "clarification"] } }, 120, [{ priorityRank: "asc" }, { createdAt: "asc" }]),
    list({ status: { in: ["verified", "preparing"] } }, 120, [{ promisedAt: "asc" }, { priorityRank: "asc" }]),
    list({ status: { in: ["ready", "arrived"] } }, 120, { readyAt: "asc" }),
    list({ status: { in: ["verified", "preparing", "ready", "arrived", "partially_dispensed"] }, paymentStatus: { in: ["unbilled", "invoiced", "partially_paid"] } }, 120),
    list({ status: { in: ["dispensed", "partially_dispensed", "cancelled", "no_show"] }, updatedAt: { gte: f.from ? new Date(`${f.from}T00:00:00.000Z`) : today.date, ...(f.to ? { lte: new Date(`${f.to}T23:59:59.999Z`) } : {}) } }, 150, { updatedAt: "desc" }),
    list({ status: { in: [...OPEN_ORDER_STATUSES] }, OR: [{ status: "clarification" }, { delayAlertedAt: { not: null } }, { fulfilment: "partial" }, { promisedAt: { lt: new Date() }, status: { in: ["queued", "verifying", "verified", "preparing"] } }] }, 80),
    db.$queryRaw<{ id: string; name: string; qty: number; reorderLevel: number }[]>`
      SELECT m.id, m.name, COALESCE(SUM(b."qtyAvailable"), 0)::int AS qty, m."reorderLevel"
      FROM "Medicine" m LEFT JOIN "Batch" b ON b."medicineId" = m.id AND b."branchId" = ${p.branchId} AND b.status = 'ok' AND b."expiryDate" > CURRENT_DATE
      WHERE m."tenantId" = ${ctx.tenantId} AND m.active AND m."reorderLevel" > 0
      GROUP BY m.id HAVING COALESCE(SUM(b."qtyAvailable"), 0) <= m."reorderLevel" ORDER BY qty ASC LIMIT 40`,
    db.pfOrderItem.groupBy({ by: ["medicineName"], where: { order: { pharmacyId: p.id, status: { in: [...OPEN_ORDER_STATUSES] } }, availability: { in: ["partial", "unavailable"] } }, _count: { _all: true }, orderBy: { _count: { medicineName: "desc" } }, take: 30 }),
    db.pfCounter.findMany({ where: { pharmacyId: p.id, active: true }, orderBy: { number: "asc" }, select: { id: true, number: true, name: true, status: true, assignedUserId: true, categoryIds: true, avgServiceSec: true, maxWorkload: true } }),
  ]);
  const count = (...s: string[]) => counts.filter((c) => s.includes(c.status)).reduce((a, c) => a + c._count._all, 0);
  const todayTotal = await db.pfOrder.count({ where: { tenantId: ctx.tenantId, pharmacyId: p.id, createdAt: { gte: today.date } } });
  const [departments, doctors] = await Promise.all([
    db.hospitalDepartment.findMany({ where: { hospitalId: p.hospitalId, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.doctorProfile.findMany({ where: { tenantId: ctx.tenantId, primaryHospitalId: p.hospitalId, status: "active" }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" }, take: 200 }),
  ]);
  return {
    pharmacy: p,
    today: today.dateIso,
    stats: { totalToday: todayTotal, newRx: count("received"), immediate: collectNow.length, scheduled: scheduledToday.length, waiting: count("queued"), verification: count("queued", "verifying", "clarification"), preparation: count("verified", "preparing"), ready: count("ready", "arrived"), billingPending: billingPending.length, completed: count("dispensed", "partially_dispensed"), cancelled: count("cancelled", "no_show"), shortages: shortages.length, lowStock: lowStock.length },
    sections: { newRx, collectNow, scheduledToday, scheduledTomorrow, verification, preparation, ready, billingPending, history, exceptions },
    inventory: { lowStock, shortages },
    counters, departments, doctors,
    perms: { operate: ctx.hmsPerms.has("hms.pharmaflow.operate"), billing: ctx.hmsPerms.has("hms.pharmaflow.billing"), helpdesk: ctx.hmsPerms.has("hms.pharmaflow.helpdesk"), manage: ctx.hmsPerms.has("hms.pharmaflow.manage"), override: ctx.hmsPerms.has("hms.pharmaflow.override") },
  };
}

/** One counter's console: what it is serving, what is next for it, ready orders and its workload. */
export async function counterConsole(ctx: HmsCtx, counterId: string) {
  const c = await db.pfCounter.findFirst({ where: { id: counterId, tenantId: ctx.tenantId }, include: { pharmacy: true } });
  if (!c) throw new UserError("Counter not found.");
  const p = await requirePharmacy(db, ctx, c.pharmacyId, "hms.pharmaflow.view");
  const today = dayRange(p);
  const tokenWhere = { pharmacyId: p.id, queueDate: today.date };
  const catFilter = c.categoryIds.length ? { categoryId: { in: c.categoryIds } } : {};
  const sel = { id: true, tokenNo: true, status: true, priorityRank: true, calledAt: true, estimatedWaitMinutes: true, counterId: true, category: { select: { name: true, color: true } }, order: { select: orderSelect } } satisfies Prisma.PfQueueTokenSelect;
  const [current, upNext, readyQueue, scheduled, delayed, served, categories, assignee] = await Promise.all([
    db.pfQueueToken.findMany({ where: { ...tokenWhere, counterId: c.id, status: { in: ["called", "in_progress"] } }, select: sel, orderBy: { calledAt: "desc" } }),
    db.pfQueueToken.findMany({ where: { ...tokenWhere, ...catFilter, status: "waiting", OR: [{ counterId: null }, { counterId: c.id }], order: { status: "queued" } }, select: sel, orderBy: [{ priorityRank: "asc" }, { tokenSeq: "asc" }], take: 30 }),
    db.pfQueueToken.findMany({ where: { ...tokenWhere, ...catFilter, status: { in: ["ready", "called"] }, OR: [{ counterId: null }, { counterId: c.id }], order: { status: { in: ["ready", "arrived"] } } }, select: sel, orderBy: [{ priorityRank: "asc" }, { tokenSeq: "asc" }], take: 30 }),
    db.pfOrder.findMany({ where: { pharmacyId: p.id, bookingType: "scheduled", collectionDate: today.date, status: { in: ["booked", "queued", "verified", "preparing"] } }, select: orderSelect, orderBy: { collectionStart: "asc" }, take: 40 }),
    db.pfOrder.findMany({ where: { pharmacyId: p.id, status: { in: ["queued", "verifying", "verified", "preparing"] }, promisedAt: { lt: new Date() } }, select: orderSelect, orderBy: { promisedAt: "asc" }, take: 30 }),
    db.pfQueueToken.count({ where: { ...tokenWhere, counterId: c.id, status: "served" } }),
    db.pfQueueCategory.findMany({ where: { pharmacyId: p.id, active: true }, select: { id: true, name: true, tokenPrefix: true } }),
    c.assignedUserId ? db.user.findUnique({ where: { id: c.assignedUserId }, select: { name: true } }) : null,
  ]);
  return { counter: { ...c, pharmacy: undefined, assigneeName: assignee?.name ?? null }, pharmacy: p, today: today.dateIso, current, upNext, readyQueue, scheduled, delayed, servedToday: served, workload: current.length + upNext.filter((t) => t.counterId === c.id).length, categories, perms: { operate: ctx.hmsPerms.has("hms.pharmaflow.operate"), dispense: ctx.hmsPerms.has("hms.pharmacy.dispense"), billing: ctx.hmsPerms.has("hms.pharmaflow.billing"), override: ctx.hmsPerms.has("hms.pharmaflow.override") }, isMine: !c.assignedUserId || c.assignedUserId === ctx.userId };
}

/**
 * Waiting-area board data: tokens only, never names or medicines. Readable with a staff session or with the pharmacy's
 * display key (the TV has no login).
 */
export async function displayBoard(pharmacyId: string, auth: { ctx?: HmsCtx | null; key?: string | null }) {
  const row = await db.pfPharmacy.findUnique({ where: { id: pharmacyId }, include: { hospital: { select: { name: true } } } });
  if (!row) throw new UserError("Pharmacy not found.");
  let allowed = false;
  if (auth.key && row.displayTokenHash && createHash("sha256").update(auth.key).digest("hex") === row.displayTokenHash) allowed = true;
  if (!allowed && auth.ctx) { await requirePharmacy(db, auth.ctx, row.id, "hms.pharmaflow.view"); allowed = true; }
  if (!allowed) throw new UserError("This display needs the pharmacy's display key.");
  const { toRecord } = await import("./context");
  const p = toRecord(row);
  const today = dayRange(p);
  const [calling, ready, waiting, counters] = await Promise.all([
    db.pfQueueToken.findMany({ where: { pharmacyId: p.id, queueDate: today.date, status: "called" }, orderBy: { calledAt: "desc" }, take: 12, select: { tokenNo: true, calledAt: true, callCount: true, counter: { select: { name: true, number: true } }, order: { select: { status: true } } } }),
    db.pfQueueToken.findMany({ where: { pharmacyId: p.id, queueDate: today.date, status: "ready" }, orderBy: [{ priorityRank: "asc" }, { tokenSeq: "asc" }], take: 40, select: { tokenNo: true, counter: { select: { name: true, number: true } } } }),
    db.pfQueueToken.count({ where: { pharmacyId: p.id, queueDate: today.date, status: { in: ["waiting", "in_progress"] } } }),
    db.pfCounter.findMany({ where: { pharmacyId: p.id, active: true }, orderBy: { number: "asc" }, select: { number: true, name: true, status: true } }),
  ]);
  return { pharmacy: { id: p.id, name: p.name, hospitalName: row.hospital.name, timezone: p.timezone }, display: p.settings.display, calling, ready, waitingCount: waiting, counters, at: new Date() };
}

/** Helpdesk / kiosk: find a patient (by UHID, phone or name) and their open prescriptions and orders. */
export async function kioskSearch(ctx: HmsCtx, pharmacyId: string, q: string) {
  const p = await requirePharmacy(db, ctx, pharmacyId, "hms.pharmaflow.helpdesk");
  const term = q.trim();
  if (term.length < 3) return { pharmacy: p, patients: [] };
  const patients = await db.patient.findMany({
    where: { tenantId: ctx.tenantId, status: "active", OR: [{ uhid: { contains: term, mode: "insensitive" } }, { phone: { contains: term.replace(/\D/g, "") || term } }, { fullName: { contains: term, mode: "insensitive" } }] },
    select: { id: true, uhid: true, fullName: true, phone: true, gender: true, ageYears: true, registeredHospitalId: true, prescriptions: { where: { isSigned: true, status: { notIn: ["draft", "cancelled", "superseded", "dispensed"] } }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, rxNo: true, status: true, version: true, signedAt: true, doctor: { select: { fullName: true } }, lines: { select: { medicineName: true, quantity: true, dispensedQty: true } }, pfOrders: { where: { status: { in: [...OPEN_ORDER_STATUSES] } }, select: { id: true, orderNo: true, status: true, trackingToken: true, bookingType: true, tokens: { where: { status: { in: ["waiting", "called", "in_progress", "ready"] } }, select: { tokenNo: true } } } } } } },
    take: 12,
  });
  for (const pt of patients) await authorizeHospitalScope(db, ctx, { perm: "hms.pharmaflow.helpdesk", hospitalId: pt.registeredHospitalId, patientId: pt.id }).catch(() => { pt.prescriptions = []; });
  return { pharmacy: p, patients: patients.map((pt) => ({ ...pt, phone: pt.phone ? `••••••${pt.phone.slice(-4)}` : null })) };
}
