import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getHospitalInvoiceDetail } from "@/domain/hms/billing/service";

export const dynamic = "force-dynamic";

const fmtInr = (p: bigint) => `₹${(Number(p) / 100).toFixed(2)}`;

export default async function HmsInvoicePrintPage({ params }: { params: Promise<{ invoiceId: string }> }) {
  const ctx = await requireHmsCtx();
  const { invoiceId } = await params;

  const inv = await getHospitalInvoiceDetail(ctx, invoiceId).catch(() => null);
  if (!inv) notFound();

  return (
    <div className="max-w-3xl mx-auto bg-white border border-line rounded-xl p-6 print:border-0 print:p-0">
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-line print:hidden">
        <Link href="/hms/billing" className="inline-flex items-center gap-1.5 text-[13px] text-teal font-medium">
          <ArrowLeft size={14} /> Back to Billing
        </Link>
        <span className="text-[12px] text-muted">Use browser Print (Ctrl+P) to save PDF or print receipt</span>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4 pt-4 pb-4 border-b border-line">
        <div>
          <h1 className="m-0 text-[20px] font-bold">{inv.hospital.name}</h1>
          <div className="text-[12.5px] text-muted mt-0.5">
            {inv.organization.legalName ?? inv.organization.name} · Unit {inv.hospital.code}
            {inv.hospital.city ? ` · ${inv.hospital.city}` : ""}
          </div>
          {inv.hospital.phone ? <div className="text-[12px] font-mono text-muted">Phone: {inv.hospital.phone}</div> : null}
        </div>
        <div className="text-right">
          <div className="font-mono text-[16px] font-bold">{inv.invoiceNo}</div>
          <div className="text-[12px] text-muted">Issued: {new Date(inv.createdAt).toLocaleString()}</div>
          <div className="text-[12px] uppercase font-semibold text-teal mt-0.5">{inv.billingType} · {inv.status}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 py-4 border-b border-line text-[13px]">
        <div>
          <div className="text-muted text-[11.5px] uppercase font-semibold">Patient</div>
          <div className="font-semibold text-[14px]">{inv.patient.fullName}</div>
          <div className="font-mono text-[12px]">UHID: {inv.patient.uhid}</div>
        </div>
        <div className="text-right">
          <div className="text-muted text-[11.5px] uppercase font-semibold">Tariff & Coverage</div>
          <div>{inv.tariffPlan ? `${inv.tariffPlan.code} · ${inv.tariffPlan.name} (${inv.tariffPlan.discountPct}% off)` : "Standard Rack Rate"}</div>
          <div className="text-[12px] text-muted">Prepared by: {inv.createdBy}</div>
        </div>
      </div>

      <table className="w-full border-collapse text-[13px] mt-4">
        <thead>
          <tr className="border-b border-line text-left text-muted">
            <th className="py-2 pr-3">Description</th>
            <th className="py-2 pr-3">Category</th>
            <th className="py-2 pr-3 text-right">Qty</th>
            <th className="py-2 pr-3 text-right">Unit Rate</th>
            <th className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {inv.lines.map((l) => (
            <tr key={l.id} className="border-b border-row">
              <td className="py-2 pr-3 font-medium">{l.description}</td>
              <td className="py-2 pr-3 text-muted">{l.category}</td>
              <td className="py-2 pr-3 text-right font-mono">{l.qty}</td>
              <td className="py-2 pr-3 text-right font-mono">{fmtInr(l.unitRatePaise)}</td>
              <td className="py-2 text-right font-mono">{fmtInr(l.totalPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-end mt-4">
        <div className="w-72 flex flex-col gap-1.5 text-[13px]">
          <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{fmtInr(inv.subtotalPaise)}</span></div>
          <div className="flex justify-between text-muted"><span>Discount</span><span className="font-mono">-{fmtInr(inv.discountPaise)}</span></div>
          <div className="flex justify-between font-semibold border-t border-line pt-1.5"><span>Net Bill</span><span className="font-mono">{fmtInr(inv.netPaise)}</span></div>
          {inv.corporateSharePaise > 0n ? (
            <div className="flex justify-between text-muted"><span>Corporate / Beneficiary Share</span><span className="font-mono">{fmtInr(inv.corporateSharePaise)}</span></div>
          ) : null}
          <div className="flex justify-between"><span>Patient Payable</span><span className="font-mono">{fmtInr(inv.patientSharePaise)}</span></div>
          <div className="flex justify-between text-ok"><span>Total Paid</span><span className="font-mono">{fmtInr(inv.paidPaise)}</span></div>
          <div className="flex justify-between font-bold border-t border-line pt-1.5"><span>Balance Due</span><span className="font-mono">{fmtInr(inv.duePaise)}</span></div>
        </div>
      </div>

      {inv.payments.length > 0 ? (
        <div className="mt-6 pt-4 border-t border-line">
          <h2 className="text-[14px] font-semibold mb-2">Receipts & Refunds</h2>
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th className="py-1.5 pr-3">Receipt #</th>
                <th className="py-1.5 pr-3">Date</th>
                <th className="py-1.5 pr-3">Type / Mode</th>
                <th className="py-1.5 pr-3">Reference</th>
                <th className="py-1.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {inv.payments.map((p) => (
                <tr key={p.id} className="border-b border-row">
                  <td className="py-1.5 pr-3 font-mono font-medium">{p.receiptNo}</td>
                  <td className="py-1.5 pr-3 text-muted">{new Date(p.paidAt).toLocaleString()}</td>
                  <td className="py-1.5 pr-3 uppercase">{p.kind} · {p.mode}</td>
                  <td className="py-1.5 pr-3 font-mono">{p.referenceNo ?? "—"}</td>
                  <td className="py-1.5 text-right font-mono">{p.kind === "refund" ? "-" : ""}{fmtInr(p.amountPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
