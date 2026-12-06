import { redirect } from "next/navigation";
import { Stethoscope } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { listClinicalDoctors } from "@/domain/hms/doctor/service";
import { listDepartments, listHospitals } from "@/domain/hms/org/service";
import { db } from "@/server/db";
import { PageHead } from "@/components/page-head";
import { HmsDoctorsView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsDoctorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; hospitalId?: string }>;
}) {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.doctor.view")) redirect("/hms");
  const sp = await searchParams;
  const canManage = ctx.hmsPerms.has("hms.doctor.manage");

  const [doctors, hospitals, departments, staffUsers] = await Promise.all([
    listClinicalDoctors(ctx, { q: sp.q, hospitalId: sp.hospitalId }),
    listHospitals(ctx),
    listDepartments(ctx),
    canManage
      ? db.user.findMany({
          where: { tenantId: ctx.tenantId, active: true, isSupport: false },
          select: { id: true, name: true, email: true, role: { select: { name: true } } },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={Stethoscope}
        title="Clinical Doctor Management & OPD Schedules"
        sub="Medical credentials, NMC/HPR registration, department assignment, fees, user-account binding, and weekly OPD schedules."
      />
      <HmsDoctorsView
        doctors={doctors}
        hospitals={hospitals}
        departments={departments}
        staffUsers={staffUsers}
        canManage={canManage}
      />
    </div>
  );
}
