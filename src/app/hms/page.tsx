import { HeartPulse } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getHmsOverview } from "@/domain/hms/org/service";
import { db } from "@/server/db";
import { todayISO } from "@/lib/dates";
import { PageHead } from "@/components/page-head";
import { HmsOverviewDashboard } from "@/components/hms/hms-motion-hero";
import { BootstrapOrgView } from "./bootstrap-view";
import { getRoleDashboard } from "@/domain/hms/command/role-dashboard";
import { RoleDashboardView } from "./role-dashboard-view";

export const dynamic = "force-dynamic";

export default async function HmsHomePage() {
  const ctx = await requireHmsCtx({ allowUninitialized: true });
  const overview = await getHmsOverview(ctx);

  if (!overview.initialized) {
    const branches = await db.branch.findMany({
      where: { tenantId: ctx.tenantId, active: true },
      select: { id: true, name: true, code: true },
      orderBy: { createdAt: "asc" },
    });
    return (
      <div className="flex flex-col gap-5 max-w-[1100px]">
        <PageHead
          icon={HeartPulse}
          title="Medoro HMS Setup"
          sub="Initialize your multi-hospital organization to enable Patient EHR, Doctor Management, and Hospital Admin."
        />
        <BootstrapOrgView branches={branches} />
      </div>
    );
  }

  // Dedicated landing dashboard for hospital staff roles (doctor, nurse, lab, radiology, …).
  const roleDash = await getRoleDashboard(ctx);
  if (roleDash) return <RoleDashboardView dash={roleDash} />;

  const today = new Date(`${todayISO()}T00:00:00.000Z`);
  const yesterday = new Date(today.getTime() - 86_400_000);
  const [activeIpd, todayOpd, yesterdayOpd, pendingLabs, urgentLabs, pendingRx, beds, deptStats] = await Promise.all([
    db.ipdAdmission.count({
      where: { tenantId: ctx.tenantId, status: { in: ["admitted", "icu", "discharge_planned"] } },
    }),
    db.opdAppointment.count({
      where: { tenantId: ctx.tenantId, appointmentDate: { gte: today }, status: { not: "cancelled" } },
    }),
    db.opdAppointment.count({
      where: { tenantId: ctx.tenantId, appointmentDate: { gte: yesterday, lt: today }, status: { not: "cancelled" } },
    }),
    db.labOrderRequest.count({
      where: { tenantId: ctx.tenantId, status: { notIn: ["verified", "cancelled"] } },
    }),
    db.labOrderRequest.count({
      where: { tenantId: ctx.tenantId, status: { notIn: ["verified", "cancelled"] }, priority: { in: ["urgent", "stat"] } },
    }),
    db.prescriptionOrder.count({
      where: { tenantId: ctx.tenantId, status: { in: ["signed", "sent_to_pharmacy", "partially_dispensed"] } },
    }),
    db.hospitalBed.findMany({
      where: { tenantId: ctx.tenantId, active: true },
      select: { status: true, ward: { select: { wardType: true } } },
    }),
    db.hospitalDepartment.findMany({
      where: { tenantId: ctx.tenantId, active: true },
      orderBy: { name: "asc" },
      take: 8,
      select: {
        code: true,
        name: true,
        _count: {
          select: {
            appointments: { where: { appointmentDate: { gte: today }, status: { not: "cancelled" } } },
            ipdAdmissions: { where: { status: { in: ["admitted", "icu", "discharge_planned"] } } },
          },
        },
      },
    }),
  ]);

  const totalBedsTracked = beds.length;
  const occupiedBeds = beds.filter((b) => b.status === "occupied").length;
  const generalOccupiedBeds = beds.filter(
    (b) => b.status === "occupied" && !["icu", "nicu", "picu", "ccu"].includes(b.ward.wardType),
  ).length;
  const icuOccupiedBeds = beds.filter(
    (b) => b.status === "occupied" && ["icu", "nicu", "picu", "ccu"].includes(b.ward.wardType),
  ).length;
  const readyBeds = beds.filter((b) => b.status === "available").length;

  return (
    <HmsOverviewDashboard
      userName={ctx.userName}
      orgName={overview.org.name}
      orgCode={overview.org.code}
      orgType={overview.org.orgType}
      canRegisterPatient={ctx.hmsPerms.has("hms.patient.register")}
      hospitals={overview.hospitals.map((h) => ({
        id: h.id,
        code: h.code,
        name: h.name,
        city: h.city,
        state: h.state,
        bedCapacity: h.bedCapacity,
        active: h.active,
        departments: h._count.departments,
        patients: h._count.patients,
        doctors: h._count.doctorProfiles,
      }))}
      liveCounts={{
        activeIpd,
        todayOpd,
        yesterdayOpd,
        pendingLabs,
        urgentLabs,
        pendingRx,
        occupiedBeds,
        totalBedsTracked,
        generalOccupiedBeds,
        icuOccupiedBeds,
        readyBeds,
      }}
      departmentFlow={deptStats.map((d) => ({
        code: d.code,
        name: d.name,
        visits: d._count.appointments + d._count.ipdAdmissions,
      }))}
    />
  );
}
