"use client";
import { useState } from "react";
import { opSubmitReport } from "../../actions";
import { Field, Msg, btnCls, inputCls, useAction } from "../../ui";

export function SubmitReport({ kind, period, submitted }: { kind: string; period: string; submitted: { at: string; remarks: string } | null }) {
  const a = useAction();
  const [remarks, setRemarks] = useState(submitted?.remarks ?? "");
  return (
    <div className="flex flex-col gap-3 max-w-[640px]">
      <Field label="Your remarks (challenges, support needed, training done)"><textarea className={inputCls} rows={3} maxLength={2000} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
      <div className="flex items-center gap-3 flex-wrap">
        <button className={btnCls} disabled={a.busy} onClick={() => a.run(() => opSubmitReport({ kind, period, remarks }))}>{submitted ? "Update submitted report" : "Submit to Medoro"}</button>
        {submitted && <span className="text-[12.5px] text-[#18794E]">Submitted {new Date(submitted.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>}
      </div>
      <Msg msg={a.msg} />
    </div>
  );
}
