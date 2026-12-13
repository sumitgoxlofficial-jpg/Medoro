import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { dashboard } from "@/domain/pharmaflow/dashboard";
import { PageHead } from "@/components/page-head";
import { Button } from "@/components/ui/button";
import { Card, Empty } from "@/components/ui/card";
import { pickPharmacy } from "../_pharmacy";
import { DashboardView } from "./view";

import { serialize } from "@/domain/pharmaflow/serialize";

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireHmsCtx();
  const sp = await searchParams;
  const { pharmacies, pharmacy } = await pickPharmacy(ctx, sp.pharmacyId);
  if (!pharmacy) {
    return (
      <div className="flex flex-col gap-5">
        <PageHead icon={LayoutDashboard} title="PharmaFlow Command Centre" sub="No pharmacy branch is configured yet." />
        <Card><Empty title="Set up your first pharmacy" body="Create a pharmacy branch for the hospital, then counters and collection slots. Prescriptions signed on Doctor Desk will start arriving here automatically." action={ctx.hmsPerms.has("hms.pharmaflow.manage") ? <Link href="/pharmacy/admin"><Button variant="primary">Open Pharmacy Admin</Button></Link> : null} /></Card>
      </div>
    );
  }
  const data = await dashboard(ctx, pharmacy.id, { q: sp.q, departmentId: sp.departmentId, doctorId: sp.doctorId, priority: sp.priority ? Number(sp.priority) : undefined, counterId: sp.counterId, bookingType: sp.bookingType, from: sp.from, to: sp.to });
  return (
    <div className="flex flex-col gap-5">
      <PageHead icon={LayoutDashboard} title="PharmaFlow Command Centre" sub={`${pharmacy.name} · ${data.today} · every prescription from Doctor Desk, every booking, every counter — live.`} />
      <DashboardView data={serialize(data)} pharmacies={pharmacies.map((p) => ({ id: p.id, name: p.name }))} filters={sp} now={Date.now()} />
    </div>
  );
}
