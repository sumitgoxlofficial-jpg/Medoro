import Link from "next/link";
import { notFound } from "next/navigation";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { previewAllowed, previewRecord } from "@/server/abdm/preview";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function RecordPreview() {
  const ctx = await requireHmsCtx();
  if (!previewAllowed(ctx)) notFound();
  const docs = (["Prescription", "DiagnosticReport", "OPConsultation", "DischargeSummary",
    "ImmunizationRecord", "WellnessRecord", "Invoice", "HealthDocumentRecord"] as const).map(kind => previewRecord(ctx, kind));
  return <main className="mx-auto max-w-3xl space-y-5">
    <Link className="text-sm underline" href="/hms/doctor-desk">Back to Doctor Desk</Link>
    <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950">
      <h1 className="text-xl font-semibold">Clinical document examples</h1>
      <strong>Sandbox demonstration only</strong>
      <p>All eight examples were generated and encrypted locally. They contain synthetic data for testing only.</p>
    </div>
    {docs.map(doc => <Card key={doc.kind} className="p-6">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">ABDM · {doc.kind}</p>
      <h2 className="mt-2 text-xl font-semibold">{doc.title}</h2>
      <p className="text-sm text-muted">{new Date(doc.date).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {doc.lines.map((row,i) => <li key={i} className="py-4">
          <h3 className="font-medium">{row.label}</h3><p className="text-sm">{row.detail}</p>
        </li>)}
      </ul>
      <p className="mt-4 text-sm text-muted">Local signature and document integrity verified. Each visit generates a new example.</p>
    </Card>)}
  </main>;
}
