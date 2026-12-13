"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, Lock, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useActionToast } from "@/components/ui/toast";
import { AvailBadge, PayBadge, StatusBadge, ago, hhmm, inr, label, newKey } from "@/components/pharmaflow/pf-ui";
import { approveCreditAction, completePreparationAction, createInvoiceAction, dispenseAction, queueActionAction, recordPaymentAction, refundAction, reopenPreparationAction, staffBookAction, staffCancelOrderAction, startPreparationAction, verifyOrderAction } from "../../actions";

type Item = { id: string; medicineId: string | null; medicineName: string; genericName: string | null; strength: string | null; dosage: string | null; frequency: string | null; durationDays: number | null; instructions: string | null; requestedQty: number; unit: string; verifiedQty: number | null; preparedQty: number; dispensedQty: number; availability: string; status: string; substituteMedicineId: string | null; substitutionNote: string | null; shortageNote: string | null; unitPricePaise: string | number | null; gstRate: number | null; medicine: { id: string; name: string; generic: string; strength: string; schedule: string | null; packSize: number; packUnit: string; looseUnit: string; allowLoose: boolean; mrpPaise: string | number; gstRate: number } | null; stock: { free: number; physical: number; reserved: number } | null; liveAvailability: string; substitutes: { id: string; name: string; strength: string }[] };
type Alert = { kind: string; severity: string; text: string; source: string };
type D = {
  order: { id: string; orderNo: string; status: string; paymentStatus: string; fulfilment: string; bookingType: string | null; collectionDate: string | null; collectionStart: string | null; version: number; promisedAt: string | null; readyAt: string | null; createdAt: string; clarificationNote: string | null; counterId: string | null; prescriptionVersion: number; trackingToken: string;
    patient: { id: string; uhid: string; fullName: string; phone: string | null; gender: string; ageYears: number | null; allergies: { allergenName: string; severity: string }[] };
    prescription: { rxNo: string; version: number; status: string; notes: string | null; signedAt: string | null; doctor: { fullName: string; registrationNo: string; department: { name: string } } };
    bookings: { id: string; bookingNo: string; bookingType: string; status: string; collectionDate: string; slot: { startTime: string } | null; source: string }[];
    tokens: { id: string; tokenNo: string; status: string; counter: { name: string } | null; category: { name: string } }[];
    events: { id: string; kind: string; action: string; fromStatus: string | null; toStatus: string | null; actorName: string | null; note: string | null; at: string }[];
    reservations: { id: string; qty: number; orderItemId: string; batch: { batchNo: string; expiryDate: string } }[];
    invoice: { id: string; invoiceNo: string; netPaise: string | number; paidPaise: string | number; duePaise: string | number; taxPaise: string | number; discountPaise: string | number; status: string; lines: { description: string; qty: number; totalPaise: string | number }[]; payments: { id: string; receiptNo: string; kind: string; mode: string; amountPaise: string | number; paidAt: string; referenceNo: string | null }[] } | null;
    counter: { name: string } | null; category: { name: string } | null; };
  pharmacy: { id: string; name: string; settings: { payment: { policy: string; allowPartialFulfilment: boolean; discountCapPct: number; allowOnline: boolean }; booking: { requirePhoneLast4: boolean } } };
  items: Item[]; alerts: Alert[]; canOperate: boolean; canBill: boolean; canDispense: boolean; canOverride: boolean;
};

