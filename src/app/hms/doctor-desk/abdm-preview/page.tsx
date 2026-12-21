import Link from "next/link";
import { notFound } from "next/navigation";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { previewAllowed, previewPrescription } from "@/server/abdm/preview";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function RecordPreview() {
  const ctx = await requireHmsCtx();
  if (!previewAllowed(ctx)) notFound();
  const doc = previewPrescription(ctx);
  return <main className="mx-auto max-w-3xl space-y-5">
    <Link className="text-sm underline" href="/hms/doctor-desk">Back to Doctor Desk</Link>
    <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950">
      <strong>Sandbox demonstration only</strong>
      <p>This record was created and encrypted locally for this preview. It contains no patient data and has no clinical use.</p>
    </div>
    <Card className="p-6">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">ABDM · {doc.kind}</p>
      <h1 className="mt-2 text-xl font-semibold">{doc.title}</h1>
      <p className="text-sm text-muted">{new Date(doc.date).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {doc.lines.map((row,i) => <li key={i} className="py-4">
          <h2 className="font-medium">{row.label}</h2><p className="text-sm">{row.detail}</p>
        </li>)}
      </ul>
      <p className="mt-4 text-sm text-muted">Local signature and document integrity verified. Each visit generates a new example.</p>
    </Card>
  </main>;
}
