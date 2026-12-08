"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PasswordInput } from "@/components/ui/password-input";
import { opSignInAction } from "../actions";
import { inputCls, btnCls } from "../ui";

export function OpLogin() {
  const router = useRouter();
  const [id, setId] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState("");
  const [busy, start] = useTransition();
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    start(async () => {
      const r = await opSignInAction(id, pw);
      if (!r.ok) return setErr(r.error);
      router.replace(r.data.mustChange ? "/operating-partner/account" : "/operating-partner");
      router.refresh();
    });
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4 py-10" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="w-full max-w-[420px]">
        <div className="flex items-center gap-3 mb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/medoro-mark.png" alt="" className="size-11 rounded-[10px] bg-white p-[3px] border border-[#E2E8F0]" />
          <div><div className="text-[24px] font-bold tracking-tight leading-none text-[#0B5E5B]">Medoro</div><div className="text-[10.5px] tracking-[.1em] uppercase text-[#64748B] mt-1.5">Operating partner portal</div></div>
        </div>
        <form onSubmit={submit} className="bg-white border border-[#E2E8F0] rounded-[16px] p-6 flex flex-col gap-4 shadow-[0_12px_30px_-18px_rgba(15,23,42,.25)]">
          <div><h1 className="text-[20px] font-bold text-[#0f172a]">Sign in</h1><p className="text-[13px] text-[#64748B] mt-1">For organisations that recruit, train and supervise Medoro sales employees. Medoro sent you the partner ID and a temporary password.</p></div>
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-[#3D454D]">Partner ID or email
            <input className={inputCls} value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" placeholder="OP-001" autoFocus required />
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-[#3D454D]">Password
            <PasswordInput className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
          </label>
          {err && <div role="alert" className="text-[13px] rounded-lg px-3 py-2 bg-[#FDECEA] text-[#C0362C]">{err}</div>}
          <button className={btnCls} disabled={busy || !id || !pw}>{busy ? "Signing in…" : "Sign in"}</button>
          <p className="text-[12px] text-[#64748B]">Forgot your password? Ask your Medoro partnership manager to reset it.</p>
        </form>
        <p className="text-[12px] text-[#64748B] mt-4 text-center">Medoro employees sign in to the HRMS instead.</p>
      </div>
    </div>
  );
}
