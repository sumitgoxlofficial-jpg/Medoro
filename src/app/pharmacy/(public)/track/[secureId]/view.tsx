"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BellRing, Pill } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { openCheckout } from "@/components/razorpay";
import { AvailBadge, PayBadge, StatusBadge, inr, label } from "@/components/pharmaflow/pf-ui";
import { usePublicLive } from "@/components/pharmaflow/use-public-live";

type View = {
  orderNo: string; status: string; statusText: string; paymentStatus: string; fulfilment: string; hospitalName: string; pharmacy: { id: string; name: string; location: string | null }; patientName: string;
  token: { tokenNo: string; status: string; category: string; counter: { name: string; number: number } | null; position: number; estimatedWaitMinutes: number } | null;
  booking: { type: string; date: string; time: string | null; status: string } | null; collection: { date: string | null; time: string | null; promisedAt: string | null };
  medicines: { name: string; strength: string | null; qty: number; unit: string; availability: string; dispensedQty: number; note: string | null }[];
  bill: { invoiceNo: string; totalPaise: number; paidPaise: number; duePaise: number; status: string; canPayOnline: boolean } | null;
  timeline: { action: string; status: string | null; at: string }[]; instructions: string; canBook: boolean; canChange: boolean; bookingToken: string; updatedAt: string;
};
const STEPS = ["received", "booked", "queued", "verifying", "verified", "preparing", "ready", "arrived", "dispensed"];

