import { requireHmsCtx } from "@/domain/hms/next-context";
import { getOrderDetail } from "@/domain/pharmaflow/workflow";
import { bookingUrl, trackingUrl } from "@/domain/pharmaflow/notify";
import { PATIENT_STATUS_TEXT, type OrderStatus } from "@/domain/pharmaflow/state";
import { AutoPrint } from "./auto-print";

export const dynamic = "force-dynamic";

/** Printable token / collection slip for patients without a smartphone. Token and order numbers only; no medicine list. */
export default async function PrintSlip({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHmsCtx();
  const { id } = await params;
  const d = await getOrderDetail(ctx, id);
  const t = d.order.tokens.find((x) => ["waiting", "called", "in_progress", "ready"].includes(x.status));
  const b = d.order.bookings.find((x) => ["confirmed", "rescheduled"].includes(x.status));
  const link = ["received", "no_show", "expired"].includes(d.order.status) ? bookingUrl(d.order.trackingToken) : trackingUrl(d.order.trackingToken);
  return (
    <main className="mx-auto max-w-[360px] p-6 font-sans text-[14px] text-black bg-white print:p-2">
      <div className="text-center border-b border-black pb-2 mb-3"><div className="font-bold text-[16px]">{d.pharmacy.name}</div><div>Pharmacy collection slip</div></div>
      <div className="flex justify-between"><span>Order</span><b>{d.order.orderNo}</b></div>
      <div className="flex justify-between"><span>Patient</span><b>{d.order.patient.fullName}</b></div>
      <div className="flex justify-between"><span>UHID</span><span>{d.order.patient.uhid}</span></div>
      {t ? <div className="text-center my-4"><div className="text-[12px] uppercase">Token</div><div className="font-mono font-bold text-[48px] leading-none">{t.tokenNo}</div>{t.counter ? <div>Counter: {t.counter.name}</div> : null}</div> : null}
      {b ? <div className="flex justify-between"><span>Collection</span><b>{b.bookingType === "scheduled" && b.slot ? `${b.collectionDate.toISOString().slice(0, 10)} ${b.slot.startTime}` : "Now"}</b></div> : null}
      <div className="mt-2">{PATIENT_STATUS_TEXT[d.order.status as OrderStatus]}</div>
      <div className="mt-3 text-[12px] break-all">Track or book online: {link}</div>
      <div className="mt-4 text-[11px] text-center">{new Date().toLocaleString("en-IN")} · Keep this slip until collection.</div>
      <AutoPrint />
    </main>
  );
}
