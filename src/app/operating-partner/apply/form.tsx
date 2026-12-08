"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { opApplyAction } from "../actions";
import { APPLICANT_TYPES, TEAM_SIZES } from "@/oppartner/options";
import { Field, inputCls, btnCls } from "../ui";

const blank = { orgName: "", repName: "", designation: "", email: "", phone: "", city: "", state: "", orgType: "", teamSize: "", experience: "", message: "", website: "" };

export function ApplyForm() {
  const [f, setF] = useState(blank), [err, setErr] = useState(""), [sent, setSent] = useState(false);
  const [busy, start] = useTransition();
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    start(async () => {
      const r = await opApplyAction(f as Parameters<typeof opApplyAction>[0]);
      if (!r.ok) return setErr(r.error);
      setSent(true);
    });
  };
  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-10 flex justify-center" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="w-full max-w-[640px]">
        <Link href="/" className="flex items-center gap-3 mb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/medoro-mark.png" alt="" className="size-11 rounded-[10px] bg-white p-[3px] border border-[#E2E8F0]" />
          <div><div className="text-[24px] font-bold tracking-tight leading-none text-[#0B5E5B]">Medoro</div><div className="text-[10.5px] tracking-[.1em] uppercase text-[#64748B] mt-1.5">Operating partner application</div></div>
        </Link>
        {sent ? (
          <div className="bg-white border border-[#E2E8F0] rounded-[16px] p-8 flex flex-col gap-3 items-start shadow-[0_12px_30px_-18px_rgba(15,23,42,.25)]" role="status">
            <CheckCircle2 size={36} className="text-[#18794E]" aria-hidden />
            <h1 className="text-[22px] font-bold text-[#0f172a] m-0">Application received</h1>
            <p className="text-[14.5px] text-[#3D454D] m-0">Thank you. Medoro will review your application and contact you on the phone number or email you gave. If we go ahead, we will agree a services agreement and then create your partner login.</p>
            <Link href="/" className={btnCls}>Back to the Medoro website</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="bg-white border border-[#E2E8F0] rounded-[16px] p-6 flex flex-col gap-4 shadow-[0_12px_30px_-18px_rgba(15,23,42,.25)]">
            <div>
              <h1 className="text-[22px] font-bold text-[#0f172a] m-0">Apply to become an operating partner</h1>
              <p className="text-[13.5px] text-[#64748B] mt-1.5 mb-0">For organisations that can recruit, train and manage a sales team for Medoro under a services agreement. Medoro stays the employer. Applying is free and nothing is agreed until we both sign.</p>
            </div>
            <div className="grid grid-cols-2 gap-3 max-[560px]:grid-cols-1">
              <Field label="Organisation name *"><input className={inputCls} value={f.orgName} onChange={set("orgName")} required maxLength={120} autoComplete="organization" /></Field>
              <Field label="Kind of organisation *">
                <select className={inputCls} value={f.orgType} onChange={set("orgType")} required><option value="">Choose…</option>{APPLICANT_TYPES.map((x) => <option key={x}>{x}</option>)}</select>
              </Field>
              <Field label="Your name *"><input className={inputCls} value={f.repName} onChange={set("repName")} required maxLength={80} autoComplete="name" /></Field>
              <Field label="Your designation"><input className={inputCls} value={f.designation} onChange={set("designation")} maxLength={60} placeholder="Director, Partner…" /></Field>
              <Field label="Email *"><input type="email" className={inputCls} value={f.email} onChange={set("email")} required maxLength={120} autoComplete="email" /></Field>
              <Field label="Mobile number *"><input type="tel" inputMode="tel" className={inputCls} value={f.phone} onChange={set("phone")} required maxLength={20} autoComplete="tel" placeholder="10-digit number" /></Field>
              <Field label="City"><input className={inputCls} value={f.city} onChange={set("city")} maxLength={60} autoComplete="address-level2" /></Field>
              <Field label="State"><input className={inputCls} value={f.state} onChange={set("state")} maxLength={60} autoComplete="address-level1" /></Field>
              <Field label="Team size you can run *">
                <select className={inputCls} value={f.teamSize} onChange={set("teamSize")} required><option value="">Choose…</option>{TEAM_SIZES.map((x) => <option key={x}>{x}</option>)}</select>
              </Field>
            </div>
            <Field label="Experience managing sales or field teams"><textarea className={inputCls} rows={3} value={f.experience} onChange={set("experience")} maxLength={800} placeholder="Teams you have run, industries, years…" /></Field>
            <Field label="Anything else you would like us to know"><textarea className={inputCls} rows={3} value={f.message} onChange={set("message")} maxLength={1000} /></Field>
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label></div>
            {err && <div role="alert" className="text-[13px] rounded-lg px-3 py-2 bg-[#FDECEA] text-[#C0362C]">{err}</div>}
            <button className={btnCls} disabled={busy}>{busy ? "Sending…" : "Submit application"}</button>
            <p className="text-[12px] text-[#64748B] m-0">Already a partner? <Link href="/operating-partner/login" className="text-[#0B5E5B] font-semibold">Sign in</Link></p>
          </form>
        )}
      </div>
    </div>
  );
}
