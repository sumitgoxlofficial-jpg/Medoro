"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PasswordInput } from "@/components/ui/password-input";
import { opChangePasswordAction } from "../../actions";
import { Field, Msg, btnCls, inputCls, useAction } from "../../ui";

export function PasswordForm({ first }: { first: boolean }) {
  const a = useAction(), router = useRouter();
  const [cur, setCur] = useState(""), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [err, setErr] = useState("");
  return (
    <form className="flex flex-col gap-3 max-w-[420px]" onSubmit={(e) => {
      e.preventDefault(); setErr("");
      if (pw !== pw2) return setErr("The two passwords don’t match.");
      a.run(() => opChangePasswordAction(pw, cur), () => { setCur(""); setPw(""); setPw2(""); if (first) router.replace("/operating-partner"); });
    }}>
      {!first && <Field label="Current password"><PasswordInput className={inputCls} value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required /></Field>}
      <Field label="New password (12 or more characters)"><PasswordInput className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" minLength={12} required /></Field>
      <Field label="Repeat new password"><PasswordInput className={inputCls} value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" required /></Field>
      {err && <div role="alert" className="text-[13px] rounded-lg px-3 py-2 bg-[#FDECEA] text-[#C0362C]">{err}</div>}
      <div className="flex items-center gap-3 flex-wrap"><button className={btnCls} disabled={a.busy}>{first ? "Save and continue" : "Change password"}</button><Msg msg={a.msg} /></div>
    </form>
  );
}
