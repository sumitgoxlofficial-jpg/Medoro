import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { nextSeq, pad } from "@/server/sequence";
import { UserError } from "@/server/action";
import { dateOnly, todayISO } from "@/lib/dates";
import { authorizeHms, authorizeHospitalScope, type HmsCtx } from "../context";
import {
  completeCssdCycleSchema,
  createCssdCycleSchema,
  createRosterEntrySchema,
  createServiceTicketSchema,
  createStoreItemStockSchema,
  fileGrievanceSchema,
  recordBirthDeathSchema,
} from "./contracts";

/** Heuristic grievance router for instant operational triage (deterministic fallback when LLM offline). */
export function classifyGrievanceSuggestion(category: string, description: string): string {
  const cat = category.trim().toLowerCase();
  const text = `${cat} ${description}`.toLowerCase();
  if (cat === "billing" || text.includes("bill") || text.includes("refund") || text.includes("charge") || text.includes("insurance")) return "Billing & TPA Desk";
  if (cat === "pharmacy" || text.includes("medicine") || text.includes("pharmacy") || text.includes("dispense")) return "Hospital Pharmacy";
  if (cat === "lab" || text.includes("lab") || text.includes("sample") || text.includes("report") || text.includes("scan")) return "Diagnostics (LIS/RIS)";
  if (cat === "waiting_time" || text.includes("wait") || text.includes("queue") || text.includes("delay") || text.includes("opd")) return "OPD Operations & Flow";
  if (cat === "facility" || text.includes("clean") || text.includes("laundry") || text.includes("toilet") || text.includes("ac") || text.includes("lift")) return "Facility, Housekeeping & Maintenance";
  return "Medical Superintendent Quality Cell";
}

export async function upsertStaffRoster(ctx: HmsCtx, raw: unknown) {
  const i = createRosterEntrySchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.hospital.manage", hospitalId: i.hospitalId, write: true });

  // Bridge to internal Medoro HrProfile when staffId matches
  const hrMatch = await db.hrProfile.findFirst({
    where: { staffId: i.staffCode },
    select: { staffId: true },
  });

  const rosterDate = dateOnly(i.rosterDate);
  return db.hmsStaffRoster.upsert({
    where: {
      hospitalId_staffCode_rosterDate_shiftName: {
        hospitalId: i.hospitalId,
        staffCode: i.staffCode,
        rosterDate,
        shiftName: i.shiftName,
      },
    },
    update: {
      departmentId: i.departmentId ?? null,
      staffName: i.staffName,
      designation: i.designation,
      credentialNo: i.credentialNo || null,
      attendanceStatus: i.attendanceStatus,
      trainingTopic: i.trainingTopic || null,
      hrProfileId: hrMatch?.staffId ?? null,
    },
    create: {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      departmentId: i.departmentId ?? null,
      hrProfileId: hrMatch?.staffId ?? null,
      staffCode: i.staffCode,
      staffName: i.staffName,
      designation: i.designation,
      credentialNo: i.credentialNo || null,
      shiftName: i.shiftName,
      rosterDate,
      attendanceStatus: i.attendanceStatus,
      trainingTopic: i.trainingTopic || null,
    },
  });
}

export async function receiveStoreStock(ctx: HmsCtx, raw: unknown) {
  const i = createStoreItemStockSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.stores.manage", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const store = await tx.hospitalStore.upsert({
      where: { hospitalId_code: { hospitalId: i.hospitalId, code: i.storeCode } },
      update: { name: i.storeName, storeType: i.storeType },
      create: { tenantId: ctx.tenantId, hospitalId: i.hospitalId, code: i.storeCode, name: i.storeName, storeType: i.storeType },
    });

    const item = await tx.hospitalStoreItem.upsert({
      where: { tenantId_skuCode: { tenantId: ctx.tenantId, skuCode: i.skuCode } },
      update: { name: i.itemName, category: i.category, reorderLevel: i.reorderLevel, isAsset: i.isAsset },
      create: {
        tenantId: ctx.tenantId,
        skuCode: i.skuCode,
        name: i.itemName,
        category: i.category,
        reorderLevel: i.reorderLevel,
        isAsset: i.isAsset,
      },
    });

    return tx.hospitalStoreStock.upsert({
      where: { storeId_itemId_batchOrAssetTag: { storeId: store.id, itemId: item.id, batchOrAssetTag: i.batchOrAssetTag } },
      update: {
        qtyOnHand: i.qtyOnHand,
        vendorName: i.vendorName || null,
        expiryDate: i.expiryDate ? dateOnly(i.expiryDate) : null,
        nextMaintDue: i.nextMaintDue ? dateOnly(i.nextMaintDue) : null,
      },
      create: {
        tenantId: ctx.tenantId,
        storeId: store.id,
        itemId: item.id,
        batchOrAssetTag: i.batchOrAssetTag,
        qtyOnHand: i.qtyOnHand,
        vendorName: i.vendorName || null,
        expiryDate: i.expiryDate ? dateOnly(i.expiryDate) : null,
        nextMaintDue: i.nextMaintDue ? dateOnly(i.nextMaintDue) : null,
      },
    });
  });
}

