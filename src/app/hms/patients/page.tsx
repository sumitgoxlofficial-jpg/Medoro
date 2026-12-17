import { sandbox } from "@/server/abdm/config";
import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { listHospitals } from "@/domain/hms/org/service";
import { listPatientMergeRequests, searchPatients } from "@/domain/hms/patient/service";
import { PageHead } from "@/components/page-head";
import { PatientsView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsPatientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.patient.view")) redirect("/hms");
  const sp = await searchParams;

  const [patients, hospitals, mergeRequests] = await Promise.all([
    searchPatients(ctx, { q: sp.q, category: sp.category }),
    listHospitals(ctx),
    listPatientMergeRequests(ctx),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={Users}
        title="Patient Registry & Duplicate Governance"
        sub="UHID registration, emergency quick registration, duplicate detection, and approval-gated record merging."
      />
      <PatientsView
        abdmHospitals={ctx.readOnly ? [] : hospitals.filter(h => h.active && sandbox({
          product: "hospital", tenantId: ctx.tenantId, facilityId: h.id,
        })).map(h => h.id)}
        patients={patients}
        hospitals={hospitals}
        mergeRequests={mergeRequests}
        initialQuery={sp.q ?? ""}
        initialCategory={sp.category ?? "all"}
        canRegister={ctx.hmsPerms.has("hms.patient.register")}
        canMerge={ctx.hmsPerms.has("hms.patient.merge")}
      />
    </div>
  );
}
