import Link from "next/link";
import { requireOpPartner } from "@/oppartner/auth";
import { attendanceMonth } from "@/oppartner/service";
import { addDays } from "@/lib/dates";
import { monthEnd, nextMonth } from "@/oppartner/calc";
import { Card, Page, monthLabel } from "../../kit";

export const metadata = { title: "Attendance" };
const MARK: Record<string, [string, string]> = { present: ["P", "bg-[#E8F6EF] text-[#18794E]"], late: ["L", "bg-[#FEF3DC] text-[#94570A]"], wfh: ["H", "bg-[#E8F0FD] text-[#2459C9]"], absent: ["A", "bg-[#FDECEA] text-[#C0362C]"] };

export default async function Attendance({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireOpPartner();
  const v = await attendanceMonth(me, (await searchParams).month);
  const last = Number(monthEnd(v.month).slice(8));
  const prev = addDays(v.month + "-01", -1).slice(0, 7), next = nextMonth(v.month);
  return (
    <Page title="Attendance" sub="Daily attendance of your team, recorded by Medoro’s HRMS. P present · L late · H working from home · A absent · blank: no record (day off or not in)."
      right={<div className="flex items-center gap-3 text-[14px]"><Link href={`?month=${prev}`} className="text-[#0B5E5B] font-semibold no-underline">← Prev</Link><b>{monthLabel(v.month)}</b><Link href={`?month=${next}`} className="text-[#0B5E5B] font-semibold no-underline">Next →</Link></div>}>
      <Card>
        <div className="overflow-x-auto">
          <table className="text-[12px] border-collapse">
            <thead><tr><th className="text-left py-2 pr-3 sticky left-0 bg-white">Employee</th>{Array.from({ length: last }, (_, i) => <th key={i} className="px-1 font-semibold text-[#64748B] w-7">{i + 1}</th>)}</tr></thead>
            <tbody>
              {v.people.map((p) => (
                <tr key={p.id}>
                  <td className="py-1.5 pr-3 whitespace-nowrap sticky left-0 bg-white font-semibold text-[13px]">{p.name}<div className="text-[11px] font-normal text-[#64748B]">{p.empNo}</div></td>
                  {Array.from({ length: last }, (_, i) => { const d = p.days[String(i + 1).padStart(2, "0")]; const m = d && MARK[d.s]; return <td key={i} className="px-0.5 py-1 text-center">{m ? <span title={d.s} className={`inline-block w-6 rounded text-[11px] font-bold py-0.5 ${m[1]}`}>{m[0]}</span> : ""}</td>; })}
                </tr>
              ))}
            </tbody>
          </table>
          {!v.people.length && <p className="text-[13.5px] text-[#64748B] py-6 text-center">No employees are assigned to you yet.</p>}
        </div>
      </Card>
    </Page>
  );
}