export async function createHospitalServiceTicket(ctx: HmsCtx, raw: unknown) {
  const i = createServiceTicketSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.services.manage", hospitalId: i.hospitalId, write: true });

  const year = todayISO().slice(0, 4);
  const seq = await nextSeq(db, ctx.tenantId, `SRV:${i.hospitalId}:${year}`);
  return db.hospitalServiceTicket.create({
    data: {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: i.patientId ?? null,
      ticketNo: `SRV-${year}-${pad(seq, 6)}`,
      serviceArea: i.serviceArea,
      summary: i.summary,
      details: i.details as Prisma.InputJsonValue,
      priority: i.priority,
      assignedToName: i.assignedToName || null,
      requestedBy: ctx.userName,
    },
  });
}

export async function completeServiceTicket(ctx: HmsCtx, hospitalId: string, ticketId: string, nextStatus: "in_progress" | "completed" | "closed") {
  await authorizeHospitalScope(db, ctx, { perm: "hms.services.manage", hospitalId, write: true });
  const ticket = await db.hospitalServiceTicket.findFirst({ where: { id: ticketId, tenantId: ctx.tenantId, hospitalId }, select: { id: true } });
  if (!ticket) throw new UserError("Service ticket not found.");
  return db.hospitalServiceTicket.update({
    where: { id: ticket.id },
    data: { status: nextStatus, completedAt: nextStatus === "completed" || nextStatus === "closed" ? new Date() : null },
  });
}

export async function recordBirthOrDeath(ctx: HmsCtx, raw: unknown) {
  const i = recordBirthDeathSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.services.manage", hospitalId: i.hospitalId, write: true });

  const eventAt = new Date(i.eventAt);
  if (Number.isNaN(eventAt.getTime())) throw new UserError("Invalid event date/time.");
  if (i.recordType === "death" && !i.causeOfDeath.trim()) {
    throw new UserError("Cause of death is required for legal death registration.");
  }

  const year = todayISO().slice(0, 4);
  const seq = await nextSeq(db, ctx.tenantId, `MRD:${i.recordType.toUpperCase()}:${year}`);
  const prefix = i.recordType === "birth" ? "BR" : "DR";

  const rec = await db.birthDeathRecord.create({
    data: {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      recordNo: `${prefix}-${year}-${pad(seq, 6)}`,
      recordType: i.recordType,
      patientId: i.patientId ?? null,
      motherPatientId: i.motherPatientId ?? null,
      fullName: i.fullName,
      gender: i.gender,
      eventAt,
      weightGrams: i.weightGrams ?? null,
      causeOfDeath: i.causeOfDeath || null,
      certifiedByDoctorId: i.certifiedByDoctorId ?? null,
      certificateNo: `CERT-${prefix}-${year}-${pad(seq, 5)}`,
      mrdLocation: i.mrdLocation || null,
      recordedBy: ctx.userName,
    },
  });

  await writeAudit(db, {
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    action: `hms.mrd.${i.recordType}_record`,
    entity: "BirthDeathRecord",
    entityId: rec.id,
    ip: ctx.ip,
    after: { recordNo: rec.recordNo, certificateNo: rec.certificateNo },
  });

  return rec;
}

export async function filePatientGrievance(ctx: HmsCtx, raw: unknown) {
  const i = fileGrievanceSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.patient.view", hospitalId: i.hospitalId, write: false });

  const year = todayISO().slice(0, 4);
  const seq = await nextSeq(db, ctx.tenantId, `GRV:${i.hospitalId}:${year}`);
  const aiSuggestedDept = classifyGrievanceSuggestion(i.category, i.description);

  return db.patientGrievance.create({
    data: {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: i.patientId ?? null,
      departmentId: i.departmentId ?? null,
      grievanceNo: `GRV-${year}-${pad(seq, 6)}`,
      category: i.category,
      severity: i.severity,
      description: i.description,
      aiSuggestedDept,
      status: "open",
    },
  });
}

export async function resolvePatientGrievance(ctx: HmsCtx, hospitalId: string, grievanceId: string, resolutionNotes: string) {
  await authorizeHospitalScope(db, ctx, { perm: "hms.grievance.manage", hospitalId, write: true });
  const grievance = await db.patientGrievance.findFirst({ where: { id: grievanceId, tenantId: ctx.tenantId, hospitalId }, select: { id: true } });
  if (!grievance) throw new UserError("Grievance not found.");
  return db.patientGrievance.update({
    where: { id: grievance.id },
    data: { status: "resolved", assignedToName: ctx.userName, resolutionNotes, resolvedAt: new Date() },
  });
}

