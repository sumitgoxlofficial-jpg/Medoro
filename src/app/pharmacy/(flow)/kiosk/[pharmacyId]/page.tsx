import { Tablet } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { bookingOptions } from "@/domain/pharmaflow/booking";
import { kioskSearch } from "@/domain/pharmaflow/dashboard";
import { db } from "@/server/db";
import { PageHead } from "@/components/page-head";
import { KioskView } from "./view";

import { serialize } from "@/domain/pharmaflow/serialize";

export const dynamic = "force-dynamic";

export default async function KioskPage({ params, searchParams }: { params: Promise<{ pharmacyId: string }>; searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireHmsCtx();
  const { pharmacyId } = await params;
  const { q = "" } = await searchParams;
  const data = await kioskSearch(ctx, pharmacyId, q);
  const [categories, options] = await Promise.all([
    db.pfQueueCategory.findMany({ where: { pharmacyId, active: true }, orderBy: { priorityRank: "asc" }, select: { id: true, name: true, isDefault: true } }),
    bookingOptions(db, data.pharmacy),
  ]);
  return (
    <div className="flex flex-col gap-5">
      <PageHead icon={Tablet} title="Helpdesk & Walk-in Kiosk" sub={`${data.pharmacy.name} · find the patient, confirm the prescription, issue a token or book a slot. A kiosk never creates a prescription.`} />
      <KioskView data={serialize({ ...data, categories, options })} q={q} canManual={ctx.hmsPerms.has("hms.pharmacy.dispense") && ctx.hmsPerms.has("hms.pharmaflow.operate")} />
    </div>
  );
}
