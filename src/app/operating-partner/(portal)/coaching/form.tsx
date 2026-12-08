"use client";
import { useState } from "react";
import { opAddNote } from "../../actions";
import { Field, Msg, btnCls, inputCls, useAction } from "../../ui";

type Kind = "training" | "coaching" | "improvement_plan" | "escalation";
export function NoteForm({ team }: { team: { id: string; name: string }[] }) {
  const a = useAction();
  const blank = { kind: "coaching" as Kind, staffId: "", title: "", body: "" };
  const [f, setF] = useState(blank);
  return (
    <form className="flex flex-col gap-3 max-w-[720px]" onSubmit={(e) => { e.preventDefault(); a.run(() => opAddNote(f), () => setF(blank)); }}>
      <div className="grid grid-cols-2 gap-3 max-[600px]:grid-cols-1">
        <Field label="Type"><select className={inputCls} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Kind })}>
          <option value="training">Training session</option><option value="coaching">Coaching</option><option value="improvement_plan">Performance improvement plan</option><option value="escalation">Escalate to Medoro</option></select></Field>
        <Field label="About (optional)"><select className={inputCls} value={f.staffId} onChange={(e) => setF({ ...f, staffId: e.target.value })}><option value="">Whole team</option>{team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
      </div>
      <Field label="Title"><input className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} required /></Field>
      <Field label="Details"><textarea className={inputCls} rows={3} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} maxLength={3000} /></Field>
      <div className="flex items-center gap-3 flex-wrap"><button className={btnCls} disabled={a.busy}>{f.kind === "escalation" ? "Send to Medoro" : "Save"}</button><Msg msg={a.msg} /></div>
    </form>
  );
}