export async function getOperationsOverview(ctx: HmsCtx, hospitalId?: string) {
  authorizeHms(ctx, "hms.patient.view");
  const hospitals = await db.hospital.findMany({
    where: { tenantId: ctx.tenantId, active: true },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true },
  });
  const activeHospitalId = hospitalId ?? hospitals[0]?.id;
  if (!activeHospitalId) {
    return {
      hospitals,
      activeHospitalId: null,
      rosters: [],
      storeStocks: [],
      tickets: [],
      birthDeathRecords: [],
      grievances: [],
      cssdCycles: [],
      enquiryWards: [],
      enquiryInpatients: [],
    };
  }

  const [rosters, storeStocks, tickets, birthDeathRecords, grievances, cssdCycles, enquiryWards, enquiryInpatients] = await Promise.all([
    db.hmsStaffRoster.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: [{ rosterDate: "desc" }, { staffName: "asc" }],
      take: 60,
    }),
    db.hospitalStoreStock.findMany({
      where: { tenantId: ctx.tenantId, store: { hospitalId: activeHospitalId } },
      orderBy: { updatedAt: "desc" },
      take: 80,
      include: {
        store: { select: { code: true, name: true, storeType: true } },
        item: { select: { skuCode: true, name: true, category: true, reorderLevel: true, isAsset: true } },
      },
    }),
    db.hospitalServiceTicket.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { createdAt: "desc" },
      take: 60,
      include: { patient: { select: { uhid: true, fullName: true } } },
    }),
    db.birthDeathRecord.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    db.patientGrievance.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: { patient: { select: { uhid: true, fullName: true } } },
    }),
    db.cssdSterilizationCycle.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { startedAt: "desc" },
      take: 40,
    }),
    db.hospitalWard.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId, active: true },
      orderBy: { code: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        wardType: true,
        floor: true,
        beds: { select: { status: true } },
      },
    }),
    db.ipdAdmission.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId, status: { in: ["admitted", "icu", "discharge_planned"] } },
      orderBy: { admittedAt: "desc" },
      take: 100,
      select: {
        id: true,
        ipdNo: true,
        status: true,
        admittedAt: true,
        patient: { select: { uhid: true, fullName: true } },
        currentWard: { select: { code: true, name: true, floor: true } },
        currentBed: { select: { bedCode: true } },
        attendingDoctor: { select: { fullName: true } },
      },
    }),
  ]);

  return {
    hospitals,
    activeHospitalId,
    rosters,
    storeStocks,
    tickets,
    birthDeathRecords,
    grievances,
    cssdCycles,
    enquiryWards: enquiryWards.map((w) => ({
      id: w.id,
      code: w.code,
      name: w.name,
      wardType: w.wardType,
      floor: w.floor,
      totalBeds: w.beds.length,
      availableBeds: w.beds.filter((b) => b.status === "available").length,
      occupiedBeds: w.beds.filter((b) => b.status === "occupied").length,
    })),
    enquiryInpatients,
  };
}

export async function createCssdCycle(ctx: HmsCtx, raw: unknown) {
  const i = createCssdCycleSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.services.manage", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `CSSD:${i.hospitalId}:${year}`);
    const cycleNo = `CSSD-${year}-${pad(seq, 5)}`;

    const cycle = await tx.cssdSterilizationCycle.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        cycleNo,
        autoclaveUnit: i.autoclaveUnit,
        packSummary: i.packSummary,
        temperatureC: i.temperatureC,
        pressurePsi: i.pressurePsi,
        durationMinutes: i.durationMinutes,
        bioIndicatorPassed: i.bioIndicatorPassed,
        status: "running",
        operatorName: ctx.userName,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.cssd.cycle.create",
      entity: "CssdSterilizationCycle",
      entityId: cycle.id,
      ip: ctx.ip,
      after: { cycleNo, autoclaveUnit: i.autoclaveUnit },
    });

    return cycle;
  });
}

export async function completeCssdCycle(ctx: HmsCtx, raw: unknown) {
  const i = completeCssdCycleSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.services.manage", hospitalId: i.hospitalId, write: true });

  const existing = await db.cssdSterilizationCycle.findFirst({
    where: { id: i.cycleId, hospitalId: i.hospitalId, tenantId: ctx.tenantId },
  });
  if (!existing) throw new UserError("CSSD sterilization cycle not found.");

  const finalStatus = i.bioIndicatorPassed ? i.status : "failed";
  const updated = await db.cssdSterilizationCycle.update({
    where: { id: existing.id },
    data: {
      status: finalStatus,
      bioIndicatorPassed: i.bioIndicatorPassed,
      completedAt: new Date(),
    },
  });

  await writeAudit(db, {
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    action: "hms.cssd.cycle.complete",
    entity: "CssdSterilizationCycle",
    entityId: updated.id,
    ip: ctx.ip,
    after: { cycleNo: existing.cycleNo, status: finalStatus, bioIndicatorPassed: i.bioIndicatorPassed },
  });

  return updated;
}