export function OrderView({ d, counters }: { d: D; counters: { id: string; name: string; status: string }[] }) {
  const router = useRouter();
  const toast = useActionToast();
  const [pending, start] = useTransition();
  const o = d.order;
  const refresh = () => router.refresh();
  const run = (p: Promise<{ ok: true; data?: unknown; message?: string } | { ok: false; error: string }>) => start(async () => { toast(await p); refresh(); });

  // Verification form
  const [verify, setVerify] = useState<Record<string, { verifiedQty: number; medicineId: string | null; unit: string; withhold: boolean; substituteMedicineId: string; substitutionNote: string }>>(() => Object.fromEntries(d.items.map((i) => [i.id, { verifiedQty: i.verifiedQty ?? i.requestedQty, medicineId: i.medicineId, unit: i.unit, withhold: i.status === "withheld", substituteMedicineId: "", substitutionNote: "" }])));
  const [vNote, setVNote] = useState(""); const [override, setOverride] = useState("");
  // Preparation form
  const [prep, setPrep] = useState<Record<string, { preparedQty: number; shortageNote: string }>>(() => Object.fromEntries(d.items.map((i) => [i.id, { preparedQty: i.preparedQty || (i.verifiedQty ?? i.requestedQty), shortageNote: i.shortageNote ?? "" }])));
  const [prepNotes, setPrepNotes] = useState(""); const [partialNote, setPartialNote] = useState("");
  // Billing
  const [discount, setDiscount] = useState(0); const [discNote, setDiscNote] = useState("");
  const [payMode, setPayMode] = useState("cash"); const [payAmt, setPayAmt] = useState(""); const [payRef, setPayRef] = useState("");
  const [creditNote, setCreditNote] = useState(""); const [refundAmt, setRefundAmt] = useState(""); const [refundWhy, setRefundWhy] = useState("");
  // Dispense
  const [identity, setIdentity] = useState("token"); const [idNote, setIdNote] = useState(""); const [witness, setWitness] = useState(""); const [counsel, setCounsel] = useState(""); const [barcode, setBarcode] = useState(false);
  const [counterId, setCounterId] = useState(o.counterId ?? counters.find((c) => c.status === "open")?.id ?? "");
  const [cancel, setCancel] = useState<null | string>(null);
  const [reopen, setReopen] = useState("");
  const dispenseKey = useMemo(() => newKey(), []);

  const critical = d.alerts.filter((a) => a.severity === "critical");
  const controlled = d.items.some((i) => i.medicine?.schedule && ["H1", "X", "NDPS"].includes(i.medicine.schedule));
  const due = Number(o.invoice?.duePaise ?? 0);
  const canVerify = ["queued", "verifying", "clarification"].includes(o.status) && d.canOperate && d.canDispense;
  const canStartPrep = o.status === "verified" && d.canOperate;
  const canCompletePrep = o.status === "preparing" && d.canOperate;
  const canBillNow = ["verified", "preparing", "ready", "arrived", "partially_dispensed"].includes(o.status) && d.canBill && (!o.invoice || o.invoice.status === "cancelled");
  const canDispenseNow = ["ready", "arrived", "partially_dispensed"].includes(o.status) && d.canDispense && d.canOperate;
  const versionStale = o.prescription.version !== o.prescriptionVersion;

  const Step = ({ n, title, done, active }: { n: number; title: string; done: boolean; active: boolean }) => (
    <div className={`flex items-center gap-2 text-[12.5px] ${done ? "text-ok" : active ? "text-teal font-semibold" : "text-faint"}`}><span className={`size-5 rounded-full border flex items-center justify-center text-[11px] ${done ? "bg-ok text-white border-ok" : active ? "border-teal" : "border-line"}`}>{done ? "✓" : n}</span>{title}</div>
  );
  const steps = ["received", "booked", "queued", "verified", "preparing", "ready", "dispensed"];
  const idx = Math.max(steps.indexOf(o.status), o.status === "verifying" || o.status === "clarification" ? 2 : o.status === "arrived" || o.status === "partially_dispensed" ? 5 : -1);

  return (
    <div className="flex flex-col gap-5">
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <StatusBadge status={o.status} /><PayBadge status={o.paymentStatus} />{o.fulfilment === "partial" ? <Badge tone="amber">partial supply</Badge> : null}
        {o.tokens[0] ? <span className="font-mono font-bold text-[18px] text-teal">{o.tokens[0].tokenNo}</span> : null}
        {o.counter ? <Badge tone="teal">{o.counter.name}</Badge> : null}
        {o.collectionStart ? <Badge tone="blue">{o.collectionDate?.slice(0, 10)} {o.collectionStart}</Badge> : o.bookingType ? <Badge tone="blue">{label(o.bookingType)}</Badge> : null}
        <span className="text-[12.5px] text-faint">received {ago(o.createdAt)} ago{o.promisedAt ? ` · promised ${hhmm(o.promisedAt)}` : ""}</span>
        <div className="ml-auto flex flex-wrap gap-4">{["Received", "Booked", "Queued", "Verified", "Preparing", "Ready", "Dispensed"].map((t, i) => <Step key={t} n={i + 1} title={t} done={idx > i || o.status === "dispensed"} active={idx === i} />)}</div>
      </Card>
      {versionStale ? <div className="flex items-center gap-2 text-[13px] text-white bg-bad rounded-lg px-3 py-2"><Lock size={16} /> The doctor amended this prescription (now v{o.prescription.version}). This order is for v{o.prescriptionVersion} and must not be dispensed; a replacement order is created automatically.</div> : null}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-5">
        <div className="flex flex-col gap-5">
          <Card>
            <CardHead title="Patient & prescription" sub="Identity is confirmed again at dispensing" />
            <div className="px-4 pb-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-[13px]">
              <div><div className="text-faint text-[11.5px]">Patient</div><div className="font-medium">{o.patient.fullName}</div><div className="text-muted font-mono">{o.patient.uhid}</div></div>
              <div><div className="text-faint text-[11.5px]">Age / sex</div><div>{o.patient.ageYears ?? "—"} · {o.patient.gender}</div></div>
              <div><div className="text-faint text-[11.5px]">Prescriber</div><div>Dr {o.prescription.doctor.fullName}</div><div className="text-muted">Reg {o.prescription.doctor.registrationNo} · {o.prescription.doctor.department.name}</div></div>
              <div><div className="text-faint text-[11.5px]">Prescription</div><div>{o.prescription.rxNo} v{o.prescriptionVersion}</div><div className="text-muted">signed {o.prescription.signedAt ? new Date(o.prescription.signedAt).toLocaleString("en-IN") : "—"}</div></div>
              {o.patient.allergies.length ? <div className="col-span-full flex items-center gap-2 flex-wrap"><ShieldAlert size={15} className="text-bad" /><span className="text-faint text-[11.5px]">Allergies:</span>{o.patient.allergies.map((a) => <Badge key={a.allergenName} tone="red">{a.allergenName} ({a.severity})</Badge>)}</div> : null}
              {o.prescription.notes ? <div className="col-span-full text-muted">Doctor&apos;s note: {o.prescription.notes}</div> : null}
            </div>
          </Card>

          {d.alerts.length ? (
            <Card className="border-[#F0C8C3]">
              <CardHead title={`Safety alerts (${d.alerts.length})`} sub="Decision support only — sources and limits shown; overrides are audited" right={<AlertTriangle size={16} className="text-bad" />} />
              <div className="px-4 pb-4 flex flex-col gap-1.5 text-[13px]">{d.alerts.map((a, i) => <div key={i} className="flex gap-2"><Badge tone={a.severity === "critical" ? "red" : a.severity === "warning" ? "amber" : "gray"}>{a.kind}</Badge><span>{a.text} <span className="text-faint">· {a.source}</span></span></div>)}</div>
            </Card>
          ) : null}

          <Card>
            <CardHead title="Medicines" sub={canVerify ? "Confirm quantities, map stock items, withhold or (with override) substitute" : canCompletePrep ? "Confirm what was packed; shortages are recorded, never hidden" : "Prescribed lines with live stock"} />
            <div className="px-4 pb-4 overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead><tr className="text-left text-faint text-[11.5px] uppercase"><th className="py-1.5">Medicine</th><th>Directions</th><th>Prescribed</th><th>Stock</th>{canVerify ? <th>Verify</th> : null}{canCompletePrep ? <th>Prepared</th> : null}<th>Status</th></tr></thead>
                <tbody>
                  {d.items.map((it) => { const v = verify[it.id]; const pr = prep[it.id]; const res = o.reservations.filter((r) => r.orderItemId === it.id); return (
                    <tr key={it.id} className="border-t border-line align-top">
                      <td className="py-2 pr-2"><div className="font-medium">{it.medicineName}{it.strength ? ` ${it.strength}` : ""}</div><div className="text-faint text-[12px]">{it.genericName ?? it.medicine?.generic ?? ""}{it.medicine?.schedule ? ` · Sch ${it.medicine.schedule}` : ""}{!it.medicineId ? " · not mapped" : ""}</div>{it.substitutionNote ? <div className="text-[12px] text-amber">Substituted: {it.substitutionNote}</div> : null}{res.length ? <div className="text-[11.5px] text-faint">Reserved: {res.map((r) => `${r.batch.batchNo} ×${r.qty} (exp ${r.batch.expiryDate.slice(0, 10)})`).join(", ")}</div> : null}</td>
                      <td className="py-2 pr-2 text-muted">{it.dosage} · {it.frequency} · {it.durationDays} d{it.instructions ? ` · ${it.instructions}` : ""}</td>
                      <td className="py-2 pr-2">{it.requestedQty} {it.unit}{it.unitPricePaise !== null ? <div className="text-faint text-[12px]">{inr(it.unitPricePaise)} each</div> : null}</td>
                      <td className="py-2 pr-2"><AvailBadge status={it.liveAvailability} />{it.stock ? <div className="text-faint text-[11.5px]">{it.stock.free} free / {it.stock.physical} on shelf{it.stock.reserved ? ` / ${it.stock.reserved} reserved` : ""}</div> : null}</td>
                      {canVerify ? <td className="py-2 pr-2 min-w-[220px]"><div className="flex flex-col gap-1">
                        <div className="flex gap-1 items-center"><Input type="number" min={0} max={it.requestedQty} value={v.verifiedQty} className="w-[70px] h-8" onChange={(e) => setVerify({ ...verify, [it.id]: { ...v, verifiedQty: Number(e.target.value) } })} /><Select value={v.unit} className="w-[80px] h-8" onChange={(e) => setVerify({ ...verify, [it.id]: { ...v, unit: e.target.value } })}><option value="pack">pack</option>{it.medicine?.allowLoose && it.medicine.packSize > 1 ? <option value="loose">loose</option> : null}</Select></div>
                        <Checkbox label="Withhold (not supplied)" checked={v.withhold} onChange={(e) => setVerify({ ...verify, [it.id]: { ...v, withhold: e.target.checked } })} />
                        {d.canOverride && it.substitutes.length ? <Select value={v.substituteMedicineId} className="h-8" onChange={(e) => setVerify({ ...verify, [it.id]: { ...v, substituteMedicineId: e.target.value } })}><option value="">No substitution</option>{it.substitutes.map((s) => <option key={s.id} value={s.id}>{s.name} {s.strength}</option>)}</Select> : null}
                        {v.substituteMedicineId ? <Input placeholder="Prescriber approval / reason" className="h-8" value={v.substitutionNote} onChange={(e) => setVerify({ ...verify, [it.id]: { ...v, substitutionNote: e.target.value } })} /> : null}
                      </div></td> : null}
                      {canCompletePrep ? <td className="py-2 pr-2 min-w-[180px]"><div className="flex flex-col gap-1"><Input type="number" min={0} max={it.verifiedQty ?? it.requestedQty} value={pr.preparedQty} className="w-[80px] h-8" onChange={(e) => setPrep({ ...prep, [it.id]: { ...pr, preparedQty: Number(e.target.value) } })} />{pr.preparedQty < (it.verifiedQty ?? it.requestedQty) ? <Input placeholder="Shortage note" className="h-8" value={pr.shortageNote} onChange={(e) => setPrep({ ...prep, [it.id]: { ...pr, shortageNote: e.target.value } })} /> : null}</div></td> : null}
                      <td className="py-2"><Badge tone={it.status === "dispensed" ? "green" : it.status === "withheld" ? "gray" : it.status === "short" ? "amber" : "teal"}>{label(it.status)}</Badge>{it.shortageNote ? <div className="text-[11.5px] text-amber">{it.shortageNote}</div> : null}{it.dispensedQty ? <div className="text-[11.5px] text-faint">dispensed {it.dispensedQty}</div> : null}</td>
                    </tr>
                  ); })}
                </tbody>
              </table>
            </div>
          </Card>

          {canVerify ? (
            <Card>
              <CardHead title="Pharmacist verification" sub={critical.length ? "Critical alerts present: an override justification is required to verify" : "Verify, or request clarification from the prescriber"} />
              <div className="px-4 pb-4 flex flex-col gap-3">
                <Field label="Note to prescriber / record"><Textarea rows={2} value={vNote} onChange={(e) => setVNote(e.target.value)} placeholder="Why clarification is needed, or verification remarks" /></Field>
                {critical.length ? <Field label="Override justification (consult prescriber first)"><Textarea rows={2} value={override} onChange={(e) => setOverride(e.target.value)} /></Field> : null}
                <div className="flex gap-2 flex-wrap">
                  <Button variant="primary" disabled={pending} onClick={() => run(verifyOrderAction({ orderId: o.id, decision: "verified", note: vNote || undefined, overrideNote: override || undefined, items: Object.entries(verify).map(([itemId, v]) => ({ itemId, verifiedQty: v.verifiedQty, medicineId: v.medicineId, unit: v.unit, withhold: v.withhold, substituteMedicineId: v.substituteMedicineId || undefined, substitutionNote: v.substitutionNote || undefined })) }))}><CheckCircle2 size={15} /> Verify prescription</Button>
                  <Button variant="outline" disabled={pending || !vNote.trim()} onClick={() => run(verifyOrderAction({ orderId: o.id, decision: "clarification", note: vNote }))}>Request clarification</Button>
                </div>
              </div>
            </Card>
          ) : null}

          {canStartPrep ? <Card className="p-4 flex items-center gap-3 flex-wrap"><div className="flex-1 text-[13.5px]">Verified. Starting preparation reserves stock FEFO (first expiry, first out) for every supplied line and tells the patient.</div><Select value={counterId} onChange={(e) => setCounterId(e.target.value)} className="w-[160px]"><option value="">No counter</option>{counters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select><Button variant="primary" disabled={pending} onClick={() => run(startPreparationAction({ orderId: o.id, counterId: counterId || undefined }))}>Start preparation</Button></Card> : null}

          {canCompletePrep ? (
            <Card>
              <CardHead title="Complete preparation" sub={d.pharmacy.settings.payment.allowPartialFulfilment ? "Short lines need an approval note; the patient is told what is available" : "This pharmacy requires full supply before READY"} />
              <div className="px-4 pb-4 flex flex-col gap-3">
                <Field label="Preparation notes"><Textarea rows={2} value={prepNotes} onChange={(e) => setPrepNotes(e.target.value)} /></Field>
                {Object.entries(prep).some(([id, pr]) => pr.preparedQty < ((d.items.find((i) => i.id === id)?.verifiedQty ?? d.items.find((i) => i.id === id)?.requestedQty) ?? 0)) ? <Field label="Partial-supply approval (who authorised, what the patient was told)"><Textarea rows={2} value={partialNote} onChange={(e) => setPartialNote(e.target.value)} /></Field> : null}
                <div className="flex gap-2"><Button variant="primary" disabled={pending} onClick={() => run(completePreparationAction({ orderId: o.id, notes: prepNotes || undefined, partialApprovalNote: partialNote || undefined, items: Object.entries(prep).map(([itemId, pr]) => ({ itemId, preparedQty: pr.preparedQty, shortageNote: pr.shortageNote || undefined })) }))}>Mark READY & notify patient</Button></div>
              </div>
            </Card>
          ) : null}

          {canDispenseNow ? (
            <Card className="border-teal-line">
              <CardHead title="Verify identity & dispense" sub={`Payment policy: ${label(d.pharmacy.settings.payment.policy)} · ${o.paymentStatus === "paid" || o.paymentStatus === "credit_approved" || o.paymentStatus === "waived" ? "payment satisfied" : due > 0 ? `balance due ${inr(due)}` : "bill pending"}`} />
              <div className="px-4 pb-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                <Field label="Identity verified by"><Select value={identity} onChange={(e) => setIdentity(e.target.value)}><option value="token">Token slip / tracking link</option><option value="uhid">UHID card</option><option value="phone">Registered mobile (last 4 digits)</option><option value="id_proof">Photo ID</option><option value="qr">Patient QR</option></Select></Field>
                <Field label="Identity note"><Input value={idNote} onChange={(e) => setIdNote(e.target.value)} placeholder="e.g. matched last 4 digits ••••1234" /></Field>
                <Field label="Dispensing counter"><Select value={counterId} onChange={(e) => setCounterId(e.target.value)}><option value="">—</option>{counters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
                {controlled ? <Field label="Witness name (Schedule H1/X/NDPS)" error={!witness ? "Required for controlled medicines" : null}><Input value={witness} onChange={(e) => setWitness(e.target.value)} /></Field> : null}
                <Field label="Counselling notes" className="md:col-span-2"><Textarea rows={2} value={counsel} onChange={(e) => setCounsel(e.target.value)} placeholder="Dose timing, food, storage, what to do if a dose is missed" /></Field>
                <Checkbox label="Barcodes scanned against the prescription" checked={barcode} onChange={(e) => setBarcode(e.target.checked)} />
                <div className="md:col-span-2 flex gap-2 flex-wrap">
                  {o.status === "ready" && o.tokens[0] ? <Button disabled={pending} onClick={() => run(queueActionAction({ pharmacyId: d.pharmacy.id, tokenId: o.tokens[0].id, action: "arrived", expectedVersion: o.version }))}>Patient arrived</Button> : null}
                  <Button variant="primary" disabled={pending || versionStale} onClick={() => run(dispenseAction({ orderId: o.id, counterId: counterId || undefined, idempotencyKey: dispenseKey, identityCheck: identity, identityNote: idNote || undefined, witnessName: witness || undefined, counselingNotes: counsel || undefined, barcodeVerified: barcode }))}>Confirm dispensing (deducts stock)</Button>
                  {d.canOperate ? <Button variant="ghost" disabled={pending} onClick={() => setReopen(" ")}>Back to preparation</Button> : null}
                </div>
              </div>
            </Card>
          ) : null}

          {o.status === "received" && d.canOperate ? <Card className="p-4 flex items-center gap-3 flex-wrap"><div className="flex-1 text-[13.5px]">The patient has not chosen a collection time. The helpdesk can book on their behalf.</div><Button variant="primary" disabled={pending} onClick={() => run(staffBookAction({ orderId: o.id, bookingType: "walk_in", source: "helpdesk" }))}>Issue token now (walk-in)</Button></Card> : null}

          <Card>
            <CardHead title="History" sub="Every transition, action and message, append-only" />
            <div className="px-4 pb-4 flex flex-col gap-1 text-[12.5px] max-h-[360px] overflow-y-auto">{o.events.map((e) => <div key={e.id} className="flex gap-2"><span className="text-faint w-[120px] shrink-0">{new Date(e.at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span><Badge tone="gray">{e.kind}</Badge><span className="font-medium">{label(e.action)}</span>{e.toStatus ? <span className="text-muted">→ {label(e.toStatus)}</span> : null}<span className="text-faint truncate">{e.actorName ? `${e.actorName} · ` : ""}{e.note ?? ""}</span></div>)}</div>
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card>
            <CardHead title="Bill & payment" sub={o.invoice ? `${o.invoice.invoiceNo} · ${label(o.invoice.status)}` : "No bill raised yet"} />
            <div className="px-4 pb-4 flex flex-col gap-3 text-[13px]">
              {o.invoice ? <>
                <div className="flex flex-col gap-1">{o.invoice.lines.map((l, i) => <div key={i} className="flex justify-between gap-2"><span className="truncate">{l.description}</span><span>{inr(l.totalPaise)}</span></div>)}</div>
                <div className="border-t border-line pt-2 flex flex-col gap-0.5"><div className="flex justify-between text-faint"><span>GST included</span><span>{inr(o.invoice.taxPaise)}</span></div>{Number(o.invoice.discountPaise) ? <div className="flex justify-between text-faint"><span>Discount</span><span>−{inr(o.invoice.discountPaise)}</span></div> : null}<div className="flex justify-between font-semibold text-[15px]"><span>Total</span><span>{inr(o.invoice.netPaise)}</span></div><div className="flex justify-between"><span>Paid</span><span>{inr(o.invoice.paidPaise)}</span></div><div className="flex justify-between text-bad font-medium"><span>Due</span><span>{inr(o.invoice.duePaise)}</span></div></div>
                {o.invoice.payments.length ? <div className="flex flex-col gap-0.5 text-[12px]">{o.invoice.payments.map((p) => <div key={p.id} className="flex justify-between"><span>{p.receiptNo} · {p.kind} · {p.mode}{p.referenceNo ? ` · ${p.referenceNo}` : ""}</span><span>{p.kind === "refund" ? "−" : ""}{inr(p.amountPaise)}</span></div>)}</div> : null}
              </> : null}
              {canBillNow ? <div className="flex flex-col gap-2 border-t border-line pt-3"><Field label="Discount %"><Input type="number" min={0} max={100} step="0.5" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} /></Field>{discount > d.pharmacy.settings.payment.discountCapPct ? <Field label="Discount approval note"><Input value={discNote} onChange={(e) => setDiscNote(e.target.value)} /></Field> : null}<Button variant="primary" disabled={pending} onClick={() => run(createInvoiceAction({ orderId: o.id, discountPct: discount, overrideNote: discNote || undefined }))}>Raise bill</Button></div> : null}
              {o.invoice && due > 0 && d.canBill && !["cancelled", "no_show", "expired", "superseded"].includes(o.status) ? <div className="flex flex-col gap-2 border-t border-line pt-3">
                <div className="grid grid-cols-2 gap-2"><Field label="Mode"><Select value={payMode} onChange={(e) => setPayMode(e.target.value)}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option></Select></Field><Field label="Amount (₹)"><Input type="number" min={1} step="0.01" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} placeholder={(due / 100).toFixed(2)} /></Field></div>
                <Field label="Reference (UPI ref / card auth)"><Input value={payRef} onChange={(e) => setPayRef(e.target.value)} /></Field>
                <Button variant="primary" disabled={pending} onClick={() => run(recordPaymentAction({ orderId: o.id, mode: payMode, amountPaise: payAmt ? Math.round(Number(payAmt) * 100) : undefined, referenceNo: payRef || undefined, idempotencyKey: newKey() }))}>Record payment</Button>
                {d.pharmacy.settings.payment.allowOnline ? <div className="text-[12px] text-faint">The patient can also pay online from their tracking link; the gateway result is verified server-side.</div> : null}
                <div className="flex gap-2 items-end"><Field label="Hospital credit note" className="flex-1"><Input value={creditNote} onChange={(e) => setCreditNote(e.target.value)} placeholder="Approval reference" /></Field><Button disabled={pending || !creditNote.trim()} onClick={() => run(approveCreditAction({ orderId: o.id, note: creditNote }))}>Approve credit</Button></div>
              </div> : null}
              {o.invoice && Number(o.invoice.paidPaise) > 0 && d.canBill ? <div className="flex flex-col gap-2 border-t border-line pt-3"><div className="grid grid-cols-2 gap-2"><Field label="Refund (₹)"><Input type="number" min={0.01} step="0.01" value={refundAmt} onChange={(e) => setRefundAmt(e.target.value)} /></Field><Field label="Reason"><Input value={refundWhy} onChange={(e) => setRefundWhy(e.target.value)} /></Field></div><Button variant="danger-outline" disabled={pending || !refundAmt || !refundWhy.trim()} onClick={() => run(refundAction({ orderId: o.id, amountPaise: Math.round(Number(refundAmt) * 100), reason: refundWhy, idempotencyKey: newKey() }))}>Post refund</Button></div> : null}
            </div>
          </Card>

          <Card>
            <CardHead title="Booking & token" />
            <div className="px-4 pb-4 text-[13px] flex flex-col gap-1">
              {o.bookings.length === 0 ? <div className="text-faint">No booking yet.</div> : o.bookings.map((b) => <div key={b.id} className="flex justify-between gap-2"><span>{b.bookingNo} · {label(b.bookingType)}{b.slot ? ` · ${b.collectionDate.slice(0, 10)} ${b.slot.startTime}` : ""} · {b.source}</span><Badge tone={b.status === "confirmed" ? "green" : "gray"}>{b.status}</Badge></div>)}
              {o.tokens.map((t) => <div key={t.id} className="flex justify-between"><span className="font-mono font-bold text-teal">{t.tokenNo}</span><span className="text-faint">{t.category.name} · {label(t.status)}{t.counter ? ` · ${t.counter.name}` : ""}</span></div>)}
              <div className="text-[12px] text-faint break-all mt-1">Tracking link: /pharmacy/track/{o.trackingToken}</div>
            </div>
          </Card>

          {d.canOperate && !["dispensed", "cancelled", "superseded", "expired"].includes(o.status) ? <Card className="p-4 flex flex-col gap-2"><Button variant="danger-outline" disabled={pending} onClick={() => setCancel("")}>Cancel order</Button></Card> : null}
        </div>
      </div>

      <Modal open={cancel !== null} onClose={() => setCancel(null)} title="Cancel this order" sub="Reservations are released and the patient is told. The prescription itself is not cancelled.">
        <div className="px-6 pb-5 flex flex-col gap-3"><Field label="Reason"><Textarea rows={2} value={cancel ?? ""} onChange={(e) => setCancel(e.target.value)} /></Field><div className="flex justify-end gap-2"><Button onClick={() => setCancel(null)}>Keep</Button><Button variant="danger" disabled={pending || !(cancel ?? "").trim()} onClick={() => { const r = cancel ?? ""; setCancel(null); run(staffCancelOrderAction(o.id, r)); }}>Cancel order</Button></div></div>
      </Modal>
      <Modal open={!!reopen} onClose={() => setReopen("")} title="Send back to preparation" sub="Use this when a packed item must be changed before collection.">
        <div className="px-6 pb-5 flex flex-col gap-3"><Field label="Reason"><Input value={reopen.trim()} onChange={(e) => setReopen(e.target.value || " ")} /></Field><div className="flex justify-end gap-2"><Button onClick={() => setReopen("")}>Back</Button><Button variant="primary" disabled={pending || !reopen.trim()} onClick={() => { const r = reopen.trim(); setReopen(""); run(reopenPreparationAction(o.id, r)); }}>Reopen</Button></div></div>
      </Modal>
    </div>
  );
}
