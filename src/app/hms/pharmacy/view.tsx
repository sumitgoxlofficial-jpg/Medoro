"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Barcode, CheckCircle2, ClipboardList, ExternalLink, Lock, Pill, Plus, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { INTERACTION_SEVERITIES, type InteractionMatch } from "@/domain/hms/pharmacy/contracts";
import { dispensePrescriptionAction, upsertInteractionRuleAction } from "../actions";

type MedicineOption = {
  id: string;
  name: string;
  generic: string;
  strength: string;
  barcode: string | null;
  schedule: string | null;
  packSize: number;
  packUnit: string;
  looseUnit: string;
  allowLoose: boolean;
  mrpPaise: bigint;
};

type QueueRx = {
  id: string;
  hospitalId: string;
  rxNo: string;
  status: string;
  notes: string | null;
  createdAt: Date | string;
  patient: {
    id: string;
    uhid: string;
    fullName: string;
    allergies: { allergenName: string; severity: string }[];
  };
  doctor: {
    id: string;
    fullName: string;
    registrationNo: string;
  };
  lines: {
    id: string;
    medicineId: string | null;
    medicineName: string;
    genericName: string | null;
    dosage: string;
    frequency: string;
    durationDays: number;
    quantity: number;
    dispensedQty: number;
    medicine: MedicineOption | null;
    suggestedBatch: {
      id: string;
      batchNo: string;
      expiryDate: string;
      qtyAvailable: number;
    } | null;
    stockUnitsAvailable: number;
  }[];
  allergyWarnings: string[];
  interactions: InteractionMatch[];
  hasControlled: boolean;
};

type DispenseRow = {
  id: string;
  dispenseNo: string;
  invoiceNo: string;
  totalPaise: bigint;
  barcodeVerified: boolean;
  allergyOverrideNote: string | null;
  interactionWarnings: string[];
  status: string;
  dispensedByName: string;
  dispensedAt: Date | string;
  patient: { uhid: string; fullName: string };
  prescription: { rxNo: string };
};

type ControlledRow = {
  id: string;
  invoiceNo: string;
  medicineName: string;
  schedule: string;
  batchNo: string;
  qty: number;
  prescriberReg: string;
  pharmacist: string;
  witnessName: string | null;
  at: Date | string;
  patient: { uhid: string; fullName: string };
};

type RuleRow = {
  id: string;
  ingredientA: string;
  ingredientB: string;
  severity: string;
  description: string;
  management: string | null;
  active: boolean;
};

function formatInr(paise: bigint | number) {
  return `₹${(Number(paise) / 100).toFixed(2)}`;
}

function makeIdempotencyKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `HMSPH_${crypto.randomUUID().replace(/[^A-Za-z0-9_-]/g, "")}`;
  }
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `HMSPH_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function HospitalPharmacyView({
  hospitals,
  activeHospitalId,
  branchId,
  queue,
  medicines,
  rules,
  recentDispenses,
  controlledLogs,
  canDispense,
  canControlled,
}: {
  hospitals: { id: string; code: string; name: string; branchId: string | null }[];
  activeHospitalId: string | null;
  branchId: string | null;
  queue: QueueRx[];
  medicines: MedicineOption[];
  rules: RuleRow[];
  recentDispenses: DispenseRow[];
  controlledLogs: ControlledRow[];
  canDispense: boolean;
  canControlled: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"queue" | "dispenses" | "controlled" | "interactions">("queue");
  const [selectedRx, setSelectedRx] = useState<QueueRx | null>(null);
  const [lineForm, setLineForm] = useState<Record<string, { include: boolean; medicineId: string; qty: number; unit: "pack" | "loose" }>>({});
  const [payMode, setPayMode] = useState<"cash" | "upi" | "card" | "credit">("cash");
  const [payRef, setPayRef] = useState("");
  const [barcodeScan, setBarcodeScan] = useState("");
  const [barcodeVerified, setBarcodeVerified] = useState(false);
  const [overrideNote, setOverrideNote] = useState("");
  const [witnessName, setWitnessName] = useState("");
  const [counselingNotes, setCounselingNotes] = useState("");
  const [ruleModal, setRuleModal] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    ingredientA: "",
    ingredientB: "",
    severity: "major" as (typeof INTERACTION_SEVERITIES)[number],
    description: "",
    management: "",
  });

  function openDispenseModal(rx: QueueRx) {
    const init: Record<string, { include: boolean; medicineId: string; qty: number; unit: "pack" | "loose" }> = {};
    for (const l of rx.lines) {
      const rem = Math.max(0, l.quantity - l.dispensedQty);
      const matchedMed =
        l.medicine ??
        medicines.find((m) => m.name.toLowerCase() === l.medicineName.toLowerCase()) ??
        null;
      const canLoose = matchedMed ? matchedMed.allowLoose && matchedMed.packSize > 1 : false;
      init[l.id] = {
        include: rem > 0,
        medicineId: matchedMed?.id ?? "",
        qty: Math.max(1, rem),
        unit: canLoose ? "loose" : "pack",
      };
    }
    setLineForm(init);
    setPayMode("cash");
    setPayRef("");
    setBarcodeScan("");
    setBarcodeVerified(false);
    setOverrideNote("");
    setWitnessName("");
    setCounselingNotes("");
    setSelectedRx(rx);
  }

  function handleBarcodeMatch(code: string) {
    setBarcodeScan(code);
    const trimmed = code.trim();
    if (!trimmed || !selectedRx) return;
    const medIds = Object.values(lineForm)
      .filter((x) => x.include && x.medicineId)
      .map((x) => x.medicineId);
    const hit = medicines.some((m) => medIds.includes(m.id) && m.barcode && m.barcode === trimmed);
    if (hit) setBarcodeVerified(true);
  }

  function submitDispense() {
    if (!selectedRx) return;
    const lines = selectedRx.lines
      .map((l) => ({ raw: l, state: lineForm[l.id] }))
      .filter((x) => x.state?.include && x.state.qty > 0 && x.state.medicineId)
      .map((x) => ({
        prescriptionLineId: x.raw.id,
        medicineId: x.state.medicineId,
        qty: x.state.qty,
        unit: x.state.unit,
      }));

    start(async () => {
      const r = await dispensePrescriptionAction({
        hospitalId: selectedRx.hospitalId,
        prescriptionId: selectedRx.id,
        idempotencyKey: makeIdempotencyKey(),
        pay: { mode: payMode, ref: payRef || undefined },
        barcodeVerified,
        allergyOverrideNote: overrideNote || undefined,
        witnessName: witnessName || undefined,
        counselingNotes: counselingNotes || undefined,
        lines,
      });
      if (toastR(r) && r.ok) {
        setSelectedRx(null);
        router.refresh();
      }
    });
  }

  function submitRule(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const r = await upsertInteractionRuleAction({ ...ruleForm, active: true });
      if (toastR(r) && r.ok) {
        setRuleModal(false);
        setRuleForm({ ingredientA: "", ingredientB: "", severity: "major", description: "", management: "" });
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {hospitals.length > 0 && (
            <Select
              value={activeHospitalId ?? ""}
              onChange={(e) => router.push(`/hms/pharmacy?hospitalId=${encodeURIComponent(e.target.value)}`)}
              className="w-64"
            >
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.code} · {h.name}
                </option>
              ))}
            </Select>
          )}
          <Badge tone={branchId ? "teal" : "amber"}>
            {branchId ? "Branch Stock Linked" : "No Linked Branch"}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/app/pos" className="no-underline">
            <Button size="sm" variant="outline">
              <ExternalLink size={14} /> Retail POS Counter
            </Button>
          </Link>
          <Link href="/app/inventory" className="no-underline">
            <Button size="sm" variant="outline">
              <ExternalLink size={14} /> FEFO Stock & Batches
            </Button>
          </Link>
          {canDispense && (
            <Button size="sm" onClick={() => setRuleModal(true)}>
              <Plus size={14} /> Add Interaction Rule
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <div className="text-[12px] text-mute font-medium">Pending E-Prescriptions</div>
          <div className="text-[24px] font-bold text-ink mt-1">{queue.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] text-mute font-medium">Hospital Dispenses</div>
          <div className="text-[24px] font-bold text-ink mt-1">{recentDispenses.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] text-mute font-medium">Controlled (H1/X/NDPS)</div>
          <div className="text-[24px] font-bold text-ink mt-1">{canControlled ? controlledLogs.length : "Restricted"}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] text-mute font-medium">Active Interaction Rules</div>
          <div className="text-[24px] font-bold text-ink mt-1">{rules.length}</div>
        </Card>
      </div>

      <Segmented
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        options={[
          { value: "queue", label: `Rx Queue (${queue.length})` },
          { value: "dispenses", label: `Dispense Log (${recentDispenses.length})` },
          { value: "controlled", label: `H1 / X / NDPS Register (${controlledLogs.length})` },
          { value: "interactions", label: `Drug Interactions (${rules.length})` },
        ]}
      />

      {tab === "queue" && (
        <div className="flex flex-col gap-3">
          {queue.length === 0 ? (
            <Card className="p-6 text-center text-[13.5px] text-mute">
              No signed or pending prescriptions in this hospital queue. Sign an e-prescription from Doctor Desk to send it here.
            </Card>
          ) : (
            queue.map((rx) => (
              <Card key={rx.id} className="p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[14px]">{rx.rxNo}</span>
                      <Badge tone={rx.status === "partially_dispensed" ? "amber" : "teal"}>{rx.status}</Badge>
                      {rx.hasControlled && (
                        <Badge tone="red">
                          <Lock size={11} /> Controlled H1/X/NDPS
                        </Badge>
                      )}
                      {rx.allergyWarnings.length > 0 && (
                        <Badge tone="red">
                          <ShieldAlert size={11} /> {rx.allergyWarnings.length} Allergy Alert(s)
                        </Badge>
                      )}
                      {rx.interactions.length > 0 && (
                        <Badge tone="amber">
                          <AlertTriangle size={11} /> {rx.interactions.length} Interaction(s)
                        </Badge>
                      )}
                    </div>
                    <div className="text-[13px] text-ink mt-1">
                      <strong>{rx.patient.fullName}</strong> ({rx.patient.uhid}) · Prescriber: Dr. {rx.doctor.fullName} (Reg {rx.doctor.registrationNo})
                    </div>
                  </div>
                  {canDispense && (
                    <Button size="sm" onClick={() => openDispenseModal(rx)} disabled={!branchId}>
                      <Pill size={14} /> Dispense (FEFO)
                    </Button>
                  )}
                </div>

                {(rx.allergyWarnings.length > 0 || rx.interactions.length > 0) && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-[12.5px] text-red-900 flex flex-col gap-1">
                    {rx.allergyWarnings.map((w, idx) => (
                      <div key={`alg-${idx}`} className="font-medium">
                        {w}
                      </div>
                    ))}
                    {rx.interactions.map((i, idx) => (
                      <div key={`int-${idx}`}>
                        <span className="font-semibold uppercase">[{i.severity}]</span> {i.ingredientA} + {i.ingredientB}: {i.description}
                      </div>
                    ))}
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] border-collapse">
                    <thead>
                      <tr className="border-b border-line text-left text-mute">
                        <th className="py-1.5 pr-3">Medicine</th>
                        <th className="py-1.5 pr-3">Sig / Regimen</th>
                        <th className="py-1.5 pr-3">Ordered / Dispensed</th>
                        <th className="py-1.5 pr-3">FEFO Batch & Expiry</th>
                        <th className="py-1.5">Branch Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rx.lines.map((l) => (
                        <tr key={l.id} className="border-b border-line/60">
                          <td className="py-2 pr-3 font-medium">
                            {l.medicineName}
                            {l.medicine?.schedule && <Badge tone="red" className="ml-1.5">Sch {l.medicine.schedule}</Badge>}
                          </td>
                          <td className="py-2 pr-3 text-mute">
                            {l.dosage} · {l.frequency} · {l.durationDays}d
                          </td>
                          <td className="py-2 pr-3 font-mono">
                            {l.dispensedQty} / {l.quantity}
                          </td>
                          <td className="py-2 pr-3 font-mono text-[12px]">
                            {l.suggestedBatch ? `${l.suggestedBatch.batchNo} (exp ${l.suggestedBatch.expiryDate})` : l.medicineId ? "Out of stock" : "Map SKU"}
                          </td>
                          <td className="py-2 font-mono">{l.stockUnitsAvailable}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === "dispenses" && (
        <Card className="p-4">
          <CardHead title="Hospital Pharmacy Dispenses" sub="Linked to Medoro Sales, GST Invoices & Inventory StockMovements" />
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-2 pr-3">Dispense #</th>
                  <th className="py-2 pr-3">Invoice #</th>
                  <th className="py-2 pr-3">Rx #</th>
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3">Verification</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Pharmacist</th>
                </tr>
              </thead>
              <tbody>
                {recentDispenses.map((d) => (
                  <tr key={d.id} className="border-b border-line/60">
                    <td className="py-2 pr-3 font-mono font-medium">{d.dispenseNo}</td>
                    <td className="py-2 pr-3 font-mono">{d.invoiceNo}</td>
                    <td className="py-2 pr-3 font-mono">{d.prescription.rxNo}</td>
                    <td className="py-2 pr-3">
                      {d.patient.fullName} <span className="text-mute">({d.patient.uhid})</span>
                    </td>
                    <td className="py-2 pr-3 font-mono">{formatInr(d.totalPaise)}</td>
                    <td className="py-2 pr-3">
                      {d.barcodeVerified ? (
                        <Badge tone="teal"><CheckCircle2 size={11} /> Barcode OK</Badge>
                      ) : (
                        <Badge tone="gray">Manual</Badge>
                      )}
                    </td>
                    <td className="py-2 pr-3"><Badge tone="teal">{d.status}</Badge></td>
                    <td className="py-2 text-mute">{d.dispensedByName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "controlled" && (
        <Card className="p-4">
          <CardHead title="Controlled Medicine Register (Schedule H1 / X / NDPS)" sub="Append-only immutable dispensing audit ledger" />
          {!canControlled ? (
            <div className="text-[13.5px] text-mute py-6">
              Permission <code>hms.pharmacy.controlled</code> required to view controlled medicine register.
            </div>
          ) : (
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-line text-left text-mute">
                    <th className="py-2 pr-3">Invoice #</th>
                    <th className="py-2 pr-3">Patient</th>
                    <th className="py-2 pr-3">Medicine</th>
                    <th className="py-2 pr-3">Schedule</th>
                    <th className="py-2 pr-3">Batch / Qty</th>
                    <th className="py-2 pr-3">Prescriber Reg</th>
                    <th className="py-2 pr-3">Pharmacist</th>
                    <th className="py-2">Witness</th>
                  </tr>
                </thead>
                <tbody>
                  {controlledLogs.map((c) => (
                    <tr key={c.id} className="border-b border-line/60">
                      <td className="py-2 pr-3 font-mono">{c.invoiceNo}</td>
                      <td className="py-2 pr-3">{c.patient.fullName} ({c.patient.uhid})</td>
                      <td className="py-2 pr-3 font-medium">{c.medicineName}</td>
                      <td className="py-2 pr-3"><Badge tone="red">{c.schedule}</Badge></td>
                      <td className="py-2 pr-3 font-mono">{c.batchNo} · {c.qty}</td>
                      <td className="py-2 pr-3 font-mono">{c.prescriberReg}</td>
                      <td className="py-2 pr-3">{c.pharmacist}</td>
                      <td className="py-2">{c.witnessName ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === "interactions" && (
        <Card className="p-4">
          <CardHead title="Drug-Drug Interaction Rules" sub="Tenant clinical interaction rules combined with Medoro baseline safety pairs" />
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-2 pr-3">Pair</th>
                  <th className="py-2 pr-3">Severity</th>
                  <th className="py-2 pr-3">Clinical Risk</th>
                  <th className="py-2">Management</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id} className="border-b border-line/60">
                    <td className="py-2 pr-3 font-medium">
                      {r.ingredientA} + {r.ingredientB}
                    </td>
                    <td className="py-2 pr-3">
                      <Badge tone={r.severity === "contraindicated" || r.severity === "major" ? "red" : "amber"}>{r.severity}</Badge>
                    </td>
                    <td className="py-2 pr-3">{r.description}</td>
                    <td className="py-2 text-mute">{r.management ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(selectedRx)}
        onClose={() => setSelectedRx(null)}
        title={selectedRx ? `Dispense ${selectedRx.rxNo} · ${selectedRx.patient.fullName}` : "Dispense"}
        width={720}
      >
        {selectedRx && (
          <div className="flex flex-col gap-4">
            {(selectedRx.allergyWarnings.length > 0 || selectedRx.interactions.length > 0) && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-[12.5px] text-red-900">
                <div className="font-semibold flex items-center gap-1.5 mb-1">
                  <ShieldAlert size={14} /> Clinical Safety Alerts Detected
                </div>
                {selectedRx.allergyWarnings.map((a, idx) => (
                  <div key={idx}>{a}</div>
                ))}
                {selectedRx.interactions.map((i, idx) => (
                  <div key={idx}>
                    [{i.severity.toUpperCase()}] {i.ingredientA} + {i.ingredientB}: {i.description}
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-2">
              {selectedRx.lines.map((l) => {
                const st = lineForm[l.id];
                const rem = Math.max(0, l.quantity - l.dispensedQty);
                if (!st) return null;
                return (
                  <div key={l.id} className="border border-line rounded-lg p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <Checkbox
                        label={`${l.medicineName} (remaining ${rem})`}
                        checked={st.include}
                        disabled={rem <= 0}
                        onChange={(e) =>
                          setLineForm((p) => ({ ...p, [l.id]: { ...p[l.id], include: e.target.checked } }))
                        }
                      />
                      <span className="text-[12px] font-mono text-mute">
                        {l.suggestedBatch ? `FEFO: ${l.suggestedBatch.batchNo} (${l.suggestedBatch.expiryDate})` : "Select SKU"}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <Field label="Pharmacy SKU">
                        <Select
                          value={st.medicineId}
                          onChange={(e) =>
                            setLineForm((p) => ({ ...p, [l.id]: { ...p[l.id], medicineId: e.target.value } }))
                          }
                        >
                          <option value="">— Map Catalogue Medicine —</option>
                          {medicines.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.strength}){m.schedule ? ` [${m.schedule}]` : ""}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Qty">
                        <Input
                          type="number"
                          min={1}
                          max={Math.max(1, rem)}
                          value={st.qty}
                          onChange={(e) =>
                            setLineForm((p) => ({ ...p, [l.id]: { ...p[l.id], qty: Number(e.target.value || 1) } }))
                          }
                        />
                      </Field>
                      <Field label="Unit">
                        <Select
                          value={st.unit}
                          onChange={(e) =>
                            setLineForm((p) => ({ ...p, [l.id]: { ...p[l.id], unit: e.target.value as "pack" | "loose" } }))
                          }
                        >
                          <option value="pack">Pack / Strip</option>
                          <option value="loose">Loose Unit</option>
                        </Select>
                      </Field>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label="Scan Pack Barcode">
                <div className="flex items-center gap-2">
                  <Input
                    value={barcodeScan}
                    onChange={(e) => handleBarcodeMatch(e.target.value)}
                    placeholder="Scan or enter SKU barcode..."
                  />
                  <Badge tone={barcodeVerified ? "teal" : "gray"}>
                    <Barcode size={12} /> {barcodeVerified ? "Verified" : "Unverified"}
                  </Badge>
                </div>
              </Field>
              <Field label="Payment Mode">
                <div className="grid grid-cols-2 gap-2">
                  <Select value={payMode} onChange={(e) => setPayMode(e.target.value as typeof payMode)}>
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="credit">Credit / Corporate</option>
                  </Select>
                  <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Ref / UTR (optional)" />
                </div>
              </Field>
            </div>

            {selectedRx.hasControlled && (
              <Field label="Schedule H1/X/NDPS Second-Person Witness Name (Mandatory)">
                <Input
                  value={witnessName}
                  onChange={(e) => setWitnessName(e.target.value)}
                  placeholder="Full name of witnessing pharmacist / nurse"
                />
              </Field>
            )}

            {(selectedRx.allergyWarnings.length > 0 || selectedRx.interactions.length > 0) && (
              <Field label="Clinical Allergy / Interaction Override Note">
                <Textarea
                  rows={2}
                  value={overrideNote}
                  onChange={(e) => setOverrideNote(e.target.value)}
                  placeholder="Document prescriber confirmation before overriding alert..."
                />
              </Field>
            )}

            <Field label="Patient Counseling Notes">
              <Input
                value={counselingNotes}
                onChange={(e) => setCounselingNotes(e.target.value)}
                placeholder="Take after food, avoid alcohol, storage instructions..."
              />
            </Field>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setSelectedRx(null)} disabled={pending}>
                Cancel
              </Button>
              <Button onClick={submitDispense} disabled={pending}>
                <ClipboardList size={14} /> {pending ? "Dispensing..." : "Confirm FEFO Dispense & Generate Bill"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={ruleModal} onClose={() => setRuleModal(false)} title="Add Drug-Drug Interaction Rule">
        <form onSubmit={submitRule} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="Ingredient A">
              <Input
                required
                value={ruleForm.ingredientA}
                onChange={(e) => setRuleForm((p) => ({ ...p, ingredientA: e.target.value }))}
                placeholder="e.g. ciprofloxacin"
              />
            </Field>
            <Field label="Ingredient B">
              <Input
                required
                value={ruleForm.ingredientB}
                onChange={(e) => setRuleForm((p) => ({ ...p, ingredientB: e.target.value }))}
                placeholder="e.g. tizanidine"
              />
            </Field>
          </div>
          <Field label="Severity">
            <Select
              value={ruleForm.severity}
              onChange={(e) => setRuleForm((p) => ({ ...p, severity: e.target.value as typeof ruleForm.severity }))}
            >
              {INTERACTION_SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Clinical Risk Description">
            <Textarea
              required
              rows={2}
              value={ruleForm.description}
              onChange={(e) => setRuleForm((p) => ({ ...p, description: e.target.value }))}
            />
          </Field>
          <Field label="Recommended Management">
            <Input
              value={ruleForm.management}
              onChange={(e) => setRuleForm((p) => ({ ...p, management: e.target.value }))}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setRuleModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              Save Interaction Rule
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
