import Link from "next/link";
import { requireOpPartner } from "@/oppartner/auth";
import { overview } from "@/oppartner/service";
import { STATEMENT_STATUS } from "@/oppartner/calc";
import { Bar, Card, Page, Pill, Stat, Table, Td, money, monthLabel, pct } from "../kit";

export const metadata = { title: "Operating partner dashboard" };

export default async function Dashboard() {
  const me = await requireOpPartner();
  const o = await overview(me);
  const ach = pct(o.salesPaise, o.targetPaise);
  const todo: [string, string][] = [];
  if (o.pendingAck) todo.push([`${o.pendingAck} monthly target${o.pendingAck > 1 ? "s" : ""} to acknowledge`, "/operating-partner/targets"]);
  for (const s of o.statements) {
    if (s.status === "issued") todo.push([`Review the ${monthLabel(s.month)} incentive statement`, "/operating-partner/statements"]);
    if (s.status === "approved") todo.push([`Send your invoice for ${monthLabel(s.month)}`, "/operating-partner/statements"]);
  }
  if (o.openEscalations) todo.push([`${o.openEscalations} issue${o.openEscalations > 1 ? "s" : ""} waiting for Medoro`, "/operating-partner/coaching"]);
  return (
    <Page title={`Welcome, ${me.repName}`} sub={`${me.orgName} · ${monthLabel(o.month)}. You manage the Medoro sales employees working from your premises; Medoro stays their employer.`}>
      <div className="grid grid-cols-4 gap-4 max-[1000px]:grid-cols-2 max-[520px]:grid-cols-1">
        <Stat label="Employees managed" value={String(o.headcount)} sub="Medoro approves any change" />
        <Stat label="In today" value={`${o.present} / ${o.headcount}`} sub={`${o.late} late · ${o.notIn} not in yet`} tone={o.notIn && o.headcount ? "warn" : "good"} />
        <Stat label="Team sales this month" value={money(o.salesPaise)} sub="before GST" />
        <Stat label="Target achieved" value={o.targetPaise ? `${ach}%` : "—"} sub={o.targetPaise ? `of ${money(o.targetPaise)}` : "No target set yet"} tone={ach >= 100 ? "good" : undefined} />
      </div>
      <div className="grid grid-cols-[1.2fr_1fr] gap-4 max-[1000px]:grid-cols-1">
        <Card title="Needs your attention">
          {todo.length ? <ul className="flex flex-col gap-2 list-none p-0 m-0">{todo.map(([t, href]) => <li key={t}><Link href={href} className="text-[#0B5E5B] font-semibold text-[14px] no-underline hover:underline">{t} →</Link></li>)}</ul> : <p className="text-[13.5px] text-[#64748B]">You’re all caught up.</p>}
        </Card>
        <Card title="Recent incentive statements">
          {o.statements.length ? <Table head={["Month", "Incentive", "Status"]}>{o.statements.map((s) => <tr key={s.id}><Td>{monthLabel(s.month)}</Td><Td right>{money(s.grossPaise)}</Td><Td><Pill tone={s.status === "paid" ? "good" : "info"}>{STATEMENT_STATUS[s.status]}</Pill></Td></tr>)}</Table> : <p className="text-[13.5px] text-[#64748B]">Medoro prepares the first statement within 7 working days after the month ends.</p>}
        </Card>
      </div>
      <Card title="Top performers this month">
        <Table head={["Employee", "Sales (ex GST)", "Target", "Achieved"]} empty={o.top.length ? undefined : "No employees assigned yet."}>
          {o.top.map((t) => <tr key={t.name}><Td bold>{t.name}</Td><Td right>{money(t.salesPaise)}</Td><Td right>{t.targetPaise ? money(t.targetPaise) : "—"}</Td><Td><Bar value={pct(t.salesPaise, t.targetPaise)} /></Td></tr>)}
        </Table>
      </Card>
    </Page>
  );
}
