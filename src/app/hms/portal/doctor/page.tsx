import Link from "next/link";
import { Stethoscope } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { listClinicalDoctors } from "@/domain/hms/doctor/service";
import { searchPatients } from "@/domain/hms/patient/service";
import { PageHead } from "@/components/page-head";
import { Card, CardHead } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function DoctorPortalPage() {
  const ctx = await requireHmsCtx();
  const [doctors, recentPatients] = await Promise.all([
    ctx.hmsPerms.has("hms.doctor.view") ? listClinicalDoctors(ctx) : Promise.resolve([]),
    ctx.hmsPerms.has("hms.patient.view") ? searchPatients(ctx, { limit: 10 }) : Promise.resolve([]),
  ]);

  const myProfile = doctors.find((d) => d.fullName.toLowerCase() === ctx.userName.toLowerCase()) ?? doctors[0] ?? null;

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={Stethoscope}
        title="Medoro Doctor Portal"
        sub="Doctor credential summary, OPD schedules, and patient EHR access (Phase 3 will add OPD token queue & e-prescriptions)."
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <CardHead title="Active Clinical Profile" className="px-0 pt-0" />
          {myProfile ? (
            <div className="text-[13.5px] space-y-1.5">
              <div className="font-semibold text-[15px]">Dr {myProfile.fullName}</div>
              <div className="text-muted">{myProfile.qualification} · {myProfile.specialization}</div>
              <div>Reg No: <span className="font-mono">{myProfile.registrationNo}</span></div>
              <div>Department: {myProfile.department.name} ({myProfile.primaryHospital.code})</div>
              <div className="pt-1 flex gap-1.5 flex-wrap">
                {myProfile.schedules.map((s) => (
                  <Badge key={s.id} tone="teal">Day {s.dayOfWeek}: {s.startTime}–{s.endTime}</Badge>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-[13px] text-faint">No clinical doctor profile linked yet. Create one under Clinical Doctors.</div>
          )}
        </Card>
        <Card className="p-4">
          <CardHead title="Recent Patients" className="px-0 pt-0" />
          <div className="space-y-2">
            {recentPatients.map((p) => (
              <div key={p.id} className="flex items-center justify-between border-b border-row pb-1.5 text-[13px]">
                <div>
                  <span className="font-mono text-teal font-semibold mr-2">{p.uhid}</span>
                  <span>{p.fullName}</span>
                </div>
                <Link href={`/hms/patients/${p.id}`} className="text-teal font-medium no-underline">Open EHR →</Link>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
