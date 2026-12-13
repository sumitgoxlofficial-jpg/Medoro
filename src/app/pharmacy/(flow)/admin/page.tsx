import { Settings2 } from "lucide-react";
import { redirect } from "next/navigation";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getPharmacyAdmin, integrationHealth, listPharmacies } from "@/domain/pharmaflow/admin";
import { db } from "@/server/db";
import { PageHead } from "@/components/page-head";
import { AdminView } from "./view";

import { serialize } from "@/domain/pharmaflow/serialize";

export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ pharmacyId?: string }> }) {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.pharmaflow.manage")) redirect("/pharmacy/dashboard");
  const sp = await searchParams;
  const [pharmacies, hospitals, branches] = await Promise.all([
    listPharmacies(ctx),
    db.hospital.findMany({ where: { tenantId: ctx.tenantId, active: true }, select: { id: true, name: true, code: true, branchId: true }, orderBy: { name: "asc" } }),
    db.branch.findMany({ where: { tenantId: ctx.tenantId, active: true }, select: { id: true, name: true, code: true }, orderBy: { name: "asc" } }),
  ]);
  const selected = pharmacies.find((p) => p.id === sp.pharmacyId) ?? pharmacies[0] ?? null;
  const [admin, health] = selected ? await Promise.all([getPharmacyAdmin(ctx, selected.id), integrationHealth(ctx, selected.hospitalId)]) : [null, null];
  return (
    <div className="flex flex-col gap-5">
      <PageHead icon={Settings2} title="PharmaFlow Administration" sub="Pharmacy branches, counters, queue categories, collection slots, notifications, payment policy and HMIS connectors. Every setting is per hospital." />
      <AdminView pharmacies={serialize(pharmacies)} hospitals={hospitals} branches={branches} admin={admin ? serialize(admin) : null} health={health ? serialize(health) : null} />
    </div>
  );
}
