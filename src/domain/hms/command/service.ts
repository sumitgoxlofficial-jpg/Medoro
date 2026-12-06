import { db } from "@/server/db";
import { todayISO } from "@/lib/dates";
import { cached } from "@/server/cache";
import { authorizeHms, type HmsCtx } from "../context";
import { hmsOutboxTick } from "../outbox";

export type CommandCentreFilters = {
  hospitalId?: string;
  departmentId?: string;
  fromDate?: string;
  toDate?: string;
};

/**
 * Computes live Medical Superintendent Command Centre KPIs exclusively from authorized DB transactions.
 * Zero fabricated dashboard numbers; supports hospital, department, and date range filtering.
 */
export async function getCommandCentreMetrics(ctx: HmsCtx, filters: CommandCentreFilters = {}) {
  authorizeHms(ctx, "hms.command.view");

  const isOrgAdmin = ctx.hmsPerms.has("hms.org.manage") || (ctx.realRole === "Owner" && ctx.role === "Owner");
  const scopedIds = isOrgAdmin
    ? []
    : (
        await db.userHospitalAccess.findMany({
          where: { tenantId: ctx.tenantId, userId: ctx.userId, active: true },
          select: { hospitalId: true },
        })
      ).map((x) => x.hospitalId);

  const hospitals = await db.hospital.findMany({
    where: {
      tenantId: ctx.tenantId,
      active: true,
      ...(scopedIds.length > 0 ? { id: { in: scopedIds } } : {}),
    },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true },
  });

  const activeHospitalId = filters.hospitalId && hospitals.some((h) => h.id === filters.hospitalId) ? filters.hospitalId : undefined;
  const hospitalWhere = activeHospitalId
    ? { hospitalId: activeHospitalId }
    : scopedIds.length > 0
      ? { hospitalId: { in: scopedIds } }
      : {};

  const from = filters.fromDate ? new Date(`${filters.fromDate}T00:00:00.000Z`) : new Date(`${todayISO()}T00:00:00.000Z`);
  const to = filters.toDate ? new Date(`${filters.toDate}T23:59:59.999Z`) : new Date(`${todayISO()}T23:59:59.999Z`);
  const deptFilter = filters.departmentId ? { departmentId: filters.departmentId } : {};

  const cacheKey = [
    "hms:cmd:v2",
    ctx.tenantId,
    activeHospitalId ?? "all",
    filters.departmentId ?? "all",
    from.toISOString().slice(0, 10),
    to.toISOString().slice(0, 10),
  ].join(":");

  const snapshot = await cached(cacheKey, 15, async () => {
    const [
      totalRegisteredPatients,
      opdAppointmentCount,
      ipdActiveCount,
      pendingDischarges,
      emergencyActiveCount,
      beds,
      doctorsActive,
      pendingLabOrders,
      completedLabSamples,
      pendingPharmacyRx,
      otActiveOrScheduled,
      hospitalInvoices,
      storeStocks,
      rosterPresentCount,
      openGrievances,
      departments,
      outboxCounts,
      pendingPreRegs,
    ] = await Promise.all([
      db.patient.count({ where: { tenantId: ctx.tenantId, status: "active", ...(activeHospitalId ? { registeredHospitalId: activeHospitalId } : {}) } }),
      db.opdAppointment.count({
        where: {
          tenantId: ctx.tenantId,
          ...hospitalWhere,
          ...deptFilter,
          appointmentDate: { gte: from, lte: to },
          status: { not: "cancelled" },
        },
      }),
      db.ipdAdmission.count({
        where: { tenantId: ctx.tenantId, ...hospitalWhere, ...deptFilter, status: { in: ["admitted", "icu", "discharge_planned"] } },
      }),
      db.ipdAdmission.count({
        where: { tenantId: ctx.tenantId, ...hospitalWhere, ...deptFilter, status: "discharge_planned" },
      }),
      db.emergencyVisit.count({
        where: { tenantId: ctx.tenantId, ...hospitalWhere, status: { in: ["triaged", "in_resuscitation", "observation"] } },
      }),
      db.hospitalBed.findMany({
        where: { tenantId: ctx.tenantId, ...hospitalWhere, active: true },
        select: { status: true, bedType: true, ward: { select: { wardType: true } } },
      }),
      db.doctorProfile.count({
        where: {
          tenantId: ctx.tenantId,
          status: "active",
          ...(activeHospitalId ? { primaryHospitalId: activeHospitalId } : {}),
          ...(deptFilter),
        },
      }),
      db.labOrderRequest.count({
        where: { tenantId: ctx.tenantId, ...hospitalWhere, status: { notIn: ["verified", "cancelled"] } },
      }),
      db.labResultVersion.findMany({
        where: {
          tenantId: ctx.tenantId,
          ...hospitalWhere,
          verifiedAt: { gte: from, lte: to },
          sample: { isNot: null },
        },
        select: { verifiedAt: true, sample: { select: { collectedAt: true } } },
        take: 200,
      }),
      db.prescriptionOrder.count({
        where: { tenantId: ctx.tenantId, ...hospitalWhere, status: { in: ["signed", "sent_to_pharmacy", "partially_dispensed"] } },
      }),
      db.otSchedule.count({
        where: {
          tenantId: ctx.tenantId,
          ...hospitalWhere,
          scheduledStart: { gte: from, lte: to },
          status: { in: ["scheduled", "preop_cleared", "in_ot"] },
        },
      }),
      db.hospitalInvoice.aggregate({
        where: { tenantId: ctx.tenantId, ...hospitalWhere, createdAt: { gte: from, lte: to } },
        _sum: { netPaise: true, paidPaise: true, corporateSharePaise: true },
        _count: { id: true },
      }),
      db.hospitalStoreStock.findMany({
        where: { tenantId: ctx.tenantId, store: hospitalWhere },
        select: { qtyOnHand: true, item: { select: { reorderLevel: true } } },
      }),
      db.hmsStaffRoster.count({
        where: { tenantId: ctx.tenantId, ...hospitalWhere, rosterDate: { gte: from, lte: to }, attendanceStatus: { in: ["scheduled", "present"] } },
      }),
      db.patientGrievance.count({
        where: { tenantId: ctx.tenantId, ...hospitalWhere, ...deptFilter, status: { in: ["open", "investigating"] } },
      }),
      db.hospitalDepartment.findMany({
        where: { tenantId: ctx.tenantId, ...hospitalWhere, active: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          code: true,
          name: true,
          category: true,
          _count: {
            select: {
              appointments: { where: { appointmentDate: { gte: from, lte: to }, status: { not: "cancelled" } } },
              ipdAdmissions: { where: { status: { in: ["admitted", "icu", "discharge_planned"] } } },
              grievances: { where: { status: { in: ["open", "investigating"] } } },
            },
          },
        },
      }),
      db.hmsOutboxEvent.groupBy({
        by: ["status"],
        where: { tenantId: ctx.tenantId, ...(activeHospitalId ? { hospitalId: activeHospitalId } : {}) },
        _count: { id: true },
      }),
      db.opdPreRegistration.count({
        where: { tenantId: ctx.tenantId, ...hospitalWhere, status: "pending" },
      }),
    ]);

    const totalBeds = beds.length;
    const availableBeds = beds.filter((b) => b.status === "available").length;
    const occupiedBeds = beds.filter((b) => b.status === "occupied").length;
    const icuBeds = beds.filter((b) => ["icu", "nicu", "picu", "ccu"].includes(b.ward.wardType));
    const icuOccupied = icuBeds.filter((b) => b.status === "occupied").length;

    const tatSamples = completedLabSamples
      .map((r) => (r.verifiedAt && r.sample?.collectedAt ? (r.verifiedAt.getTime() - r.sample.collectedAt.getTime()) / 60_000 : null))
      .filter((m): m is number => m !== null && m >= 0);
    const avgLabTatMinutes = tatSamples.length > 0 ? Math.round(tatSamples.reduce((a, b) => a + b, 0) / tatSamples.length) : 0;

    const lowStockAlertCount = storeStocks.filter((s) => s.qtyOnHand <= s.item.reorderLevel).length;
    const outboxSummary = {
      pending: outboxCounts.find((o) => o.status === "pending")?._count.id ?? 0,
      dispatched: outboxCounts.find((o) => o.status === "dispatched")?._count.id ?? 0,
      failed: outboxCounts.find((o) => o.status === "failed")?._count.id ?? 0,
    };

    return {
      kpis: {
        totalRegisteredPatients,
        opdAppointmentCount,
        ipdActiveCount,
        pendingDischarges,
        emergencyActiveCount,
        totalBeds,
        availableBeds,
        occupiedBeds,
        icuTotalBeds: icuBeds.length,
        icuOccupiedBeds: icuOccupied,
        doctorsActive,
        pendingLabOrders,
        avgLabTatMinutes,
        pendingPharmacyRx,
        otActiveOrScheduled,
        billedPaise: (hospitalInvoices._sum.netPaise ?? 0n).toString(),
        collectedPaise: (hospitalInvoices._sum.paidPaise ?? 0n).toString(),
        corporateCoveredPaise: (hospitalInvoices._sum.corporateSharePaise ?? 0n).toString(),
        invoiceCount: hospitalInvoices._count.id,
        lowStockAlertCount,
        staffOnRosterCount: rosterPresentCount,
        openGrievances,
        pendingPreRegs,
      },
      outboxSummary,
      departmentWorkload: departments.map((d) => ({
        id: d.id,
        code: d.code,
        name: d.name,
        category: d.category,
        opdVisits: d._count.appointments,
        activeInpatients: d._count.ipdAdmissions,
        openGrievances: d._count.grievances,
      })),
    };
  });

  return {
    hospitals,
    filters: {
      hospitalId: activeHospitalId ?? null,
      departmentId: filters.departmentId ?? null,
      fromDate: from.toISOString().slice(0, 10),
      toDate: to.toISOString().slice(0, 10),
    },
    kpis: {
      ...snapshot.kpis,
      billedPaise: BigInt(snapshot.kpis.billedPaise),
      collectedPaise: BigInt(snapshot.kpis.collectedPaise),
      corporateCoveredPaise: BigInt(snapshot.kpis.corporateCoveredPaise),
    },
    outboxSummary: snapshot.outboxSummary,
    departmentWorkload: snapshot.departmentWorkload,
  };
}

export async function processHmsOutboxQueue(ctx: HmsCtx) {
  authorizeHms(ctx, "hms.command.view");
  return hmsOutboxTick(new Date());
}
