import { redirect } from "next/navigation";
import { Pill } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getHospitalPharmacyOverview } from "@/domain/hms/pharmacy/service";
import { PageHead } from "@/components/page-head";
import { HospitalPharmacyView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsPharmacyPage({ searchParams }: { searchParams: Promise<{ hospitalId?: string }> }) {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.pharmacy.view")) redirect("/hms");
  const sp = await searchParams;

  const overview = await getHospitalPharmacyOverview(ctx, sp.hospitalId);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={Pill}
        title="Hospital Pharmacy"
        sub="Doctor Desk e-prescription queue, allergy & drug-interaction safety checks, FEFO batch allocation, barcode verification & Schedule H1/X/NDPS register integrated with Medoro Pharmacy."
      />
      <HospitalPharmacyView
        hospitals={overview.hospitals}
        activeHospitalId={overview.activeHospitalId}
        branchId={overview.branchId}
        queue={overview.queue}
        medicines={overview.medicines}
        rules={overview.rules}
        recentDispenses={overview.recentDispenses}
        controlledLogs={overview.controlledLogs}
        canDispense={ctx.hmsPerms.has("hms.pharmacy.dispense")}
        canControlled={ctx.hmsPerms.has("hms.pharmacy.controlled")}
      />
    </div>
  );
}
