"use client";
import { useActionState } from "react";
import { checkTestDocument } from "./review-action";

export function Review({ patientId, hospitalId, option }: {
  patientId: string; hospitalId: string; option: { id: string; proof: string; label: string; kind: "file" | "vaccine" };
}) {
  const [status, submit, busy] = useActionState(checkTestDocument, "");
  return <details className="rounded-xl border border-line bg-white p-4 print:hidden">
    <summary className="cursor-pointer font-medium">ABDM sandbox · {option.label}</summary>
    <form action={submit} className="mt-3 grid gap-3 text-sm">
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="hospitalId" value={hospitalId} />
      <input type="hidden" name="id" value={option.id} />
      <input type="hidden" name="kind" value={option.kind} />
      <input type="hidden" name="proof" value={option.proof} />
      {option.kind === "vaccine" ? <>
        <label>Verified lot number <input className="rounded border p-2" name="lot" maxLength={64} required /></label>
        <label>Administration time (India) <input className="rounded border p-2" type="datetime-local" name="time" required /></label>
      </> : <a className="underline" target="_blank" rel="noreferrer"
        href={`/api/hms/v1/patients/${patientId}/documents?docId=${option.id}`}>Review original test file</a>}
      <label><input type="checkbox" required name="confirmed" value="yes" /> I verified this synthetic patient and {option.kind === "vaccine" ?
        "confirmed the vaccination, date and lot against the administration record" : "checked the contents of this file"}.</label>
      <p>One local check only. This does not release the record or grant consent.</p>
      <button disabled={busy} className="w-fit rounded-lg border border-line px-4 py-2 font-medium">
        {busy ? "Checking…" : "Test encrypted preview"}</button>
      <p role="status">{busy ? "" : status}</p>
    </form>
  </details>;
}
