import { requireOpPartner } from "@/oppartner/auth";
import { candidatesView } from "@/oppartner/service";
import { Card, Page, Pill, Table, Td, fmtDate } from "../../kit";
import { RecommendForm } from "./form";

export const metadata = { title: "Recruitment" };
const TONE = { recommended: ["info", "Sent to Medoro"], approved: ["good", "Approved: Medoro HR will contact"], rejected: ["bad", "Not selected"], hired: ["good", "Appointed"] } as const;

export default async function Recruitment() {
  const me = await requireOpPartner();
  const rows = await candidatesView(me);
  return (
    <Page title="Recruitment" sub="Find, screen and interview candidates against Medoro’s job descriptions, then recommend them here. Medoro gives the final approval and issues the appointment letter: nobody becomes a Medoro employee before that, and no fee may be taken from a candidate.">
      <Card title="Recommend a candidate"><RecommendForm /></Card>
      <Card title="Your recommendations">
        <Table head={["Candidate", "Role", "Scores (comm · sales · customer)", "Status", "Sent"]} empty={rows.length ? undefined : "No recommendations yet."}>
          {rows.map((c) => { const [tone, label] = TONE[c.status as keyof typeof TONE] ?? ["mute", c.status]; return (
            <tr key={c.id}><Td><b>{c.name}</b><div className="text-[12px] text-[#64748B]">{c.phone}</div></Td><Td>{c.role}</Td><Td>{c.scores.join(" · ")} <span className="text-[#64748B] text-[12px]">/ 5</span></Td>
              <Td><Pill tone={tone}>{label}</Pill>{c.decisionNote && <div className="text-[12px] text-[#64748B] mt-1">{c.decisionNote}</div>}</Td><Td>{fmtDate(c.at)}</Td></tr>
          ); })}
        </Table>
      </Card>
    </Page>
  );
}
