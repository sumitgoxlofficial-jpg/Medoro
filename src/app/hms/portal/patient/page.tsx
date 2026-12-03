import Link from "next/link";
import { UserRound } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { searchPatients } from "@/domain/hms/patient/service";
import { PageHead } from "@/components/page-head";
import { Card, CardHead } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function PatientPortalPage() {
  const ctx = await requireHmsCtx();
  const patients = ctx.hmsPerms.has("hms.patient.view") ? await searchPatients(ctx, { limit: 15 }) : [];

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={UserRound}
        title="Medoro Patient Portal"
        sub="Patient UHID lookup, QR identification, medical history, allergies, and consent overview."
      />
      <Card className="p-4">
        <CardHead title="Authorized Patient Records" sub="Displays only records authorized for your hospital scope." className="px-0 pt-0" />
        <div className="space-y-2">
          {patients.length === 0 ? (
            <div className="text-[13px] text-faint">No patient records available in your scope.</div>
          ) : (
            patients.map((p) => (
              <div key={p.id} className="flex items-center justify-between border-b border-row pb-2 text-[13.5px]">
                <div>
                  <span className="font-mono font-semibold text-teal mr-2">{p.uhid}</span>
                  <span className="font-medium">{p.fullName}</span>
                  <span className="text-muted ml-2">({p.patientCategory})</span>
                </div>
                <Link href={`/hms/patients/${p.id}`} className="text-teal font-medium no-underline">View Chart & QR →</Link>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
