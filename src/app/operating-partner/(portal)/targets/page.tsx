import Link from "next/link";
import { requireOpPartner } from "@/oppartner/auth";
import { targetsView } from "@/oppartner/service";
import { addDays } from "@/lib/dates";
import { nextMonth } from "@/oppartner/calc";
import { Bar, Card, Page, Pill, Stat, Table, Td, money, monthLabel, pct } from "../../kit";
import { AckButton } from "./ack";

export const metadata = { title: "Sales targets" };

export default async function Targets({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireOpPartner();
  const v = await targetsView(me, (await searchParams).month);
  const total = v.rows.reduce((a, r) => a + (r.targetPaise ?? 0), 0), sales = v.rows.reduce((a, r) => a + r.salesPaise, 0);
  const pendingAck = v.rows.some((r) => r.targetPaise !== null && !r.acked);
  const prev = addDays(v.month + "-01", -1).slice(0, 7), next = nextMonth(v.month);
  return (
    <Page title="Sales targets" sub="Medoro sets each employee’s monthly target and the team target (before GST) in writing. Your job is to supervise and support the team towards them; targets are not a guarantee of sales. A revised target needs your acknowledgement."
      right={<div className="flex items-center gap-3 text-[14px]"><Link href={`?month=${prev}`} className="text-[#0B5E5B] font-semibold no-underline">← Prev</Link><b>{monthLabel(v.month)}</b><Link href={`?month=${next}`} className="text-[#0B5E5B] font-semibold no-underline">Next →</Link></div>}>
      <div className="grid grid-cols-3 gap-4 max-[700px]:grid-cols-1">
        <Stat label="Team target" value={total ? money(total) : "—"} />
        <Stat label="Team sales (ex GST)" value={money(sales)} />
        <Stat label="Achieved" value={total ? `${pct(sales, total)}%` : "—"} tone={total && sales >= total ? "good" : undefined} />
      </div>
      <Card title="Employee-wise targets" >
        <Table head={["Employee", "Target", "Sales (ex GST)", "Achieved", "Acknowledged"]} empty={v.rows.length ? undefined : "No employees are assigned to you yet."}>
          {v.rows.map((r) => (
            <tr key={r.id}><Td><b>{r.name}</b> <span className="text-[12px] text-[#64748B]">{r.empNo}</span></Td><Td right>{r.targetPaise === null ? "Not set" : money(r.targetPaise)}</Td><Td right>{money(r.salesPaise)}</Td>
              <Td>{r.targetPaise ? <div className="flex items-center gap-2"><Bar value={pct(r.salesPaise, r.targetPaise)} /><span className="text-[12px] tabular-nums">{pct(r.salesPaise, r.targetPaise)}%</span></div> : "—"}</Td>
              <Td>{r.targetPaise === null ? "" : r.acked ? <Pill tone="good">Yes</Pill> : <Pill tone="warn">Pending</Pill>}</Td></tr>
          ))}
        </Table>
        {pendingAck && <div className="mt-4"><AckButton month={v.month} /></div>}
      </Card>
    </Page>
  );
}
