import { BarChart3 } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { analytics } from "@/domain/pharmaflow/analytics";
import { paymentReconciliation } from "@/domain/pharmaflow/billing";
import { PageHead } from "@/components/page-head";
import { Card, CardHead, Empty } from "@/components/ui/card";
import { Stat } from "@/components/pharmaflow/pf-ui";
import { pickPharmacy } from "../_pharmacy";
import { RangeForm } from "./range";

export const dynamic = "force-dynamic";
const fmt = (n: number | null, unit = "") => (n === null ? "—" : `${n}${unit}`);

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ pharmacyId?: string; from?: string; to?: string }> }) {
  const ctx = await requireHmsCtx();
  const sp = await searchParams;
  const { pharmacies, pharmacy } = await pickPharmacy(ctx, sp.pharmacyId);
  const to = sp.to ?? new Date().toISOString().slice(0, 10);
  const from = sp.from ?? new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  if (!pharmacy) return <div className="flex flex-col gap-5"><PageHead icon={BarChart3} title="Reports & Analytics" /><Card><Empty title="No pharmacy configured yet" /></Card></div>;
  const [a, recon] = await Promise.all([analytics(ctx, pharmacy.id, { from, to }), ctx.hmsPerms.has("hms.pharmaflow.billing") ? paymentReconciliation(ctx, pharmacy.id, to) : null]);
  return (
    <div className="flex flex-col gap-5">
      <PageHead icon={BarChart3} title="Reports & Analytics" sub={`${pharmacy.name} · ${from} → ${to} · computed from real orders; “—” means no data yet.`} />
      <RangeForm pharmacies={pharmacies.map((p) => ({ id: p.id, name: p.name }))} pharmacyId={pharmacy.id} from={from} to={to} />
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <Stat label="Orders" value={a.volume.orders} /><Stat label="Dispensed" value={a.volume.dispensed} tone="green" /><Stat label="Cancelled" value={a.volume.cancelled} tone="gray" /><Stat label="No-shows" value={a.volume.noShow} tone="red" /><Stat label="Partial supply" value={a.volume.partial} tone="amber" /><Stat label="Delayed" value={a.volume.delayed} tone="amber" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card><CardHead title="Times (average minutes)" /><div className="px-4 pb-4 text-[13px] flex flex-col gap-1">{([["Prescription → dispensed", a.times.processingMinutes], ["Received → verified", a.times.verificationMinutes], ["Preparation", a.times.preparationMinutes], ["Patient waiting (token → called)", a.times.waitingMinutes], ["Collection delay vs promise", a.times.collectionDelayMinutes], ["Counter service", a.times.counterServiceMinutes]] as [string, number | null][]).map(([l, v]) => <div key={l} className="flex justify-between"><span>{l}</span><span className="font-semibold">{fmt(v, " min")}</span></div>)}</div></Card>
        <Card><CardHead title="Throughput" /><div className="px-4 pb-4 text-[13px] flex flex-col gap-1"><div className="flex justify-between"><span>Scheduled : walk-in / now</span><span className="font-semibold">{a.throughput.scheduledVsWalkIn.scheduled} : {a.throughput.scheduledVsWalkIn.walkIn}</span></div><div className="flex justify-between"><span>Slot utilisation</span><span className="font-semibold">{fmt(a.throughput.slotUtilisationPct, "%")}</span></div><div className="text-[11.5px] uppercase text-faint font-medium mt-2">Per counter</div>{a.throughput.perCounter.map((c) => <div key={c.counter} className="flex justify-between"><span>{c.counter}</span><span>{c.orders}</span></div>)}<div className="text-[11.5px] uppercase text-faint font-medium mt-2">Per pharmacist</div>{a.throughput.perPharmacist.map((c) => <div key={c.pharmacist} className="flex justify-between"><span>{c.pharmacist}</span><span>{c.orders}</span></div>)}</div></Card>
        <Card><CardHead title="Quality & revenue" /><div className="px-4 pb-4 text-[13px] flex flex-col gap-1"><div className="flex justify-between"><span>Medicine availability rate</span><span className="font-semibold">{fmt(a.quality.availabilityRatePct, "%")}</span></div><div className="flex justify-between"><span>Partial fulfilment</span><span className="font-semibold">{fmt(a.quality.partialFulfilmentPct, "%")}</span></div><div className="flex justify-between"><span>No-show rate</span><span className="font-semibold">{fmt(a.quality.noShowPct, "%")}</span></div><div className="flex justify-between"><span>Pharmacy / waiting grievances</span><span className="font-semibold">{a.quality.grievances}</span></div><div className="flex justify-between border-t border-line pt-1 mt-1"><span>Collected ({a.revenue.payments} payments)</span><span className="font-semibold">₹{(a.revenue.collectedPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></div></div></Card>
      </div>
      {recon ? <Card><CardHead title={`Cashier reconciliation · ${recon.date}`} sub="Pharmacy bills only (payments and refunds posted that day)" /><div className="px-4 pb-4 text-[13px]"><div className="flex flex-wrap gap-3 mb-2">{Object.entries(recon.byMode).map(([k, v]) => <span key={k} className="border border-line rounded-lg px-3 py-1.5">{k.replace(":", " · ")}: <b>₹{(v.paise / 100).toFixed(2)}</b> ({v.count})</span>)}{Object.keys(recon.byMode).length === 0 ? <span className="text-faint">No payments that day.</span> : null}</div><table className="w-full"><tbody>{recon.payments.map((p) => <tr key={p.id} className="border-t border-line"><td className="py-1">{new Date(p.paidAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</td><td>{p.receiptNo}</td><td>{p.invoice.invoiceNo} · {p.invoice.pfOrders[0]?.orderNo ?? ""}</td><td>{p.kind} · {p.mode}</td><td>{p.cashierName}</td><td className="text-right">{p.kind === "refund" ? "−" : ""}₹{(Number(p.amountPaise) / 100).toFixed(2)}</td></tr>)}</tbody></table></div></Card> : null}
    </div>
  );
}
