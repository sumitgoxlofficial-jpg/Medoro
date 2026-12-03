import { notFound } from "next/navigation";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getEncounterDetail } from "@/domain/hms/encounter/service";

export const dynamic = "force-dynamic";

export default async function PrintEncounterPage({ params }: { params: Promise<{ encounterId: string }> }) {
  const ctx = await requireHmsCtx();
  const { encounterId } = await params;

  let enc: Awaited<ReturnType<typeof getEncounterDetail>>;
  try {
    enc = await getEncounterDetail(ctx, encounterId);
  } catch {
    notFound();
  }

  const latestNote = enc.notes[0];
  return (
    <div className="max-w-3xl mx-auto bg-white p-8 border border-line rounded-xl print:border-0 print:p-0">
      <div className="flex items-start justify-between border-b border-line pb-4 mb-4">
        <div>
          <h1 className="text-[20px] font-bold m-0">{enc.hospital.name}</h1>
          <div className="text-[13px] text-muted">{enc.department.name} · OPD Consultation & E-Prescription</div>
        </div>
        <div className="text-right text-[12.5px]">
          <div className="font-mono font-bold">{enc.encounterNo}</div>
          <div>{new Date(enc.startedAt).toLocaleDateString()}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[13px] bg-page p-3 rounded-lg mb-4">
        <div><strong>Patient:</strong> {enc.patient.fullName} ({enc.patient.uhid})</div>
        <div><strong>Gender / Blood:</strong> {enc.patient.gender} / {enc.patient.bloodGroup}</div>
        <div><strong>Consultant:</strong> Dr {enc.doctor.fullName} ({enc.doctor.qualification})</div>
        <div><strong>Reg No:</strong> {enc.doctor.registrationNo}</div>
      </div>

      {latestNote ? (
        <div className="space-y-2 text-[13px] mb-4">
          <h2 className="text-[14px] font-semibold border-b border-line-soft pb-1">Clinical Summary (v{latestNote.version})</h2>
          {latestNote.subjective ? <div><strong>Subjective:</strong> {latestNote.subjective}</div> : null}
          {latestNote.objective ? <div><strong>Objective:</strong> {latestNote.objective}</div> : null}
          {latestNote.assessment ? <div><strong>Assessment:</strong> {latestNote.assessment}</div> : null}
          {latestNote.plan ? <div><strong>Plan:</strong> {latestNote.plan}</div> : null}
        </div>
      ) : null}

      {enc.diagnoses.length > 0 ? (
        <div className="mb-4 text-[13px]">
          <h2 className="text-[14px] font-semibold border-b border-line-soft pb-1">Diagnoses</h2>
          <ul className="list-disc pl-5 mt-1">
            {enc.diagnoses.map((d) => (
              <li key={d.id}>{d.icdCode ? `[${d.icdCode}] ` : ""}{d.description} ({d.diagnosisType})</li>
            ))}
          </ul>
        </div>
      ) : null}

      {enc.prescriptions.length > 0 ? (
        <div className="mb-4 text-[13px]">
          <h2 className="text-[14px] font-semibold border-b border-line-soft pb-1">Rx / Medications</h2>
          {enc.prescriptions.map((rx) => (
            <div key={rx.id} className="mt-2">
              <div className="font-mono text-[12px] text-muted">{rx.rxNo}</div>
              <ul className="list-disc pl-5">
                {rx.lines.map((l) => (
                  <li key={l.id}>{l.medicineName} — {l.dosage}, {l.frequency} for {l.durationDays} days (Qty {l.quantity}) {l.instructions ?? ""}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}

      <div className="border-t border-line pt-3 mt-6 flex items-center justify-between text-[12px] text-muted">
        <span>{enc.signedByName ? `Digitally Signed by ${enc.signedByName}` : "Draft Consultation"}</span>
        {enc.signatureHash ? <span className="font-mono">Digest: {enc.signatureHash.slice(0, 16)}…</span> : null}
      </div>
    </div>
  );
}
