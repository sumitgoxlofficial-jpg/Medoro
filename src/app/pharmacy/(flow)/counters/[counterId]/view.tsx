"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead, Empty } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/field";
import { useActionToast } from "@/components/ui/toast";
import { OrderCard, StatusBadge, label, type OrderRow } from "@/components/pharmaflow/pf-ui";
import { queueActionAction, setCounterStatusAction } from "../../actions";

type Token = { id: string; tokenNo: string; status: string; priorityRank: number; calledAt: string | null; estimatedWaitMinutes: number; counterId: string | null; category: { name: string; color: string | null }; order: OrderRow };
type Data = {
  counter: { id: string; number: number; name: string; status: string; assigneeName: string | null; maxWorkload: number; avgServiceSec: number };
  pharmacy: { id: string; name: string };
  current: Token[]; upNext: Token[]; readyQueue: Token[]; scheduled: OrderRow[]; delayed: OrderRow[]; servedToday: number; workload: number;
  perms: { operate: boolean; dispense: boolean; billing: boolean; override: boolean }; isMine: boolean;
};

export function CounterView({ data, now }: { data: Data; now: number }) {
  const router = useRouter();
  const toast = useActionToast();
  const [pending, start] = useTransition();
  const [reassign, setReassign] = useState<Record<string, string>>({});
  const act = (body: Record<string, unknown>) => start(async () => { const r = await queueActionAction({ pharmacyId: data.pharmacy.id, counterId: data.counter.id, ...body }); if (toast(r) && r.ok) { const called = (r.data as { called?: { tokenNo: string; orderId: string } | null } | undefined)?.called; if (called) router.push(`/pharmacy/orders/${called.orderId}`); else router.refresh(); } else router.refresh(); });
  const open = data.counter.status === "open";
  const disabled = pending || !data.perms.operate || !data.isMine;
  const TokenRow = ({ t, actions }: { t: Token; actions: React.ReactNode }) => (
    <div className="border border-line rounded-lg px-3 py-2 flex items-center gap-3">
      <span className="font-mono font-bold text-[20px] text-teal min-w-[70px]">{t.tokenNo}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2"><Link href={`/pharmacy/orders/${t.order.id}`} className="font-medium text-[13.5px] hover:underline">{t.order.patient.fullName}</Link><StatusBadge status={t.order.status} /><Badge tone="gray">{t.category.name}</Badge>{t.order.fulfilment === "partial" ? <Badge tone="amber">partial</Badge> : null}</div>
        <div className="text-[12px] text-faint truncate">{t.order.orderNo} · {t.order.items.map((i) => i.medicineName).join(", ")}{t.calledAt ? ` · called ${new Date(t.calledAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : ""}</div>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap justify-end">{actions}</div>
    </div>
  );
  return (
    <div className="flex flex-col gap-5">
      <Card className="p-3 flex flex-wrap items-center gap-2">
        <span className="text-[13px] text-muted">Counter status</span>
        <Select value={data.counter.status} disabled={pending || !data.perms.operate} className="w-[110px]" onChange={(e) => start(async () => { if (toast(await setCounterStatusAction({ pharmacyId: data.pharmacy.id, counterId: data.counter.id, status: e.target.value }))) router.refresh(); })}>
          <option value="open">open</option><option value="paused">paused</option><option value="closed">closed</option>
        </Select>
        <span className="text-[12.5px] text-faint">Workload {data.workload}/{data.counter.maxWorkload} · avg {Math.round(data.counter.avgServiceSec / 60)} min per order</span>
        {!data.isMine ? <Badge tone="amber">assigned to {data.counter.assigneeName}</Badge> : null}
        <div className="ml-auto flex gap-2">
          <Button variant="primary" disabled={disabled || !open || data.upNext.length === 0} onClick={() => act({ action: "call_next" })}>Call next to prepare ({data.upNext.length})</Button>
          <Button variant="soft" disabled={disabled || !open || data.readyQueue.filter((t) => t.status === "ready").length === 0} onClick={() => act({ action: "call_collection" })}>Call next for collection ({data.readyQueue.filter((t) => t.status === "ready").length})</Button>
        </div>
      </Card>
      {!open ? <div className="text-[13px] text-amber bg-amber-bg border border-amber-line rounded-lg px-3 py-2">This counter is {data.counter.status}. Open it to call tokens; orders already assigned here stay visible.</div> : null}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Card>
          <CardHead title="Currently processing" sub="Tokens called to this counter" />
          <div className="px-4 pb-4 flex flex-col gap-2">
            {data.current.length === 0 ? <Empty title="No token in hand" body="Call the next token to begin verification, or call a ready order for collection." /> : data.current.map((t) => (
              <TokenRow key={t.id} t={t} actions={<>
                <Link href={`/pharmacy/orders/${t.order.id}`}><Button variant="primary" size="sm">{["ready", "arrived"].includes(t.order.status) ? "Verify identity & dispense" : t.order.status === "verifying" || t.order.status === "queued" ? "Verify prescription" : t.order.status === "verified" ? "Start preparation" : t.order.status === "preparing" ? "Mark ready" : "Open"}</Button></Link>
                {t.order.status === "ready" ? <Button size="sm" disabled={disabled} onClick={() => act({ action: "arrived", tokenId: t.id, expectedVersion: t.order.version })}>Patient arrived</Button> : null}
                <Button size="sm" disabled={disabled} onClick={() => act({ action: "recall", tokenId: t.id })}>Recall</Button>
                <Button size="sm" disabled={disabled} onClick={() => act({ action: "skip", tokenId: t.id })}>Skip</Button>
                <Button size="sm" disabled={disabled} onClick={() => act({ action: "requeue", tokenId: t.id })}>Requeue</Button>
                {data.perms.override ? <span className="flex items-center gap-1"><Input placeholder="Counter id" className="w-[110px] h-7 text-[12px]" value={reassign[t.id] ?? ""} onChange={(e) => setReassign({ ...reassign, [t.id]: e.target.value })} /><Button size="sm" disabled={disabled || !reassign[t.id]} onClick={() => act({ action: "reassign", tokenId: t.id, targetCounterId: reassign[t.id] })}>Reassign</Button></span> : null}
              </>} />
            ))}
          </div>
        </Card>
        <Card>
          <CardHead title={`Up next (${data.upNext.length})`} sub="Waiting tokens this counter may serve, by priority" />
          <div className="px-4 pb-4 flex flex-col gap-2">{data.upNext.length === 0 ? <div className="text-[13px] text-faint">Nothing waiting.</div> : data.upNext.map((t) => <TokenRow key={t.id} t={t} actions={<span className="text-[12px] text-faint">~{t.estimatedWaitMinutes} min</span>} />)}</div>
        </Card>
        <Card>
          <CardHead title={`Ready for collection (${data.readyQueue.length})`} sub="Prepared orders; call the patient, check identity, dispense" />
          <div className="px-4 pb-4 flex flex-col gap-2">{data.readyQueue.length === 0 ? <div className="text-[13px] text-faint">No ready orders.</div> : data.readyQueue.map((t) => <TokenRow key={t.id} t={t} actions={<>{t.status === "called" ? <Badge tone="green">called</Badge> : null}<Button size="sm" disabled={disabled} onClick={() => act({ action: "recall", tokenId: t.id })}>Call</Button><Button size="sm" disabled={disabled || t.order.status !== "ready"} onClick={() => act({ action: "arrived", tokenId: t.id, expectedVersion: t.order.version })}>Arrived</Button><Link href={`/pharmacy/orders/${t.order.id}`}><Button size="sm" variant="primary">Dispense</Button></Link></>} />)}</div>
        </Card>
        <Card>
          <CardHead title={`Scheduled today (${data.scheduled.length})`} sub="Prepare in advance without disrupting the immediate queue" />
          <div className="px-4 pb-4 flex flex-col gap-2">{data.scheduled.length === 0 ? <div className="text-[13px] text-faint">No scheduled collections today.</div> : data.scheduled.map((o) => <OrderCard key={o.id} o={o} now={now} right={<Link href={`/pharmacy/orders/${o.id}`} className="text-teal font-medium">Prepare</Link>} />)}</div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHead title={`Delayed (${data.delayed.length})`} sub="Past their promised time" />
          <div className="px-4 pb-4 flex flex-col gap-2">{data.delayed.length === 0 ? <div className="text-[13px] text-faint">Nothing is late.</div> : data.delayed.map((o) => <OrderCard key={o.id} o={o} now={now} right={<span className="text-bad">{label(o.status)}</span>} />)}</div>
        </Card>
      </div>
    </div>
  );
}
