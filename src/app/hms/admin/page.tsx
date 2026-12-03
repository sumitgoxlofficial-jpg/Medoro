import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { listBreakGlassEvents, listHmsAuditEvents, listHospitals, listUserHospitalAccess } from "@/domain/hms/org/service";
import { db } from "@/server/db";
import { PageHead } from "@/components/page-head";
import { HmsAdminView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsAdminPage() {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.hospital.manage") && !ctx.hmsPerms.has("hms.audit.view")) {
    redirect("/hms");
  }

  const canManage = ctx.hmsPerms.has("hms.hospital.manage");
  const canAudit = ctx.hmsPerms.has("hms.audit.view");
  const canReviewBg = ctx.hmsPerms.has("hms.breakglass.review");

  const [hospitals, accesses, breakGlass, auditEvents, users] = await Promise.all([
    listHospitals(ctx),
    canManage ? listUserHospitalAccess(ctx) : Promise.resolve([]),
    canReviewBg ? listBreakGlassEvents(ctx) : Promise.resolve([]),
    canAudit ? listHmsAuditEvents(ctx, 100) : Promise.resolve([]),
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
        icon={ShieldCheck}
        title="Hospital Admin, IAM & Audit"
        sub="Manage hospitals, buildings, departments, ABAC hospital/department scoping, emergency break-glass reviews, and immutable audit events."
      />
      <HmsAdminView
        hospitals={hospitals}
        accesses={accesses}
        breakGlass={breakGlass}
        auditEvents={auditEvents}
        users={users}
        canManage={canManage}
        canReviewBg={canReviewBg}
      />
    </div>
  );
}
