import { labPreview } from "@/server/abdm/laboratory";
import { notFound } from "next/navigation";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getLabReportVersion } from "@/domain/hms/lis/service";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function LabReportPrintPage({ params }: { params: Promise<{ resultId: string }> }) {
  const ctx = await requireHmsCtx();
  const { resultId } = await params;

  let rv: Awaited<ReturnType<typeof getLabReportVersion>>;
  try {
    rv = await getLabReportVersion(ctx, resultId);
  } catch {
    notFound();
  }

  const preview = await labPreview(ctx, rv);
  return (
    <div className="max-w-3xl mx-auto bg-white p-8 border border-line rounded-xl print:border-0 print:p-0">
      {preview && <div className="mb-4 rounded-lg border border-line p-3 text-sm print:hidden">
        <strong>ABDM sandbox · {preview.title}</strong>
        <p>{preview.observations} observations encrypted and decrypted locally. No data sent to ABDM.</p>
      </div>}
      <div className="flex items-start justify-between border-b border-line pb-4 mb-4">
        <div>
          <h1 className="text-[20px] font-bold m-0">{rv.hospital.name}</h1>
          <div className="text-[13px] text-muted">Central Diagnostic Laboratory Report · Version {rv.version}</div>
        </div>
        <div className="text-right text-[12.5px]">
          <div className="font-mono font-bold">{rv.labOrder.orderNo}</div>
          <Badge tone={rv.status === "verified" ? "green" : "amber"}>{rv.status.replace(/_/g, " ")}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[13px] bg-page p-3 rounded-lg mb-4">
        <div><strong>Patient:</strong> {rv.patient.fullName} ({rv.patient.uhid})</div>
        <div><strong>Gender:</strong> {rv.patient.gender}</div>
        <div><strong>Test:</strong> {rv.labOrder.testName} ({rv.labOrder.testCode})</div>
        <div><strong>Sample:</strong> {rv.sample ? `${rv.sample.accessionNo} (${rv.sample.sampleType})` : "—"}</div>
      </div>

      <table className="w-full border-collapse text-[13px] mb-5">
        <thead>
          <tr className="bg-subtle text-left text-muted border-b border-line">
            <th className="px-3 py-2">Parameter</th>
            <th className="px-3 py-2">Result</th>
            <th className="px-3 py-2">Unit</th>
            <th className="px-3 py-2">Reference Range</th>
            <th className="px-3 py-2">Flag</th>
          </tr>
        </thead>
        <tbody>
          {rv.items.map((it) => (
            <tr key={it.id} className="border-b border-row">
              <td className="px-3 py-2 font-medium">{it.parameterName}</td>
              <td className="px-3 py-2 font-mono font-semibold">{it.valueText}</td>
              <td className="px-3 py-2 text-muted">{it.unit ?? "—"}</td>
              <td className="px-3 py-2 text-muted">{it.refRangeDisplay ?? "—"}</td>
              <td className="px-3 py-2">
                <Badge tone={it.flag.includes("critical") ? "red" : it.flag === "normal" ? "green" : "amber"}>{it.flag}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="border-t border-line pt-3 flex items-center justify-between text-[12px] text-muted">
        <span>Entered by {rv.enteredByName} · {rv.verifiedByName ? `Verified by Dr ${rv.verifiedByName}` : "Pending Pathologist Verification"}</span>
        {rv.reportHash ? <span className="font-mono">SHA-256: {rv.reportHash.slice(0, 16)}…</span> : null}
      </div>
    </div>
  );
}
