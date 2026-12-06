import { redirect } from "next/navigation";
import { CalendarClock } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { listDepartments, listHospitals } from "@/domain/hms/org/service";
import { listClinicalDoctors } from "@/domain/hms/doctor/service";
import { searchPatients } from "@/domain/hms/patient/service";
import { listOpdQueue } from "@/domain/hms/opd/service";
import { listHospitalPreRegistrations } from "@/domain/hms/preregistration/service";
import { todayISO } from "@/lib/dates";
import { PageHead } from "@/components/page-head";
import { OpdView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsOpdPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; hospitalId?: string; doctorId?: string }>;
}) {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.opd.view")) redirect("/hms");
  const sp = await searchParams;
  const dateIso = sp.date || todayISO();

  const [queueData, hospitals, departments, doctors, patients, preRegistrations] = await Promise.all([
    listOpdQueue(ctx, { dateIso, hospitalId: sp.hospitalId, doctorId: sp.doctorId }),
    listHospitals(ctx),
    listDepartments(ctx),
    listClinicalDoctors(ctx),
    ctx.hmsPerms.has("hms.patient.view") ? searchPatients(ctx, { limit: 100 }) : Promise.resolve([]),
    listHospitalPreRegistrations(ctx, { hospitalId: sp.hospitalId }),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={CalendarClock}
        title="OPD Appointments & Live Queue"
        sub="Book online or walk-in visits, convert citizen pre-registrations, generate priority tokens, manage waiting queues, and launch Doctor Desk encounters."
      />
      <OpdView
        dateIso={queueData.dateIso}
        appointments={queueData.appointments}
        liveQueue={queueData.liveQueue}
        preRegistrations={preRegistrations}
        hospitals={hospitals}
        departments={departments}
        doctors={doctors}
        patients={patients}
        canManage={ctx.hmsPerms.has("hms.opd.manage")}
        canConsult={ctx.hmsPerms.has("hms.encounter.write")}
      />
    </div>
  );
}
