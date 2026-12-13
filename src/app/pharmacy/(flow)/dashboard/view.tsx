"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AlertTriangle, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead, Empty } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { OrderCard, Stat, type OrderRow } from "@/components/pharmaflow/pf-ui";
import { setCounterStatusAction } from "../actions";

type Data = {
  pharmacy: { id: string; name: string };
  today: string;
  stats: Record<string, number>;
  sections: Record<string, OrderRow[]>;
  inventory: { lowStock: { id: string; name: string; qty: number; reorderLevel: number }[]; shortages: { medicineName: string; _count: { _all: number } }[] };
  counters: { id: string; number: number; name: string; status: string; assignedUserId: string | null }[];
  departments: { id: string; name: string }[];
  doctors: { id: string; fullName: string }[];
  perms: { operate: boolean; billing: boolean; helpdesk: boolean; manage: boolean; override: boolean };
};

const SECTIONS: { key: string; title: string; sub: string }[] = [
  { key: "newRx", title: "A · New prescriptions", sub: "Finalised by doctors, patient yet to choose a collection time" },
  { key: "collectNow", title: "B · Collect now", sub: "Immediate queue and walk-ins" },
  { key: "scheduledToday", title: "C · Today's scheduled", sub: "Prepare ahead of the slot" },
  { key: "scheduledTomorrow", title: "D · Tomorrow's scheduled", sub: "Plan stock and staffing" },
  { key: "verification", title: "E · Verification queue", sub: "Pharmacist review and clarifications" },
  { key: "preparation", title: "F · Preparation queue", sub: "Verified, stock reserved FEFO" },
  { key: "ready", title: "G · Ready for collection", sub: "Waiting for the patient at the counter" },
  { key: "billingPending", title: "H · Billing pending", sub: "Bill not raised or balance due" },
  { key: "history", title: "I · Dispensing history", sub: "Completed, cancelled and no-shows in range" },
  { key: "exceptions", title: "J · Exceptions & delays", sub: "Clarifications, delays, partial supply" },
];

