import { previewAllowed } from "@/server/abdm/preview";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { listDoctorDeskEncounters } from "@/domain/hms/encounter/service";
import { PageHead } from "@/components/page-head";
import { Badge } from "@/components/ui/badge";
import { Card, CardHead, Empty } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function DoctorDeskListPage() {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.opd.view") && !ctx.hmsPerms.has("hms.encounter.write")) redirect("/hms");

  const encounters = await listDoctorDeskEncounters(ctx);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={ClipboardList}
        title="Doctor Consultation Desk"
        sub="Open clinical encounters, SOAP notes, diagnoses, e-prescriptions, lab/radiology orders, and digital signatures."
      />
      {previewAllowed(ctx) && <Link className="text-sm underline" prefetch={false} href="/hms/doctor-desk/abdm-preview">Preview eight encrypted test documents</Link>}
      <Card className="overflow-auto">
        <CardHead title={`Encounters (${encounters.length})`} sub="Start a consultation from OPD & Queue → Consult." />
        {encounters.length > 0 ? (
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="bg-subtle text-left text-[12px] text-muted border-b border-line">
                <th className="px-4 py-2.5">Encounter</th>
                <th className="px-4 py-2.5">Patient</th>
                <th className="px-4 py-2.5">Doctor & Dept</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Started</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {encounters.map((e) => (
                <tr key={e.id} className="border-b border-row">
                  <td className="px-4 py-2.5 font-mono font-semibold text-teal">
                    {e.encounterNo}
                    {e.appointment?.token ? <div className="text-[11.5px] text-muted">Token {e.appointment.token.tokenNo}</div> : null}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-medium">{e.patient.fullName}</div>
                    <div className="text-[12px] font-mono text-muted">{e.patient.uhid}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <div>Dr {e.doctor.fullName}</div>
                    <div className="text-[12px] text-muted">{e.department.name}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone={e.status === "signed" ? "green" : "amber"}>{e.status.replace("_", " ")}</Badge>
                  </td>
                  <td className="px-4 py-2.5 text-[12px] text-muted">{new Date(e.startedAt).toLocaleString()}</td>
                  <td className="px-4 py-2.5 text-right">
                    <Link href={`/hms/doctor-desk/${e.id}`} className="text-teal font-medium no-underline hover:underline">
                      Open Desk →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty
            title="No encounters yet"
            body="Check in a patient on OPD & Queue and click Consult to launch an encounter."
            action={<Link href="/hms/opd" className="text-teal font-medium no-underline">Go to OPD & Queue →</Link>}
          />
        )}
      </Card>
    </div>
  );
}
