import { dischargePreview } from "@/server/abdm/discharge";
import { redirect } from "next/navigation";
import { BedDouble } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getIpdErOverview } from "@/domain/hms/ipd/service";
import { PageHead } from "@/components/page-head";
import { IpdEmergencyNursingView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsIpdPage({ searchParams }: { searchParams: Promise<{ hospitalId?: string }> }) {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.ipd.view")) redirect("/hms");
  const sp = await searchParams;
  const overview = await getIpdErOverview(ctx, sp.hospitalId);
  const preview = await dischargePreview(ctx, overview.activeHospitalId);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={BedDouble}
        title="IPD, ICU, Emergency & Nursing Station"
        sub="Live ward & ICU bed allocation map, emergency triage & MLC registration, doctor daily rounds, nursing vitals/MAR/IO balance & discharge planning."
      />
      {preview && <div className="rounded-xl border border-line p-4 text-sm">
        <strong>ABDM sandbox · {preview.title}</strong>
        <p>Released {preview.date}. Test document encrypted and decrypted locally. No data sent to ABDM.</p>
      </div>}
      <IpdEmergencyNursingView
        hospitals={overview.hospitals}
        activeHospitalId={overview.activeHospitalId}
        wards={overview.wards}
        admissions={overview.admissions}
        emergencyVisits={overview.emergencyVisits}
        nursingAlerts={overview.nursingAlerts}
        departments={overview.departments}
        doctors={overview.doctors}
        patients={overview.patients}
        canAdmit={ctx.hmsPerms.has("hms.ipd.admit")}
        canDischarge={ctx.hmsPerms.has("hms.ipd.discharge")}
        canTriage={ctx.hmsPerms.has("hms.er.triage")}
        canNurse={ctx.hmsPerms.has("hms.nursing.write")}
        canManageWards={ctx.hmsPerms.has("hms.hospital.manage")}
      />
    </div>
  );
}