export function DashboardView({ data, pharmacies, filters, now }: { data: Data; pharmacies: { id: string; name: string }[]; filters: Record<string, string | undefined>; now: number }) {
  const router = useRouter();
  const toast = useActionToast();
  const [pending, start] = useTransition();
  const [section, setSection] = useState<string>(filters.section ?? "collectNow");
  const [q, setQ] = useState(filters.q ?? "");
  const apply = (patch: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...filters, pharmacyId: data.pharmacy.id, ...patch })) if (v) sp.set(k, v);
    router.push(`/pharmacy/dashboard?${sp.toString()}`);
  };
  const s = data.stats;
  const rows = data.sections[section] ?? [];
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
        <Stat label="Rx today" value={s.totalToday} />
        <Stat label="New" value={s.newRx} tone="blue" />
        <Stat label="Immediate" value={s.immediate} tone="amber" />
        <Stat label="Scheduled today" value={s.scheduled} tone="purple" />
        <Stat label="Verification" value={s.verification} tone="amber" />
        <Stat label="Preparing" value={s.preparation} tone="purple" />
        <Stat label="Ready" value={s.ready} tone="green" />
        <Stat label="Billing pending" value={s.billingPending} tone="amber" />
        <Stat label="Completed" value={s.completed} tone="green" />
        <Stat label="Cancelled / no-show" value={s.cancelled} tone="gray" />
        <Stat label="Shortages" value={s.shortages} tone={s.shortages ? "red" : "gray"} />
        <Stat label="Low stock" value={s.lowStock} tone={s.lowStock ? "red" : "gray"} />
      </div>

      <Card className="p-3 flex flex-wrap items-center gap-2">
        {pharmacies.length > 1 ? <Select value={data.pharmacy.id} onChange={(e) => apply({ pharmacyId: e.target.value })} className="w-[200px]">{pharmacies.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select> : null}
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); apply({ q }); }}>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Token, order, Rx, UHID or name" className="w-[260px]" />
          <Button type="submit" variant="outline"><Search size={14} /> Search</Button>
        </form>
        <Select value={filters.departmentId ?? ""} onChange={(e) => apply({ departmentId: e.target.value || undefined })} className="w-[170px]"><option value="">All departments</option>{data.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
        <Select value={filters.doctorId ?? ""} onChange={(e) => apply({ doctorId: e.target.value || undefined })} className="w-[170px]"><option value="">All doctors</option>{data.doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}</Select>
        <Select value={filters.priority ?? ""} onChange={(e) => apply({ priority: e.target.value || undefined })} className="w-[130px]"><option value="">Any priority</option><option value="1">1 · Emergency</option><option value="2">2 · Priority</option><option value="3">3 · Senior</option><option value="4">4 · General</option></Select>
        <Select value={filters.counterId ?? ""} onChange={(e) => apply({ counterId: e.target.value || undefined })} className="w-[150px]"><option value="">All counters</option>{data.counters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
        <Select value={filters.bookingType ?? ""} onChange={(e) => apply({ bookingType: e.target.value || undefined })} className="w-[140px]"><option value="">Any booking</option><option value="now">Now</option><option value="scheduled">Scheduled</option><option value="walk_in">Walk-in</option></Select>
        <Input type="date" value={filters.from ?? ""} onChange={(e) => apply({ from: e.target.value || undefined })} className="w-[150px]" title="History from" />
        <Input type="date" value={filters.to ?? ""} onChange={(e) => apply({ to: e.target.value || undefined })} className="w-[150px]" title="History to" />
        {Object.keys(filters).some((k) => !["pharmacyId", "section"].includes(k) && filters[k]) ? <Button variant="ghost" onClick={() => router.push(`/pharmacy/dashboard?pharmacyId=${data.pharmacy.id}`)}>Clear</Button> : null}
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-5">
        <Card className="min-w-0">
          <div className="px-4 pt-3.5 pb-2 flex flex-col gap-2">
            <Segmented size="sm" value={section} onChange={setSection} options={SECTIONS.map((x) => ({ value: x.key, label: `${x.title.split(" · ")[1]} (${data.sections[x.key]?.length ?? 0})` }))} />
            <div className="text-[12.5px] text-faint">{SECTIONS.find((x) => x.key === section)?.sub}</div>
          </div>
          <div className="px-4 pb-4 flex flex-col gap-2">
            {rows.length === 0 ? <Empty title="Nothing here right now" body="Orders move between sections automatically as pharmacists work." /> : rows.map((o) => <OrderCard key={o.id} o={o} now={now} right={<Link href={`/pharmacy/orders/${o.id}`} className="text-teal font-medium">Open</Link>} />)}
          </div>
        </Card>
        <div className="flex flex-col gap-5">
          <Card>
            <CardHead title="Counters" sub="Open a counter to start calling tokens" />
            <div className="px-4 pb-4 flex flex-col gap-2">
              {data.counters.map((c) => (
                <div key={c.id} className="flex items-center gap-2 border border-line rounded-lg px-3 py-2">
                  <Link href={`/pharmacy/counters/${c.id}`} className="font-medium text-[13.5px] flex-1 hover:underline">{c.name}</Link>
                  <Badge tone={c.status === "open" ? "green" : c.status === "paused" ? "amber" : "gray"}>{c.status}</Badge>
                  {data.perms.operate ? (
                    <Select value={c.status} disabled={pending} className="w-[96px] h-7 text-[12px]" onChange={(e) => start(async () => { if (toast(await setCounterStatusAction({ pharmacyId: data.pharmacy.id, counterId: c.id, status: e.target.value }))) router.refresh(); })}>
                      <option value="open">open</option><option value="paused">paused</option><option value="closed">closed</option>
                    </Select>
                  ) : null}
                </div>
              ))}
              {data.counters.length === 0 ? <div className="text-[13px] text-faint">No counters configured.</div> : null}
            </div>
          </Card>
          <Card>
            <CardHead title="K · Inventory alerts" sub="From the live stock ledger" right={<AlertTriangle size={16} className={data.inventory.lowStock.length ? "text-bad" : "text-faint"} />} />
            <div className="px-4 pb-4 flex flex-col gap-2 text-[13px]">
              {data.inventory.shortages.length ? <div><div className="text-[11.5px] uppercase text-faint font-medium mb-1">Prescribed but short</div>{data.inventory.shortages.map((x) => <div key={x.medicineName} className="flex justify-between"><span className="truncate">{x.medicineName}</span><Badge tone="amber">{x._count._all} orders</Badge></div>)}</div> : null}
              {data.inventory.lowStock.length ? <div><div className="text-[11.5px] uppercase text-faint font-medium mb-1 mt-2">Below reorder level</div>{data.inventory.lowStock.map((x) => <div key={x.id} className="flex justify-between"><span className="truncate">{x.name}</span><span className="text-faint">{x.qty} / {x.reorderLevel}</span></div>)}</div> : null}
              {!data.inventory.shortages.length && !data.inventory.lowStock.length ? <div className="text-faint">No shortages or low stock.</div> : null}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
