import Link from "next/link";
import { requireOpPartner } from "@/oppartner/auth";
import { REPORT_KINDS, reportHistory, reportView } from "@/oppartner/service";
import { Card, Page, Table, Td, fmtDate, money, monthLabel } from "../../kit";
import { SubmitReport } from "./submit";

export const metadata = { title: "Reports" };
const LABEL = { daily: "Daily", weekly: "Weekly", monthly: "Monthly" } as const;

export default async function Reports({ searchParams }: { searchParams: Promise<{ kind?: string; period?: string }> }) {
  const me = await requireOpPartner();
  const q = await searchParams;
  const kind = (REPORT_KINDS as readonly string[]).includes(q.kind ?? "") ? (q.kind as (typeof REPORT_KINDS)[number]) : "daily";
  const [v, hist] = await Promise.all([reportView(me, kind, q.period), reportHistory(me)]);
  const label = kind === "monthly" ? monthLabel(v.period) : kind === "weekly" ? `Week of ${fmtDate(v.from)}` : fmtDate(v.period);
  const t = v.rows.reduce((a, r) => ({ calls: a.calls + r.calls, demos: a.demos + r.demos, fu: a.fu + r.followUpsDone, leads: a.leads + r.leadsAssigned, conv: a.conv + r.conversions, paise: a.paise + r.collectedPaise }), { calls: 0, demos: 0, fu: 0, leads: 0, conv: 0, paise: 0 });
  return (
    <Page title="Reports to Medoro" sub="The figures come straight from Medoro’s HRMS and CRM, so nothing is typed twice. Add your remarks and submit; Medoro sees the figures as they were when you submitted.">
      <div className="flex gap-2 flex-wrap">{REPORT_KINDS.map((k) => <Link key={k} href={`?kind=${k}`} className={`rounded-full px-4 py-1.5 text-[13.5px] font-semibold no-underline border ${k === kind ? "bg-[#0B5E5B] text-white border-[#0B5E5B]" : "bg-white text-[#0B5E5B] border-[#0B5E5B]/30"}`}>{LABEL[k]}</Link>)}</div>
      <Card title={`${LABEL[kind]} report · ${label}`}>
        <Table head={["Employee", "Days in", "Late", "Absent", "Calls", "Demos", "Follow-ups done", "New leads", "Conversions", "Collected"]} empty={v.rows.length ? undefined : "No employees are assigned to you yet."}>
          {v.rows.map((r) => <tr key={r.id}><Td bold>{r.name}</Td><Td right>{r.present}</Td><Td right>{r.late}</Td><Td right>{r.absent}</Td><Td right>{r.calls}</Td><Td right>{r.demos}</Td><Td right>{r.followUpsDone}</Td><Td right>{r.leadsAssigned}</Td><Td right>{r.conversions}</Td><Td right>{money(r.collectedPaise)}</Td></tr>)}
          {v.rows.length > 0 && <tr className="bg-[#F8FAFC] font-semibold"><Td>Team</Td><Td right>{v.rows.reduce((a, r) => a + r.present, 0)}</Td><Td right>{v.rows.reduce((a, r) => a + r.late, 0)}</Td><Td right>{v.rows.reduce((a, r) => a + r.absent, 0)}</Td><Td right>{t.calls}</Td><Td right>{t.demos}</Td><Td right>{t.fu}</Td><Td right>{t.leads}</Td><Td right>{t.conv}</Td><Td right>{money(t.paise)}</Td></tr>}
        </Table>
        {v.targetPaise > 0 && <p className="text-[13px] text-[#64748B] mt-2">Team monthly target: {money(v.targetPaise)} (before GST). “Collected” includes GST.</p>}
        <div className="mt-4"><SubmitReport kind={kind} period={v.period} submitted={v.submitted} /></div>
      </Card>
      <Card title="Submitted reports">
        <Table head={["Type", "Period", "Submitted"]} empty={hist.length ? undefined : "Nothing submitted yet."}>
          {hist.map((h) => <tr key={h.kind + h.period}><Td>{LABEL[h.kind as keyof typeof LABEL]}</Td><Td><Link href={`?kind=${h.kind}&period=${h.period}`} className="text-[#0B5E5B] no-underline font-semibold">{h.period}</Link></Td><Td>{fmtDate(h.at)}</Td></tr>)}
        </Table>
      </Card>
    </Page>
  );
}
