import { requireOpPartner } from "@/oppartner/auth";
import { statementsView } from "@/oppartner/service";
import { STATEMENT_STATUS, reviewBy } from "@/oppartner/calc";
import { Card, Page, Pill, Table, Td, fmtDate, money, monthLabel } from "../../kit";
import { StatementActions } from "./actions";

export const metadata = { title: "Incentive statements" };

export default async function Statements() {
  const me = await requireOpPartner();
  const rows = await statementsView(me);
  return (
    <Page title="Incentive statements" sub={`Your incentive is ${me.incentivePct}% of the collected eligible net sales revenue (before GST, after refunds, chargebacks and unpaid amounts) of all employees you manage. Medoro prepares the statement within 7 working days after month-end; you have 5 working days to raise a discrepancy; payment follows within 10 working days of verification and your invoice.`}>
      {rows.length === 0 && <Card><p className="text-[13.5px] text-[#64748B]">No statement has been issued yet.</p></Card>}
      {rows.map((s) => (
        <Card key={s.id}>
          <div className="flex items-center gap-3 flex-wrap mb-3">
            <h2 className="text-[16px] font-bold">{monthLabel(s.month)}</h2><Pill tone={s.status === "paid" ? "good" : s.status === "disputed" ? "bad" : s.status === "issued" ? "warn" : "info"}>{STATEMENT_STATUS[s.status]}</Pill>
            {s.status === "issued" && s.issuedAt && <span className="text-[12.5px] text-[#64748B]">Raise any discrepancy by {fmtDate(reviewBy(s.issuedAt.slice(0, 10)))}</span>}
          </div>
          <Table head={["Employee", "Target", "Collected (incl. GST)", "GST", "Sales (ex GST)", "Refunds & adjustments", "Eligible revenue"]}>
            {s.lines.map((l) => <tr key={l.staffId}><Td bold>{l.name}{l.note && <div className="text-[12px] font-normal text-[#64748B]">{l.note}</div>}</Td><Td right>{money(l.targetPaise)}</Td><Td right>{money(l.collectedPaise)}</Td><Td right>{money(l.gstPaise)}</Td><Td right>{money(l.salesPaise)}</Td><Td right>{l.refundPaise ? "− " + money(l.refundPaise) : "₹0"}</Td><Td right bold>{money(l.eligiblePaise)}</Td></tr>)}
          </Table>
          <div className="grid grid-cols-4 gap-3 mt-4 max-[800px]:grid-cols-2">
            {([["Eligible net sales revenue", money(s.eligiblePaise)], [`Incentive @ ${s.ratePct}%`, money(s.grossPaise)], [`TDS @ ${s.tdsPct}%`, "− " + money(s.tdsPaise)], ["Net amount payable", money(s.netPaise)]] as const).map(([k, v]) => <div key={k} className="bg-[#F8FAFC] rounded-[10px] px-4 py-3"><div className="text-[12px] text-[#64748B] font-semibold">{k}</div><div className="text-[18px] font-bold">{v}</div></div>)}
          </div>
          <p className="text-[12px] text-[#64748B] mt-2">TDS rate and GST on your invoice follow the law at the time of payment.</p>
          {s.disputeNote && <p className="text-[13px] mt-3 bg-[#FDECEA] text-[#C0362C] rounded-lg px-3 py-2"><b>Your discrepancy:</b> {s.disputeNote}</p>}
          {s.invoiceNo && <p className="text-[13px] mt-3">Invoice <b>{s.invoiceNo}</b> dated {fmtDate(s.invoiceDate)}{s.dueDate && <> · payment due by <b>{fmtDate(s.dueDate)}</b></>}{s.paidAt && <> · paid {fmtDate(s.paidAt)} (ref {s.paymentRef})</>}</p>}
          <StatementActions id={s.id} status={s.status} />
        </Card>
      ))}
    </Page>
  );
}
