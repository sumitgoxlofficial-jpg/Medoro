import { redirect } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getLisOverview } from "@/domain/hms/lis/service";
import { listHospitals } from "@/domain/hms/org/service";
import { searchPatients } from "@/domain/hms/patient/service";
import { PageHead } from "@/components/page-head";
import { LisPortalView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsLisPage({ searchParams }: { searchParams: Promise<{ hospitalId?: string }> }) {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.lis.view")) redirect("/hms");
  const sp = await searchParams;

  const [overview, hospitals, patients] = await Promise.all([
    getLisOverview(ctx, sp.hospitalId),
    listHospitals(ctx),
    ctx.hmsPerms.has("hms.patient.view") ? searchPatients(ctx, { limit: 100 }) : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={FlaskConical}
        title="Laboratory Information System (LIS)"
        sub="Test catalogue, sample collection & barcoding, chain-of-custody tracking, QC, analyzer ingest, pathologist verification & versioned reports."
      />
      <LisPortalView
        catalog={overview.catalog}
        orders={overview.orders}
        samples={overview.samples}
        qcRuns={overview.qcRuns}
        criticalAlerts={overview.criticalAlerts}
        hospitals={hospitals}
        patients={patients}
        canOrder={ctx.hmsPerms.has("hms.lis.order")}
        canCollect={ctx.hmsPerms.has("hms.lis.collect")}
        canEnter={ctx.hmsPerms.has("hms.lis.enter")}
        canVerify={ctx.hmsPerms.has("hms.lis.verify")}
        canManageCatalog={ctx.hmsPerms.has("hms.hospital.manage")}
      />
    </div>
  );
}
