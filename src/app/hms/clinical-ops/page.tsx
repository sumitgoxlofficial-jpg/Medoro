import { redirect } from "next/navigation";
import { ScanLine } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getClinicalOpsOverview } from "@/domain/hms/clinical-ops/service";
import { PageHead } from "@/components/page-head";
import { ClinicalOpsView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsClinicalOpsPage({ searchParams }: { searchParams: Promise<{ hospitalId?: string }> }) {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.ris.view") && !ctx.hmsPerms.has("hms.ot.view") && !ctx.hmsPerms.has("hms.bloodbank.view")) {
    redirect("/hms");
  }
  const sp = await searchParams;
  const overview = await getClinicalOpsOverview(ctx, sp.hospitalId);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={ScanLine}
        title="Radiology (RIS/PACS), Operation Theatre & Blood Bank"
        sub="DICOM imaging schedules & verified reports, OT scheduling with WHO safety checklist, and screened ABO/Rh-compatible Blood Bank component issues."
      />
      <ClinicalOpsView
        hospitals={overview.hospitals}
        activeHospitalId={overview.activeHospitalId}
        studies={overview.studies}
        otRooms={overview.otRooms}
        otSchedules={overview.otSchedules}
        donors={overview.donors}
        bloodUnits={overview.bloodUnits}
        bloodIssues={overview.bloodIssues}
        doctors={overview.doctors}
        patients={overview.patients}
        canRisVerify={ctx.hmsPerms.has("hms.ris.verify")}
        canOt={ctx.hmsPerms.has("hms.ot.manage")}
        canBloodBank={ctx.hmsPerms.has("hms.bloodbank.manage")}
      />
    </div>
  );
}
