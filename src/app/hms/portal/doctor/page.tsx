import Link from "next/link";
import { Stethoscope } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { listClinicalDoctors } from "@/domain/hms/doctor/service";
import { searchPatients } from "@/domain/hms/patient/service";
import { db } from "@/server/db";
import { todayISO } from "@/lib/dates";
import { PageHead } from "@/components/page-head";
import { Card, CardHead } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function DoctorPortalPage() {
  const ctx = await requireHmsCtx();
  const [doctors, recentPatients] = await Promise.all([
    ctx.hmsPerms.has("hms.doctor.view") ? listClinicalDoctors(ctx) : Promise.resolve([]),
    ctx.hmsPerms.has("hms.patient.view") ? searchPatients(ctx, { limit: 12 }) : Promise.resolve([]),
  ]);

  const myProfile =
    doctors.find((d) => d.userId === ctx.userId) ??
    doctors.find((d) => d.fullName.toLowerCase() === ctx.userName.toLowerCase()) ??
    doctors[0] ??
    null;

  const today = new Date(`${todayISO()}T00:00:00.000Z`);

  const [todayQueue, recentAdmissions, verifiedLabs] = myProfile
    ? await Promise.all([
        ctx.hmsPerms.has("hms.opd.view")
          ? db.opdQueueToken.findMany({
              where: {
                tenantId: ctx.tenantId,
                doctorId: myProfile.id,
                queueDate: today,
                status: { not: "cancelled" },
              },
              include: {
                patient: { select: { id: true, uhid: true, fullName: true } },
                appointment: { select: { id: true, appointmentNo: true, visitType: true } },
              },
              orderBy: { tokenSeq: "asc" },
              take: 25,
            })
          : Promise.resolve([]),
        ctx.hmsPerms.has("hms.ipd.view")
          ? db.ipdAdmission.findMany({
              where: {
                tenantId: ctx.tenantId,
                attendingDoctorId: myProfile.id,
                status: { in: ["admitted", "icu", "discharge_planned"] },
              },
              include: {
                patient: { select: { id: true, uhid: true, fullName: true } },
                currentBed: { select: { bedCode: true, ward: { select: { name: true } } } },
              },
              orderBy: { admittedAt: "desc" },
              take: 15,
            })
          : Promise.resolve([]),
        ctx.hmsPerms.has("hms.lis.view")
          ? db.labOrderRequest.findMany({
              where: {
                tenantId: ctx.tenantId,
                doctorId: myProfile.id,
                status: "verified",
              },
              include: { patient: { select: { id: true, uhid: true, fullName: true } } },
              orderBy: { createdAt: "desc" },
              take: 10,
            })
          : Promise.resolve([]),
      ])
    : [[], [], []];

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={Stethoscope}
        title="Medoro Doctor Portal"
        sub="Personalized clinician workstation with active OPD queue, inpatient rounding census, verified diagnostics, and EHR links."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4">
          <CardHead title="Clinical Profile & OPD Schedule" className="px-0 pt-0" />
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
              <div className="pt-3 flex flex-wrap gap-2">
                <Link href="/hms/doctor-desk" className="text-[12.5px] font-semibold text-teal hover:underline">Open Doctor Desk →</Link>
                <Link href="/hms/opd" className="text-[12.5px] font-semibold text-teal hover:underline">OPD Queue →</Link>
                <Link href="/hms/ipd" className="text-[12.5px] font-semibold text-teal hover:underline">IPD & Rounds →</Link>
              </div>
            </div>
          ) : (
            <div className="text-[13px] text-faint">
              No clinical doctor profile linked to your user account yet. Link one under <Link href="/hms/doctors" className="text-teal underline">Doctors Directory</Link>.
            </div>
          )}
        </Card>

        <Card className="p-4 lg:col-span-2">
          <CardHead title={`Today's OPD Token Queue (${todayQueue.length})`} className="px-0 pt-0" />
          <div className="space-y-2">
            {todayQueue.length === 0 ? (
              <div className="text-[13px] text-faint py-4">No OPD tokens queued for today.</div>
            ) : (
              todayQueue.map((tok) => (
                <div key={tok.id} className="flex items-center justify-between border-b border-row pb-2 text-[13px] gap-2 flex-wrap">
                  <div>
                    <Badge tone="teal" className="mr-2">{tok.tokenNo}</Badge>
                    <span className="font-medium">{tok.patient.fullName}</span>
                    <span className="font-mono text-muted ml-2">({tok.patient.uhid})</span>
                    <span className="text-muted ml-2">· {tok.appointment?.visitType ?? "OPD"}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone={tok.status === "completed" ? "green" : tok.status === "in_consultation" ? "blue" : "amber"}>{tok.status}</Badge>
                    <Link href={`/hms/patients/${tok.patient.id}`} className="text-teal font-medium no-underline">EHR & e-Rx →</Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <CardHead title={`Active Inpatients & Rounds (${recentAdmissions.length})`} className="px-0 pt-0" />
          <div className="space-y-2">
            {recentAdmissions.length === 0 ? (
              <div className="text-[13px] text-faint py-3">No active inpatients currently assigned.</div>
            ) : (
              recentAdmissions.map((adm) => (
                <div key={adm.id} className="flex items-center justify-between border-b border-row pb-2 text-[13px]">
                  <div>
                    <span className="font-mono font-semibold text-teal mr-2">{adm.ipdNo}</span>
                    <span className="font-medium">{adm.patient.fullName}</span>
                    <span className="text-muted ml-2">· {adm.currentBed.ward.name} / {adm.currentBed.bedCode}</span>
                  </div>
                  <Link href={`/hms/patients/${adm.patient.id}`} className="text-teal font-medium">Chart →</Link>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="p-4">
          <CardHead title="Verified Lab Reports & Recent Patients" className="px-0 pt-0" />
          <div className="space-y-2">
            {verifiedLabs.map((l) => (
              <div key={l.id} className="flex items-center justify-between border-b border-row pb-1.5 text-[13px]">
                <div>
                  <Badge tone="green" className="mr-2">Verified</Badge>
                  <span className="font-medium">{l.testName}</span> · {l.patient.fullName}
                </div>
                <Link href={`/hms/patients/${l.patient.id}`} className="text-teal font-medium">Open Chart →</Link>
              </div>
            ))}
            {recentPatients.slice(0, 6).map((p) => (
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