export function TrackView({ token }: { token: string }) {
  const toast = useToast();
  const { data, error, live } = usePublicLive<View>(`/api/v1/pharmacy/tracking/${token}`, `/api/v1/pharmacy/tracking/${token}/events`, 15_000);
  const prev = useRef<string | null>(null);
  const [alerts, setAlerts] = useState(false);
  const [paying, setPaying] = useState(false);
  useEffect(() => {
    if (!data) return;
    const key = `${data.status}:${data.token?.status}:${data.token?.counter?.name}`;
    if (prev.current && prev.current !== key && (data.status === "ready" || data.token?.status === "called" || data.status === "arrived")) {
      if (alerts) {
        try { const a = new AudioContext(); const o = a.createOscillator(); const g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.value = 0.08; o.start(); setTimeout(() => { o.stop(); a.close(); }, 450); } catch { /* no audio */ }
        if ("vibrate" in navigator) navigator.vibrate?.([200, 100, 200]);
        if ("Notification" in window && Notification.permission === "granted") new Notification(data.hospitalName, { body: data.token?.status === "called" ? `Token ${data.token.tokenNo}: please proceed to ${data.token.counter?.name ?? "the counter"}.` : data.statusText });
      }
    }
    prev.current = key;
  }, [data, alerts]);
  const enableAlerts = async () => { if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission().catch(() => undefined); setAlerts(true); toast("Alerts on. Keep this page open.", "green"); };
  const pay = async () => {
    if (!data?.bill) return;
    setPaying(true);
    try {
      const r = await fetch(`/api/v1/pharmacy/tracking/${token}/payment`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const j = (await r.json()) as { data?: { keyId: string; orderId: string; amountPaise: number; currency: string; invoiceNo: string; hospitalName: string; patientContact: string; patientEmail: string }; error?: string };
      if (!r.ok || !j.data) { toast(j.error ?? "Online payment is not available.", "red"); return; }
      const o = j.data;
      await openCheckout({ keyId: o.keyId, orderId: o.orderId, amount: o.amountPaise, currency: o.currency, name: o.hospitalName, description: `Pharmacy bill ${o.invoiceNo}`, prefill: { contact: o.patientContact, email: o.patientEmail }, notes: { invoiceNo: o.invoiceNo } }, async (res) => {
        const v = await fetch(`/api/v1/pharmacy/tracking/${token}/payment`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: res.razorpay_order_id, paymentId: res.razorpay_payment_id, signature: res.razorpay_signature }) });
        const vj = (await v.json().catch(() => ({}))) as { error?: string };
        toast(v.ok ? "Payment confirmed." : vj.error ?? "Payment is being verified; it will reflect shortly.", v.ok ? "green" : "amber");
      }, (msg) => toast(msg, "red"));
    } finally { setPaying(false); }
  };
  if (error && !data) return <Shell><Card className="p-6 text-center text-[14px]">{error}</Card></Shell>;
  if (!data) return <Shell><Card className="p-6 text-center text-faint">Loading…</Card></Shell>;
  const stepIdx = STEPS.indexOf(data.status);
  const highlight = data.status === "ready" || data.status === "arrived" || data.token?.status === "called";
  return (
    <Shell hospital={data.hospitalName} live={live}>
      <Card className={`p-5 flex flex-col items-center text-center gap-1 ${highlight ? "border-ok bg-ok-bg" : ""}`}>
        <div className="text-[12.5px] text-faint">{data.pharmacy.name}{data.pharmacy.location ? ` · ${data.pharmacy.location}` : ""}</div>
        {data.token ? <div className="font-mono font-bold text-[64px] leading-none text-teal">{data.token.tokenNo}</div> : <div className="text-[22px] font-semibold">{data.orderNo}</div>}
        <StatusBadge status={data.status} />
        <div className="text-[16px] font-medium mt-1">{data.token?.status === "called" && data.token.counter ? `Please proceed to ${data.token.counter.name}` : data.statusText}</div>
        {data.token && ["waiting", "called", "in_progress"].includes(data.token.status) ? <div className="text-[13.5px] text-muted">{data.token.position === 0 ? "You are next." : `${data.token.position} ahead of you`} · about {data.token.estimatedWaitMinutes} min</div> : null}
        {data.token?.counter && data.status !== "dispensed" ? <Badge tone="teal">Counter: {data.token.counter.name}</Badge> : null}
        {data.collection.time ? <div className="text-[13px] text-muted">Collection {data.collection.date} at {data.collection.time}</div> : null}
        <div className="flex gap-2 mt-2 flex-wrap justify-center">
          {!alerts ? <Button size="sm" onClick={enableAlerts}><BellRing size={14} /> Sound & vibration alerts</Button> : <Badge tone="green">alerts on</Badge>}
          {data.canBook ? <Link href={`/pharmacy/book/${data.bookingToken}`}><Button size="sm" variant="primary">Choose collection time</Button></Link> : null}
          {data.canChange ? <Link href={`/pharmacy/book/${data.bookingToken}`}><Button size="sm">Change booking</Button></Link> : null}
        </div>
      </Card>
      <Card className="p-4 text-[14px]">
        <div className="flex items-center justify-between mb-2"><span className="font-semibold">Medicines</span>{data.fulfilment === "partial" ? <Badge tone="amber">partial supply</Badge> : null}</div>
        <div className="flex flex-col gap-1.5">{data.medicines.map((m, i) => <div key={i} className="flex items-center justify-between gap-2"><span>{m.name}{m.strength ? ` ${m.strength}` : ""} × {m.qty}{m.note ? <span className="text-[12px] text-amber block">{m.note}</span> : null}</span><AvailBadge status={m.availability} /></div>)}</div>
      </Card>
      <Card className="p-4 text-[14px]">
        <div className="flex items-center justify-between mb-2"><span className="font-semibold">Bill</span><PayBadge status={data.paymentStatus} /></div>
        {data.bill ? <div className="flex flex-col gap-1"><div className="flex justify-between"><span>{data.bill.invoiceNo}</span><span className="font-semibold">{inr(data.bill.totalPaise)}</span></div><div className="flex justify-between text-muted"><span>Paid</span><span>{inr(data.bill.paidPaise)}</span></div>{data.bill.duePaise > 0 ? <div className="flex justify-between text-bad font-medium"><span>Due</span><span>{inr(data.bill.duePaise)}</span></div> : null}{data.bill.canPayOnline ? <Button variant="primary" size="lg" className="mt-2" disabled={paying} onClick={pay}>Pay {inr(data.bill.duePaise)} online</Button> : null}</div> : <div className="text-faint">The bill is raised once your medicines are verified. You can pay at the counter{data.bill === null ? " or online when it is ready" : ""}.</div>}
      </Card>
      <Card className="p-4 text-[13px]">
        <div className="font-semibold mb-2">Progress</div>
        <div className="flex flex-col gap-1">{["Prescription received", "Collection booked", "In queue", "Verification", "Verified", "Preparing", "Ready for collection", "At the counter", "Dispensed"].map((s, i) => <div key={s} className={`flex items-center gap-2 ${i <= stepIdx || data.status === "dispensed" ? "text-ink" : "text-faint"}`}><span className={`size-4 rounded-full border ${i <= stepIdx || data.status === "dispensed" ? "bg-teal border-teal" : "border-line"}`} />{s}</div>)}</div>
        <div className="text-[12px] text-faint mt-3">{data.instructions}</div>
      </Card>
    </Shell>
  );
}

function Shell({ children, hospital, live }: { children: React.ReactNode; hospital?: string; live?: string }) {
  return (
    <main className="mx-auto max-w-[520px] p-4 flex flex-col gap-3">
      <header className="flex items-center gap-2 py-2"><span className="size-9 rounded-lg bg-teal text-white flex items-center justify-center"><Pill size={18} /></span><div className="flex-1"><div className="font-semibold text-[15px] leading-tight">{hospital ?? "Hospital pharmacy"}</div><div className="text-[11.5px] text-faint">Live order tracking · MEDORO PharmaFlow</div></div>{live ? <span className={`text-[11px] ${live === "live" ? "text-ok" : "text-faint"}`}>● {live === "live" ? "live" : "updating"}</span> : null}</header>
      {children}
      <footer className="text-[11.5px] text-faint text-center py-3">This page shows only your own order. Keep the link private.</footer>
    </main>
  );
}
