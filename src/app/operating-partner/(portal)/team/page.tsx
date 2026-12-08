import { requireOpPartner } from "@/oppartner/auth";
import { team } from "@/oppartner/service";
import { Card, Page, Pill, Table, Td, fmtDate, fmtTime, money, pct, Bar } from "../../kit";

export const metadata = { title: "My team" };

const TODAY: Record<string, [string, "good" | "warn" | "bad"]> = { present: ["Present", "good"], late: ["Late", "warn"], wfh: ["Working from home", "good"], absent: ["Absent", "bad"] };

export default async function Team() {
  const me = await requireOpPartner();
  const rows = await team(me);
  return (
    <Page title="My team" sub="The Medoro employees you supervise. Pay, bank and KYC details stay with Medoro; hiring, salary changes and termination are Medoro’s decision. To add or release an employee, write to your Medoro partnership manager.">
      <Card>
        <Table head={["Employee", "Designation", "Joined", "Today", "Sales this month (ex GST)", "vs target"]} empty={rows.length ? undefined : "No employees are assigned to you yet."}>
          {rows.map((r) => {
            const [label, tone] = r.today ? TODAY[r.today.status] ?? [r.today.status, "good" as const] : ["Not in yet", "warn" as const];
            return (
              <tr key={r.id}>
                <Td><div className="font-semibold">{r.name}</div><div className="text-[12px] text-[#64748B]">{r.empNo} · {r.phone}</div></Td>
                <Td>{r.designation || "—"}</Td><Td>{fmtDate(r.joined)}</Td>
                <Td><Pill tone={tone}>{label}</Pill>{r.today?.inAt && <div className="text-[12px] text-[#64748B] mt-0.5">in {fmtTime(r.today.inAt)}{r.today.outAt ? ` · out ${fmtTime(r.today.outAt)}` : ""}</div>}</Td>
                <Td right>{money(r.salesPaise)}</Td>
                <Td>{r.targetPaise ? <div className="flex items-center gap-2"><Bar value={pct(r.salesPaise, r.targetPaise)} /><span className="text-[12px] tabular-nums">{pct(r.salesPaise, r.targetPaise)}%</span></div> : <span className="text-[#64748B]">No target</span>}</Td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </Page>
  );
}
