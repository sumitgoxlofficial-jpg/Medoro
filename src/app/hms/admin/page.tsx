import { AbdmStatus } from "@/components/abdm-status";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import {
  listBreakGlassEvents,
  listHmsAuditEvents,
  listHmsStaffTeam,
  listHospitals,
  listUserHospitalAccess,
} from "@/domain/hms/org/service";
import { db } from "@/server/db";
import { PageHead } from "@/components/page-head";
import { HmsAdminView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsAdminPage() {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.hospital.manage") && !ctx.hmsPerms.has("hms.audit.view") && !ctx.hmsPerms.has("hms.breakglass.request")) {
    redirect("/hms");
  }

  const canManage = ctx.hmsPerms.has("hms.hospital.manage");
  const canOrgManage = ctx.hmsPerms.has("hms.org.manage");
  const canAudit = ctx.hmsPerms.has("hms.audit.view");
  const canReviewBg = ctx.hmsPerms.has("hms.breakglass.review");
  const canRequestBg = ctx.hmsPerms.has("hms.breakglass.request");

  const [hospitals, accesses, breakGlass, auditEvents, staffTeam, patients, unlinkedDoctors] = await Promise.all([
    listHospitals(ctx),
    canManage ? listUserHospitalAccess(ctx) : Promise.resolve([]),
    canReviewBg ? listBreakGlassEvents(ctx) : Promise.resolve([]),
    canAudit ? listHmsAuditEvents(ctx, 100) : Promise.resolve([]),
    canManage ? listHmsStaffTeam(ctx) : Promise.resolve({ staff: [], invites: [], roles: [] }),
    canRequestBg
      ? db.patient.findMany({
          where: { tenantId: ctx.tenantId, status: "active" },
          select: { id: true, uhid: true, fullName: true },
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : Promise.resolve([]),
    canManage
      ? db.doctorProfile.findMany({
          where: { tenantId: ctx.tenantId, userId: null, status: "active" },
          select: { id: true, fullName: true, specialization: true, primaryHospitalId: true },
          orderBy: { fullName: "asc" },
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={ShieldCheck}
        title="Hospital Admin, IAM & Audit"
        sub="Manage hospitals, buildings, departments, staff accounts, roles & permissions, ABAC scoping, break-glass reviews, and immutable audit events."
      />
      {canOrgManage && !ctx.readOnly && <AbdmStatus product="hospital" tenantId={ctx.tenantId} />}
      <HmsAdminView
        hospitals={hospitals}
        accesses={accesses}
        breakGlass={breakGlass}
        auditEvents={auditEvents}
        staffTeam={staffTeam}
        patients={patients}
        unlinkedDoctors={unlinkedDoctors}
        canManage={canManage}
        canOrgManage={canOrgManage}
        canReviewBg={canReviewBg}
        canRequestBg={canRequestBg}
      />
    </div>
  );
}
