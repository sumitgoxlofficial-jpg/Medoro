"use client";
import { useState } from "react";
import { opReviewStatement, opSubmitInvoice } from "../../actions";
import { Field, Msg, btnCls, ghostCls, inputCls, useAction } from "../../ui";

export function StatementActions({ id, status }: { id: string; status: string }) {
  const a = useAction();
  const [note, setNote] = useState(""), [dispute, setDispute] = useState(false);
  const [inv, setInv] = useState({ invoiceNo: "", invoiceDate: new Date().toISOString().slice(0, 10) });
  if (status === "issued") return (
    <div className="mt-4 flex flex-col gap-3 max-w-[560px]">
      {dispute && <Field label="What looks wrong?"><textarea className={inputCls} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. a conversion by Employee 1 on 12 Dec is missing" /></Field>}
      <div className="flex gap-3 flex-wrap items-center">
        {!dispute && <button className={btnCls} disabled={a.busy} onClick={() => a.run(() => opReviewStatement(id, true, ""))}>Accept statement</button>}
        {!dispute ? <button className={ghostCls} onClick={() => setDispute(true)}>Raise a discrepancy</button> : <><button className={btnCls} disabled={a.busy} onClick={() => a.run(() => opReviewStatement(id, false, note))}>Send discrepancy to Medoro</button><button className={ghostCls} onClick={() => setDispute(false)}>Cancel</button></>}
      </div>
      <Msg msg={a.msg} />
    </div>
  );
  if (status === "approved") return (
    <form className="mt-4 flex gap-3 items-end flex-wrap" onSubmit={(e) => { e.preventDefault(); a.run(() => opSubmitInvoice(id, inv)); }}>
      <Field label="Your invoice number"><input className={inputCls} value={inv.invoiceNo} onChange={(e) => setInv({ ...inv, invoiceNo: e.target.value })} required /></Field>
      <Field label="Invoice date"><input className={inputCls} type="date" value={inv.invoiceDate} onChange={(e) => setInv({ ...inv, invoiceDate: e.target.value })} required /></Field>
      <button className={btnCls} disabled={a.busy}>Record invoice</button><Msg msg={a.msg} />
      <p className="basis-full text-[12px] text-[#64748B]">Email the invoice itself to Medoro; recording it here starts the 10-working-day payment clock.</p>
    </form>
  );
  return null;
}
