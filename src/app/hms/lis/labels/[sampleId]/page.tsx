import { notFound } from "next/navigation";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

export default async function LabSampleLabelPage({ params }: { params: Promise<{ sampleId: string }> }) {
  const ctx = await requireHmsCtx();
  const { sampleId } = await params;

  const sample = await db.labSample.findFirst({
    where: { id: sampleId, tenantId: ctx.tenantId },
    include: {
      hospital: { select: { name: true, code: true } },
      patient: { select: { uhid: true, fullName: true, gender: true } },
      orders: { select: { orderNo: true, testCode: true } },
    },
  });
  if (!sample) notFound();

  const bars = sample.barcode.split("").map((ch, idx) => {
    const w = (ch.charCodeAt(0) % 3) + 1;
    const x = idx * 6;
    return { x, w };
  });

  return (
    <div className="max-w-sm mx-auto bg-white border border-line rounded-xl p-5 print:border-0">
      <div className="text-[11px] font-semibold uppercase text-muted">{sample.hospital.name}</div>
      <div className="text-[15px] font-bold mt-0.5">{sample.patient.fullName}</div>
      <div className="text-[12px] font-mono text-teal">{sample.patient.uhid} · {sample.patient.gender}</div>
      <svg viewBox={`0 0 ${bars.length * 6 + 8} 44`} className="w-full h-12 my-2" aria-label={`Barcode ${sample.barcode}`}>
        {bars.map((b, i) => (
          <rect key={i} x={b.x + 2} y={2} width={b.w} height={40} fill="#111827" />
        ))}
      </svg>
      <div className="font-mono text-[13px] font-bold tracking-wider text-center">{sample.barcode}</div>
      <div className="text-[11.5px] text-muted mt-2 flex justify-between">
        <span>{sample.accessionNo}</span>
        <span>{sample.sampleType} / {sample.containerType}</span>
      </div>
      <div className="text-[11px] font-mono mt-1">
        Tests: {sample.orders.map((o) => o.testCode).join(", ") || "—"}
      </div>
    </div>
  );
}
