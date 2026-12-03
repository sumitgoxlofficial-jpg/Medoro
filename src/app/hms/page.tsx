import { HeartPulse } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getHmsOverview } from "@/domain/hms/org/service";
import { db } from "@/server/db";
import { todayISO } from "@/lib/dates";
import { PageHead } from "@/components/page-head";
import { HmsOverviewDashboard } from "@/components/hms/hms-motion-hero";
import { BootstrapOrgView } from "./bootstrap-view";

export const dynamic = "force-dynamic";

export default async function HmsHomePage() {
  const ctx = await requireHmsCtx();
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

  const today = new Date(`${todayISO()}T00:00:00.000Z`);
  const [activeIpd, todayOpd, pendingLabs, pendingRx, occupiedBeds, totalBedsTracked] = await Promise.all([
    db.ipdAdmission.count({
      where: { tenantId: ctx.tenantId, status: { in: ["admitted", "icu", "discharge_planned"] } },
    }),
    db.opdAppointment.count({
      where: { tenantId: ctx.tenantId, appointmentDate: { gte: today }, status: { not: "cancelled" } },
    }),
    db.labOrderRequest.count({
      where: { tenantId: ctx.tenantId, status: { notIn: ["verified", "cancelled"] } },
    }),
    db.prescriptionOrder.count({
      where: { tenantId: ctx.tenantId, status: { in: ["signed", "sent_to_pharmacy", "partially_dispensed"] } },
    }),
    db.hospitalBed.count({
      where: { tenantId: ctx.tenantId, active: true, status: "occupied" },
    }),
    db.hospitalBed.count({
      where: { tenantId: ctx.tenantId, active: true },
    }),
  ]);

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
        pendingLabs,
        pendingRx,
        occupiedBeds,
        totalBedsTracked,
      }}
    />
  );
}
