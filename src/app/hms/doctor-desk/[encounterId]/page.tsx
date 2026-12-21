import { encounterPreview } from "@/server/abdm/encounter";
import { notFound } from "next/navigation";
import { Stethoscope } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getEncounterDetail } from "@/domain/hms/encounter/service";
import { listDepartments, listHospitals } from "@/domain/hms/org/service";
import { listClinicalDoctors } from "@/domain/hms/doctor/service";
import { db } from "@/server/db";
import { PageHead } from "@/components/page-head";
import { DoctorDeskWorkbench } from "./view";

export const dynamic = "force-dynamic";

export default async function EncounterWorkbenchPage({ params }: { params: Promise<{ encounterId: string }> }) {
  const ctx = await requireHmsCtx();
  const { encounterId } = await params;

  let encounter: Awaited<ReturnType<typeof getEncounterDetail>>;
  let medicines: { id: string; name: string; generic: string; strength: string; form: string }[];
  let hospitals: Awaited<ReturnType<typeof listHospitals>>;
  let departments: Awaited<ReturnType<typeof listDepartments>>;
  let doctors: Awaited<ReturnType<typeof listClinicalDoctors>>;

  try {
    [encounter, medicines, hospitals, departments, doctors] = await Promise.all([
      getEncounterDetail(ctx, encounterId),
      db.medicine.findMany({
        where: { tenantId: ctx.tenantId, active: true },
        select: { id: true, name: true, generic: true, strength: true, form: true },
        orderBy: { name: "asc" },
        take: 300,
      }),
      listHospitals(ctx),
      listDepartments(ctx),
      listClinicalDoctors(ctx),
    ]);
  } catch {
    notFound();
  }

  const drafts = encounterPreview(ctx, encounter);
  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={Stethoscope}
        title={`${encounter.encounterNo} · ${encounter.patient.fullName} (${encounter.patient.uhid})`}
        sub={`Dr ${encounter.doctor.fullName} · ${encounter.department.name} · ${encounter.hospital.name}`}
      />
      {drafts.length > 0 && <details className="rounded-lg border border-line p-4">
        <summary className="cursor-pointer font-medium">ABDM sandbox · {drafts.length} local document previews</summary>
        <p className="my-2 text-sm text-muted">Test chart only. These summaries were encrypted and decrypted locally. No records were sent to ABDM.</p>
        {drafts.map((doc, index) => <section className="mt-3" key={index}>
          <h2 className="font-semibold">{doc.title}</h2>
          <p className="text-sm text-muted">{doc.date}</p>
          {doc.lines.map((line, i) => <p key={i}>{line.label} — {line.detail}</p>)}
        </section>)}
      </details>}
      <DoctorDeskWorkbench
        encounter={encounter}
        medicines={medicines}
        hospitals={hospitals}
        departments={departments}
        doctors={doctors}
        canWrite={ctx.hmsPerms.has("hms.encounter.write")}
        canSign={ctx.hmsPerms.has("hms.encounter.sign")}
      />
    </div>
  );
}
