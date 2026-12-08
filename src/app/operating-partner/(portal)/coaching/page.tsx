import { requireOpPartner } from "@/oppartner/auth";
import { NOTE_KINDS, notesView } from "@/oppartner/service";
import { Card, Page, Pill, fmtDate } from "../../kit";
import { NoteForm } from "./form";

export const metadata = { title: "Coaching & issues" };

export default async function Coaching() {
  const me = await requireOpPartner();
  const v = await notesView(me);
  return (
    <Page title="Coaching, training & issues" sub="Keep a record of training sessions, coaching and improvement plans. Serious attendance, misconduct or performance problems go to Medoro as an escalation; Medoro alone decides on termination, salary or disciplinary action.">
      <Card title="Add a record"><NoteForm team={v.team} /></Card>
      <Card title="History">
        {v.notes.length === 0 && <p className="text-[13.5px] text-[#64748B]">Nothing recorded yet.</p>}
        <ul className="list-none p-0 m-0 flex flex-col gap-3">
          {v.notes.map((n) => (
            <li key={n.id} className="border border-[#E2E8F0] rounded-[12px] p-4">
              <div className="flex items-center gap-2 flex-wrap"><Pill tone={n.kind === "escalation" ? "bad" : "info"}>{NOTE_KINDS[n.kind as keyof typeof NOTE_KINDS] ?? n.kind}</Pill><b className="text-[14px]">{n.title}</b>{n.who && <span className="text-[12.5px] text-[#64748B]">· {n.who}</span>}<span className="ml-auto text-[12px] text-[#64748B]">{fmtDate(n.at)}</span></div>
              {n.body && <p className="text-[13.5px] mt-2 whitespace-pre-wrap">{n.body}</p>}
              {n.kind === "escalation" && <div className="mt-2 text-[13px]">{n.reply ? <div className="bg-[#F0F9F8] rounded-lg p-3"><b>Medoro replied:</b> {n.reply}</div> : <span className="text-[#94570A]">Waiting for Medoro.</span>}</div>}
            </li>
          ))}
        </ul>
      </Card>
    </Page>
  );
}
