import { redirect } from "next/navigation";
import { Wrench } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getOperationsOverview } from "@/domain/hms/operations/service";
import { PageHead } from "@/components/page-head";
import { OperationsAndServicesView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsServicesPage({ searchParams }: { searchParams: Promise<{ hospitalId?: string }> }) {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.services.manage") && !ctx.hmsPerms.has("hms.stores.manage") && !ctx.hmsPerms.has("hms.grievance.manage")) {
    redirect("/hms");
  }
  const sp = await searchParams;
  const overview = await getOperationsOverview(ctx, sp.hospitalId);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={Wrench}
        title="Hospital Stores, HRMS Roster & Support Services"
        sub="Non-pharma stores & biomedical assets, Diet/CSSD/Biomedical Waste/Laundry/Ambulance/Facility tickets, MRD Birth & Death registry, Grievances & Duty Rosters."
      />
      <OperationsAndServicesView
        hospitals={overview.hospitals}
        activeHospitalId={overview.activeHospitalId}
        rosters={overview.rosters}
        storeStocks={overview.storeStocks}
        tickets={overview.tickets}
        birthDeathRecords={overview.birthDeathRecords}
        grievances={overview.grievances}
        cssdCycles={overview.cssdCycles}
        enquiryWards={overview.enquiryWards}
        enquiryInpatients={overview.enquiryInpatients}
      />
    </div>
  );
}
