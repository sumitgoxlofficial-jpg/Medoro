"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead, Empty } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useActionToast } from "@/components/ui/toast";
import { StatusBadge, label } from "@/components/pharmaflow/pf-ui";
import { manualPrescriptionAction, staffBookAction, walkInAction } from "../../actions";

type Slot = { id: string; date: string; startTime: string; endTime: string; remaining: number; open: boolean };
type Data = {
  pharmacy: { id: string; name: string };
  categories: { id: string; name: string; isDefault: boolean }[];
  options: { now: { open: boolean; reason: string | null }; days: { date: string; label: string; slots: Slot[] }[] };
  patients: { id: string; uhid: string; fullName: string; phone: string | null; gender: string; ageYears: number | null; prescriptions: { id: string; rxNo: string; status: string; version: number; signedAt: string | null; doctor: { fullName: string }; lines: { medicineName: string; quantity: number; dispensedQty: number }[]; pfOrders: { id: string; orderNo: string; status: string; trackingToken: string; bookingType: string | null; tokens: { tokenNo: string }[] }[] }[] }[];
};

export function KioskView({ data, q, canManual }: { data: Data; q: string; canManual: boolean }) {
  const router = useRouter();
  const toast = useActionToast();
  const [pending, start] = useTransition();
  const [term, setTerm] = useState(q);
  const [issued, setIssued] = useState<{ tokenNo: string; link: string; orderNo: string } | null>(null);
  const [slotPick, setSlotPick] = useState<{ orderId: string } | null>(null);
  const [slotId, setSlotId] = useState("");
  const [cat, setCat] = useState(data.categories.find((c) => c.isDefault)?.id ?? "");
  const [manual, setManual] = useState<null | { patientId: string }>(null);
  const [mLines, setMLines] = useState([{ medicineName: "", dosage: "1 tab", frequency: "1-0-1", durationDays: 5, quantity: 10 }]);
  const [mDoc, setMDoc] = useState(""); const [mReg, setMReg] = useState(""); const [mVerify, setMVerify] = useState("");
  const link = (t: string) => `${typeof window !== "undefined" ? window.location.origin : ""}/pharmacy/track/${t}`;
  const issue = (prescriptionId: string) => start(async () => { const r = await walkInAction({ pharmacyId: data.pharmacy.id, prescriptionId, categoryId: cat || undefined }); if (toast(r) && r.ok) { const d = r.data as { token: { tokenNo: string } | null }; setIssued({ tokenNo: d.token?.tokenNo ?? "—", link: "", orderNo: "" }); router.refresh(); } });
  const bookSlot = () => start(async () => { if (!slotPick) return; const r = await staffBookAction({ orderId: slotPick.orderId, bookingType: "scheduled", slotId, categoryId: cat || undefined, source: "kiosk" }); if (toast(r)) { setSlotPick(null); router.refresh(); } });
  return (
    <div className="flex flex-col gap-5">
      <Card className="p-3">
        <form className="flex gap-2 flex-wrap items-center" onSubmit={(e) => { e.preventDefault(); router.push(`/pharmacy/kiosk/${data.pharmacy.id}?q=${encodeURIComponent(term)}`); }}>
          <Input autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="UHID, mobile number or patient name" className="flex-1 min-w-[240px] h-11 text-[16px]" />
          <Select value={cat} onChange={(e) => setCat(e.target.value)} className="h-11 w-[180px]">{data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Button type="submit" variant="primary" size="lg"><Search size={16} /> Find patient</Button>
        </form>
        <div className="text-[12.5px] text-faint mt-2">Collect now: {data.options.now.open ? <Badge tone="green">open</Badge> : <Badge tone="amber">{data.options.now.reason ?? "closed"}</Badge>}</div>
      </Card>
      {q.length >= 3 && data.patients.length === 0 ? <Card><Empty title="No patient found" body="Check the UHID or mobile number. New patients are registered at the hospital reception (Patients & EHR)." /></Card> : null}
      {data.patients.map((p) => (
        <Card key={p.id}>
          <CardHead title={`${p.fullName} · ${p.uhid}`} sub={`${p.gender}${p.ageYears ? ` · ${p.ageYears} y` : ""}${p.phone ? ` · ${p.phone}` : ""}`} right={canManual ? <Button size="sm" onClick={() => setManual({ patientId: p.id })}>Enter paper prescription</Button> : null} />
          <div className="px-4 pb-4 flex flex-col gap-2">
            {p.prescriptions.length === 0 ? <div className="text-[13px] text-faint">No open finalised prescription. Ask the doctor to sign the prescription on Doctor Desk{canManual ? ", or enter a verified paper prescription" : ""}.</div> : null}
            {p.prescriptions.map((rx) => { const open = rx.pfOrders[0]; return (
              <div key={rx.id} className="border border-line rounded-lg px-3 py-2.5 flex items-start gap-3 flex-wrap">
                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 flex-wrap"><span className="font-semibold">{rx.rxNo} v{rx.version}</span><Badge tone="gray">{label(rx.status)}</Badge><span className="text-[12.5px] text-muted">Dr {rx.doctor.fullName}</span>{open ? <StatusBadge status={open.status} /> : null}{open?.tokens[0] ? <span className="font-mono font-bold text-teal">{open.tokens[0].tokenNo}</span> : null}</div>
                  <div className="text-[12.5px] text-faint">{rx.lines.map((l) => `${l.medicineName} ×${l.quantity - l.dispensedQty}`).join(", ")}</div>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {!open || ["received", "no_show", "expired"].includes(open.status) ? <>
                    <Button variant="primary" disabled={pending || !data.options.now.open} onClick={() => issue(rx.id)}>Issue token now</Button>
                    {open ? <Button disabled={pending} onClick={() => { setSlotPick({ orderId: open.id }); setSlotId(""); }}>Book a slot</Button> : null}
                  </> : <Link href={`/pharmacy/orders/${open.id}`}><Button>Open order</Button></Link>}
                  {open ? <Button variant="ghost" onClick={() => { void navigator.clipboard?.writeText(link(open.trackingToken)); toast({ ok: true, message: "Tracking link copied." }); }}>Copy tracking link</Button> : null}
                  {open ? <Link href={`/pharmacy/print/${open.id}`} target="_blank"><Button variant="ghost">Print slip</Button></Link> : null}
                </div>
              </div>
            ); })}
          </div>
        </Card>
      ))}

      <Modal open={!!issued} onClose={() => setIssued(null)} title="Token issued" sub="Hand the patient the token number; the tracking link was sent to their phone where configured.">
        <div className="px-6 pb-6 flex flex-col items-center gap-2"><div className="font-mono font-bold text-[56px] text-teal">{issued?.tokenNo}</div><Button variant="primary" onClick={() => setIssued(null)}>Done</Button></div>
      </Modal>
      <Modal open={!!slotPick} onClose={() => setSlotPick(null)} title="Book a collection slot" sub="Capacity is enforced per slot; the last seat can never be sold twice.">
        <div className="px-6 pb-5 flex flex-col gap-3">
          {data.options.days.map((d) => <div key={d.date}><div className="text-[12px] uppercase text-faint font-medium mb-1">{d.label} · {d.date}</div><div className="flex flex-wrap gap-1.5">{d.slots.length === 0 ? <span className="text-[12.5px] text-faint">Closed</span> : d.slots.map((s) => <button key={s.id} type="button" disabled={!s.open} onClick={() => setSlotId(s.id)} className={`px-2.5 h-8 rounded-md border text-[12.5px] ${slotId === s.id ? "bg-teal text-white border-teal" : s.open ? "border-line hover:border-teal" : "border-line opacity-40"}`}>{s.startTime} <span className="text-[11px]">({s.remaining})</span></button>)}</div></div>)}
          <div className="flex justify-end gap-2"><Button onClick={() => setSlotPick(null)}>Back</Button><Button variant="primary" disabled={pending || !slotId} onClick={bookSlot}>Confirm booking</Button></div>
        </div>
      </Modal>
      <Modal open={!!manual} onClose={() => setManual(null)} width={680} title="Enter a paper prescription" sub="Authorised pharmacist entry. The original must be checked and the verification note is kept in the audit trail.">
        <div className="px-6 pb-5 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2"><Field label="Prescriber name"><Input value={mDoc} onChange={(e) => setMDoc(e.target.value)} /></Field><Field label="Prescriber registration no."><Input value={mReg} onChange={(e) => setMReg(e.target.value)} /></Field></div>
          {mLines.map((l, i) => <div key={i} className="grid grid-cols-[2fr_1fr_1fr_70px_70px] gap-1.5"><Input placeholder="Medicine" value={l.medicineName} onChange={(e) => setMLines(mLines.map((x, j) => j === i ? { ...x, medicineName: e.target.value } : x))} /><Input placeholder="Dose" value={l.dosage} onChange={(e) => setMLines(mLines.map((x, j) => j === i ? { ...x, dosage: e.target.value } : x))} /><Input placeholder="Frequency" value={l.frequency} onChange={(e) => setMLines(mLines.map((x, j) => j === i ? { ...x, frequency: e.target.value } : x))} /><Input type="number" min={1} value={l.durationDays} onChange={(e) => setMLines(mLines.map((x, j) => j === i ? { ...x, durationDays: Number(e.target.value) } : x))} /><Input type="number" min={1} value={l.quantity} onChange={(e) => setMLines(mLines.map((x, j) => j === i ? { ...x, quantity: Number(e.target.value) } : x))} /></div>)}
          <Button size="sm" onClick={() => setMLines([...mLines, { medicineName: "", dosage: "1 tab", frequency: "1-0-1", durationDays: 5, quantity: 10 }])}>+ Add line</Button>
          <Field label="Verification note (how the original was checked)"><Textarea rows={2} value={mVerify} onChange={(e) => setMVerify(e.target.value)} /></Field>
          <div className="flex justify-end gap-2"><Button onClick={() => setManual(null)}>Back</Button><Button variant="primary" disabled={pending} onClick={() => start(async () => { if (!manual) return; const r = await manualPrescriptionAction({ pharmacyId: data.pharmacy.id, patientId: manual.patientId, externalDoctorName: mDoc || undefined, externalDoctorReg: mReg || undefined, verificationNote: mVerify, lines: mLines.filter((l) => l.medicineName.trim()) }); if (toast(r)) { setManual(null); router.refresh(); } })}>Record & queue</Button></div>
        </div>
      </Modal>
    </div>
  );
}
