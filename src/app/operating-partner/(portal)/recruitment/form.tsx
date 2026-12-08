"use client";
import { useState } from "react";
import { opRecommend } from "../../actions";
import { Field, Msg, btnCls, inputCls, useAction } from "../../ui";

const blank = { name: "", phone: "", email: "", role: "Sales executive", communication: "3", salesSkill: "3", customerSkill: "3", mockCall: "", evaluation: "" };
export function RecommendForm() {
  const a = useAction();
  const [f, setF] = useState(blank);
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const score = (k: "communication" | "salesSkill" | "customerSkill", label: string) => (
    <Field label={label}><select className={inputCls} value={f[k]} onChange={set(k)}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}</select></Field>
  );
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); a.run(() => opRecommend(f), () => setF(blank)); }}>
      <div className="grid grid-cols-4 gap-3 max-[900px]:grid-cols-2 max-[520px]:grid-cols-1">
        <Field label="Full name"><input className={inputCls} value={f.name} onChange={set("name")} required /></Field>
        <Field label="Mobile"><input className={inputCls} value={f.phone} onChange={set("phone")} inputMode="tel" /></Field>
        <Field label="Email"><input className={inputCls} type="email" value={f.email} onChange={set("email")} /></Field>
        <Field label="Role"><input className={inputCls} value={f.role} onChange={set("role")} /></Field>
        {score("communication", "Communication")}{score("salesSkill", "Sales capability")}{score("customerSkill", "Customer handling")}
        <Field label="Mock sales call result"><input className={inputCls} value={f.mockCall} onChange={set("mockCall")} placeholder="e.g. Handled price objection well" /></Field>
      </div>
      <Field label="Your evaluation and why you recommend them"><textarea className={inputCls} rows={3} value={f.evaluation} onChange={set("evaluation")} /></Field>
      <div className="flex items-center gap-3 flex-wrap"><button className={btnCls} disabled={a.busy}>Recommend to Medoro</button><Msg msg={a.msg} /></div>
    </form>
  );
}
