import { requireOpPartner } from "@/oppartner/auth";
import { Card, Page, Table, Td, fmtDate } from "../../kit";

export const metadata = { title: "Agreement" };

export default async function Agreement() {
  const me = await requireOpPartner();
  const rows: [string, string][] = [
    ["Agreement reference", me.agreementRef || "—"], ["Effective", fmtDate(me.effectiveDate)], ["Valid until", fmtDate(me.endDate)], ["Termination notice", `${me.noticeDays} days`],
    ["Authorised representative", `${me.repName}${me.designation ? ", " + me.designation : ""}`], ["Monthly incentive", `${me.incentivePct}% of collected eligible net sales revenue (GST excluded)`],
    ["Recruitment, interviews, evaluation", "You recommend; Medoro gives final approval and issues appointment letters"], ["Salaries, designations, terms", "Medoro"],
    ["Computers, internet, workspace", "You, at your own cost"], ["Sales training and daily supervision", "You"], ["Product and technical training, CRM access", "Medoro"],
    ["Targets", "Set by Medoro each month (individual and team); you supervise and support"], ["Reporting", "Daily, weekly and monthly reports to Medoro"],
  ];
  return (
    <Page title="Your agreement" sub="A summary of the commercial terms recorded for your account (Annexure A). The signed agreement is the binding document.">
      <Card><Table head={["Particular", "Agreed arrangement"]}>{rows.map(([k, v]) => <tr key={k}><Td bold>{k}</Td><Td>{v}</Td></tr>)}</Table></Card>
      <Card title="What you must not do">
        <ul className="text-[13.5px] flex flex-col gap-1.5 pl-5 m-0">
          <li>Change Medoro’s pricing or subscription terms, or promise unauthorised discounts or commitments.</li>
          <li>Collect customer payments into any account other than Medoro’s.</li>
          <li>Use Medoro’s name or logo without authorisation, or divert leads to a competitor.</li>
          <li>Charge employees or candidates any infrastructure, placement or training fee.</li>
          <li>Share Medoro’s customer data, leads, CRM credentials or reports with anyone else. All of it remains Medoro’s property.</li>
        </ul>
      </Card>
    </Page>
  );
}
