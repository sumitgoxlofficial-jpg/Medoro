"use client";

import { DoctorAiDraftPanel, TerminologyPicker, VoiceDictationBar } from "@/components/hms/clinical-tools";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, FileCheck2, FlaskConical, Pill, Printer, ScanLine, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHead } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import {
  addDiagnosisAction,
  createLabOrderAction,
  createPrescriptionAction,
  createRadiologyOrderAction,
  createReferralAction,
  saveClinicalNoteAction,
  signClinicalNoteAction,
  signEncounterAction,
} from "../../actions";

type EncounterData = {
  id: string;
  encounterNo: string;
  hospitalId: string;
  departmentId: string;
  status: string;
  followUpDate: Date | string | null;
  followUpNotes: string | null;
  signedByName: string | null;
  signedAt: Date | string | null;
  signatureHash: string | null;
  patient: {
    id: string;
    uhid: string;
    fullName: string;
    gender: string;
    bloodGroup: string;
    allergies: { id: string; allergenName: string; severity: string }[];
  };
  notes: {
    id: string;
    version: number;
    subjective: string | null;
    objective: string | null;
    assessment: string | null;
    plan: string | null;
    vitalsBpSystolic: number | null;
    vitalsBpDiastolic: number | null;
    vitalsPulse: number | null;
    vitalsTempC: number | null;
    vitalsSpo2: number | null;
    vitalsWeightKg: number | null;
    isSigned: boolean;
    signedByName: string | null;
    amendmentReason: string | null;
  }[];
  diagnoses: { id: string; icdCode: string | null; description: string; diagnosisType: string; isPrimary: boolean }[];
  prescriptions: {
    id: string;
    rxNo: string;
    status: string;
    allergyWarnings: string[];
    isSigned: boolean;
    lines: { id: string; medicineName: string; dosage: string; frequency: string; durationDays: number; quantity: number }[];
  }[];
  labOrders: { id: string; orderNo: string; testCode: string; testName: string; priority: string; status: string }[];
  radiologyOrders: { id: string; orderNo: string; modality: string; studyName: string; priority: string; status: string }[];
  referrals: {
    id: string;
    referralType: string;
    priority: string;
    reason: string;
    externalFacility: string | null;
    toDepartment: { name: string } | null;
    toDoctor: { fullName: string } | null;
  }[];
};

export function DoctorDeskWorkbench({
  encounter,
  medicines,
  hospitals,
  departments,
  doctors,
  canWrite,
  canSign,
}: {
  encounter: EncounterData;
  medicines: { id: string; name: string; generic: string; strength: string; form: string }[];
  hospitals: { id: string; code: string; name: string }[];
  departments: { id: string; hospitalId: string; code: string; name: string }[];
  doctors: { id: string; fullName: string; specialization: string }[];
  canWrite: boolean;
  canSign: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"soap" | "rx" | "orders" | "referral">("soap");

  const latestNote = encounter.notes[0];
  const [note, setNote] = useState({
    subjective: latestNote?.subjective ?? "",
    objective: latestNote?.objective ?? "",
    assessment: latestNote?.assessment ?? "",
    plan: latestNote?.plan ?? "",
    vitalsBpSystolic: latestNote?.vitalsBpSystolic ? String(latestNote.vitalsBpSystolic) : "",
    vitalsBpDiastolic: latestNote?.vitalsBpDiastolic ? String(latestNote.vitalsBpDiastolic) : "",
    vitalsPulse: latestNote?.vitalsPulse ? String(latestNote.vitalsPulse) : "",
    vitalsTempC: latestNote?.vitalsTempC ? String(latestNote.vitalsTempC) : "",
    vitalsSpo2: latestNote?.vitalsSpo2 ? String(latestNote.vitalsSpo2) : "",
    vitalsWeightKg: latestNote?.vitalsWeightKg ? String(latestNote.vitalsWeightKg) : "",
    amendmentReason: "",
  });

  const [diag, setDiag] = useState({ icdCode: "", description: "", diagnosisType: "provisional", isPrimary: true });
  const [rxLine, setRxLine] = useState({
    medicineId: "",
    medicineName: "",
    genericName: "",
    dosage: "1 tab",
    frequency: "1-0-1",
    durationDays: "5",
    quantity: "10",
    instructions: "After food",
  });
  const [rxLines, setRxLines] = useState<typeof rxLine[]>([]);
  const [lab, setLab] = useState({ testCode: "CBC", testName: "Complete Blood Count", priority: "routine", clinicalIndication: "" });
  const [rad, setRad] = useState({ modality: "xray", studyName: "Chest X-Ray PA", bodyPart: "Chest", priority: "routine", clinicalIndication: "" });
  const [ref, setRef] = useState({
    referralType: "internal",
    toHospitalId: encounter.hospitalId,
    toDepartmentId: departments[0]?.id ?? "",
    toDoctorId: "",
    externalFacility: "",
    priority: "routine",
    reason: "",
  });
  const [followUpDate, setFollowUpDate] = useState("");
  const [followUpNotes, setFollowUpNotes] = useState("");

  const isEncounterSigned = encounter.status === "signed";

  return (
    <div className="flex flex-col gap-4">
      {encounter.patient.allergies.length > 0 ? (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-[13px] text-red-950 flex items-center gap-2 flex-wrap">
          <AlertTriangle size={16} className="text-red-700" />
          <strong>Recorded Allergies:</strong>
          {encounter.patient.allergies.map((a) => (
            <Badge key={a.id} tone="red">{a.allergenName} ({a.severity})</Badge>
          ))}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Segmented
          value={tab}
          onChange={(v) => setTab(v as typeof tab)}
          className="bg-[#EEF0F2]"
          options={[
            { value: "soap", label: `SOAP & Diagnoses (${encounter.diagnoses.length})` },
            { value: "rx", label: `E-Prescriptions (${encounter.prescriptions.length})` },
            { value: "orders", label: `Lab (${encounter.labOrders.length}) & Rad (${encounter.radiologyOrders.length})` },
            { value: "referral", label: `Referrals (${encounter.referrals.length}) & Sign` },
          ]}
        />
        <div className="flex items-center gap-2">
          <Badge tone={isEncounterSigned ? "green" : "amber"}>{encounter.status}</Badge>
          <Link
            href={`/hms/opd/print/${encounter.id}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 h-[34px] px-3 rounded-lg border border-line bg-white text-[13px] font-medium text-ink no-underline hover:bg-page"
          >
            <Printer size={14} /> Print Consultation
          </Link>
        </div>
      </div>

      {tab === "soap" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2 p-4 flex flex-col gap-3">
            <CardHead
              title={`Clinical Notes (SOAP) ${latestNote ? `· v${latestNote.version} (${latestNote.isSigned ? "Signed" : "Draft"})` : ""}`}
              sub={latestNote?.isSigned ? "Signed note is locked. Adding an amendment creates a new version." : "Save draft or digitally sign."}
              className="px-0 pt-0"
            />
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <Field label="BP Sys"><Input type="number" value={note.vitalsBpSystolic} onChange={(e) => setNote({ ...note, vitalsBpSystolic: e.target.value })} placeholder="120" /></Field>
              <Field label="BP Dia"><Input type="number" value={note.vitalsBpDiastolic} onChange={(e) => setNote({ ...note, vitalsBpDiastolic: e.target.value })} placeholder="80" /></Field>
              <Field label="Pulse"><Input type="number" value={note.vitalsPulse} onChange={(e) => setNote({ ...note, vitalsPulse: e.target.value })} placeholder="76" /></Field>
              <Field label="Temp °C"><Input type="number" step="0.1" value={note.vitalsTempC} onChange={(e) => setNote({ ...note, vitalsTempC: e.target.value })} placeholder="37.0" /></Field>
              <Field label="SpO2 %"><Input type="number" value={note.vitalsSpo2} onChange={(e) => setNote({ ...note, vitalsSpo2: e.target.value })} placeholder="98" /></Field>
              <Field label="Weight kg"><Input type="number" step="0.1" value={note.vitalsWeightKg} onChange={(e) => setNote({ ...note, vitalsWeightKg: e.target.value })} placeholder="68" /></Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Subjective (History & Symptoms)"><Textarea value={note.subjective} onChange={(e) => setNote({ ...note, subjective: e.target.value })} /></Field>
              <Field label="Objective (Exam Findings)"><Textarea value={note.objective} onChange={(e) => setNote({ ...note, objective: e.target.value })} /></Field>
              <Field label="Assessment"><Textarea value={note.assessment} onChange={(e) => setNote({ ...note, assessment: e.target.value })} /></Field>
              <Field label="Treatment Plan"><Textarea value={note.plan} onChange={(e) => setNote({ ...note, plan: e.target.value })} /></Field>
            </div>
            {canWrite ? (
              <div className="flex flex-col gap-2">
                <VoiceDictationBar
                  onAppendTranscript={(field, txt) =>
                    setNote((prev) => ({ ...prev, [field]: prev[field] ? `${prev[field]}\n${txt}` : txt }))
                  }
                />
                <DoctorAiDraftPanel
                  hospitalId={encounter.hospitalId}
                  patientId={encounter.patient.id}
                  noteSummary={[note.subjective, note.objective, note.assessment, note.plan].filter(Boolean).join(" | ")}
                  onApplyDraft={(draft) =>
                    setNote((prev) => ({ ...prev, assessment: prev.assessment ? `${prev.assessment}\n${draft}` : draft }))
                  }
                />
              </div>
            ) : null}
            {latestNote?.isSigned ? (
              <Field label="Amendment Reason (required to create next version)">
                <Input value={note.amendmentReason} onChange={(e) => setNote({ ...note, amendmentReason: e.target.value })} placeholder="Reason for amending signed note" />
              </Field>
            ) : null}
            {canWrite ? (
              <div className="flex justify-end gap-2">
                <Button
                  variant="primary"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await saveClinicalNoteAction(
                        {
                          encounterId: encounter.id,
                          hospitalId: encounter.hospitalId,
                          subjective: note.subjective,
                          objective: note.objective,
                          assessment: note.assessment,
                          plan: note.plan,
                          vitalsBpSystolic: note.vitalsBpSystolic ? Number(note.vitalsBpSystolic) : null,
                          vitalsBpDiastolic: note.vitalsBpDiastolic ? Number(note.vitalsBpDiastolic) : null,
                          vitalsPulse: note.vitalsPulse ? Number(note.vitalsPulse) : null,
                          vitalsTempC: note.vitalsTempC ? Number(note.vitalsTempC) : null,
                          vitalsSpo2: note.vitalsSpo2 ? Number(note.vitalsSpo2) : null,
                          vitalsWeightKg: note.vitalsWeightKg ? Number(note.vitalsWeightKg) : null,
                          amendmentReason: note.amendmentReason,
                        },
                        encounter.id,
                      );
                      if (toastR(r)) router.refresh();
                    })
                  }
                >
                  {latestNote?.isSigned ? "Save Amendment Version" : "Save Clinical Note"}
                </Button>
                {canSign && latestNote && !latestNote.isSigned ? (
                  <Button
                    variant="soft"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await signClinicalNoteAction(latestNote.id, encounter.hospitalId, encounter.id);
                        if (toastR(r)) router.refresh();
                      })
                    }
                  >
                    <CheckCircle2 size={14} /> Sign Note
                  </Button>
                ) : null}
              </div>
            ) : null}
          </Card>

          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Diagnoses (ICD-10 / SNOMED-CT)" className="px-0 pt-0" />
            {canWrite && !isEncounterSigned ? (
              <div className="flex flex-col gap-2 border-b border-line-soft pb-3">
                <TerminologyPicker
                  onSelect={(term) =>
                    setDiag({ ...diag, icdCode: term.code, description: term.display })
                  }
                />
                <Input placeholder="ICD-10 / SNOMED Code (e.g. J06.9)" value={diag.icdCode} onChange={(e) => setDiag({ ...diag, icdCode: e.target.value })} />
                <Input placeholder="Diagnosis description *" value={diag.description} onChange={(e) => setDiag({ ...diag, description: e.target.value })} />
                <Select value={diag.diagnosisType} onChange={(e) => setDiag({ ...diag, diagnosisType: e.target.value })}>
                  <option value="provisional">Provisional</option>
                  <option value="final">Final</option>
                  <option value="differential">Differential</option>
                </Select>
                <Button
                  variant="primary"
                  disabled={pending || !diag.description.trim()}
                  onClick={() =>
                    start(async () => {
                      const codingSystem = /^\d{6,}$/.test(diag.icdCode.trim()) ? "SNOMED-CT" : "ICD-10";
                      const r = await addDiagnosisAction({ ...diag, codingSystem, encounterId: encounter.id, hospitalId: encounter.hospitalId }, encounter.id);
                      if (toastR(r)) {
                        setDiag({ icdCode: "", description: "", diagnosisType: "provisional", isPrimary: false });
                        router.refresh();
                      }
                    })
                  }
                >
                  Add Diagnosis
                </Button>
              </div>
            ) : null}
            <div className="space-y-2">
              {encounter.diagnoses.map((d) => (
                <div key={d.id} className="border border-line rounded-lg p-2.5 text-[13px]">
                  <div className="font-semibold">
                    {d.icdCode ? <span className="font-mono text-teal mr-1.5">{d.icdCode}</span> : null}
                    {d.description}
                  </div>
                  <div className="text-[12px] text-muted">{d.diagnosisType}{d.isPrimary ? " · Primary" : ""}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "rx" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Compose E-Prescription" sub="Integrates with Medoro Pharmacy medicine catalogue and checks active patient allergies." className="px-0 pt-0" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Field label="Select Pharmacy Medicine (Optional)">
                <Select
                  value={rxLine.medicineId}
                  onChange={(e) => {
                    const m = medicines.find((x) => x.id === e.target.value);
                    setRxLine({
                      ...rxLine,
                      medicineId: e.target.value,
                      medicineName: m ? `${m.name} ${m.strength}` : rxLine.medicineName,
                      genericName: m?.generic ?? rxLine.genericName,
                    });
                  }}
                >
                  <option value="">Custom / Free-text medicine</option>
                  {medicines.map((m) => (
                    <option key={m.id} value={m.id}>{m.name} {m.strength} ({m.generic})</option>
                  ))}
                </Select>
              </Field>
              <Field label="Medicine Name *"><Input value={rxLine.medicineName} onChange={(e) => setRxLine({ ...rxLine, medicineName: e.target.value })} placeholder="Paracetamol 650 mg" /></Field>
              <Field label="Dosage"><Input value={rxLine.dosage} onChange={(e) => setRxLine({ ...rxLine, dosage: e.target.value })} /></Field>
              <Field label="Frequency"><Input value={rxLine.frequency} onChange={(e) => setRxLine({ ...rxLine, frequency: e.target.value })} placeholder="1-0-1" /></Field>
              <Field label="Days"><Input type="number" value={rxLine.durationDays} onChange={(e) => setRxLine({ ...rxLine, durationDays: e.target.value })} /></Field>
              <Field label="Qty"><Input type="number" value={rxLine.quantity} onChange={(e) => setRxLine({ ...rxLine, quantity: e.target.value })} /></Field>
            </div>
            <div className="flex gap-2">
              <Button
                disabled={!rxLine.medicineName.trim()}
                onClick={() => {
                  setRxLines([...rxLines, rxLine]);
                  setRxLine({ ...rxLine, medicineId: "", medicineName: "", genericName: "" });
                }}
              >
                + Add Line ({rxLines.length})
              </Button>
              {canWrite && rxLines.length > 0 ? (
                <Button
                  variant="primary"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await createPrescriptionAction(
                        {
                          encounterId: encounter.id,
                          hospitalId: encounter.hospitalId,
                          signNow: canSign,
                          lines: rxLines.map((l) => ({
                            medicineId: l.medicineId || null,
                            medicineName: l.medicineName,
                            genericName: l.genericName,
                            dosage: l.dosage,
                            frequency: l.frequency,
                            durationDays: Number(l.durationDays) || 5,
                            quantity: Number(l.quantity) || 10,
                            instructions: l.instructions,
                          })),
                        },
                        encounter.id,
                      );
                      if (toastR(r)) {
                        setRxLines([]);
                        router.refresh();
                      }
                    })
                  }
                >
                  <Pill size={14} /> {canSign ? "Sign & Send to Pharmacy" : "Save Rx Draft"}
                </Button>
              ) : null}
            </div>
            {rxLines.length > 0 ? (
              <ul className="text-[12.5px] list-disc pl-5 text-ink-2">
                {rxLines.map((l, idx) => (
                  <li key={idx}>{l.medicineName} — {l.dosage}, {l.frequency} × {l.durationDays}d (Qty {l.quantity})</li>
                ))}
              </ul>
            ) : null}
          </Card>

          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Issued E-Prescriptions" className="px-0 pt-0" />
            {encounter.prescriptions.map((rx) => (
              <div key={rx.id} className="border border-line rounded-lg p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-teal">{rx.rxNo}</span>
                  <Badge tone={rx.isSigned ? "green" : "amber"}>{rx.status}</Badge>
                </div>
                {rx.allergyWarnings.map((w, idx) => (
                  <div key={idx} className="text-[12px] text-red-700 font-medium">⚠ {w}</div>
                ))}
                <ul className="text-[13px] list-disc pl-5">
                  {rx.lines.map((l) => (
                    <li key={l.id}>{l.medicineName} · {l.dosage} · {l.frequency} · {l.durationDays}d (Qty {l.quantity})</li>
                  ))}
                </ul>
              </div>
            ))}
          </Card>
        </div>
      ) : null}

      {tab === "orders" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Laboratory Orders" className="px-0 pt-0" />
            {canWrite ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Input placeholder="Code (CBC)" value={lab.testCode} onChange={(e) => setLab({ ...lab, testCode: e.target.value })} />
                <Input placeholder="Test Name *" value={lab.testName} onChange={(e) => setLab({ ...lab, testName: e.target.value })} />
                <div className="flex gap-2">
                  <Select value={lab.priority} onChange={(e) => setLab({ ...lab, priority: e.target.value })}>
                    <option value="routine">Routine</option>
                    <option value="urgent">Urgent</option>
                    <option value="stat">STAT</option>
                  </Select>
                  <Button
                    variant="primary"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await createLabOrderAction({ ...lab, encounterId: encounter.id, hospitalId: encounter.hospitalId }, encounter.id);
                        if (toastR(r)) router.refresh();
                      })
                    }
                  >
                    <FlaskConical size={14} /> Order
                  </Button>
                </div>
              </div>
            ) : null}
            {encounter.labOrders.map((o) => (
              <div key={o.id} className="border border-line rounded-lg p-2.5 flex items-center justify-between text-[13px]">
                <div><span className="font-mono text-teal mr-2">{o.orderNo}</span>{o.testName} ({o.testCode})</div>
                <Badge tone={o.priority === "stat" ? "red" : "blue"}>{o.priority} · {o.status}</Badge>
              </div>
            ))}
          </Card>

          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Radiology Orders" className="px-0 pt-0" />
            {canWrite ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Select value={rad.modality} onChange={(e) => setRad({ ...rad, modality: e.target.value })}>
                  <option value="xray">X-Ray</option>
                  <option value="ct">CT</option>
                  <option value="mri">MRI</option>
                  <option value="usg">Ultrasound</option>
                  <option value="echo">Echo</option>
                </Select>
                <Input placeholder="Study Name *" value={rad.studyName} onChange={(e) => setRad({ ...rad, studyName: e.target.value })} />
                <Button
                  variant="primary"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await createRadiologyOrderAction({ ...rad, encounterId: encounter.id, hospitalId: encounter.hospitalId }, encounter.id);
                      if (toastR(r)) router.refresh();
                    })
                  }
                >
                  <ScanLine size={14} /> Order
                </Button>
              </div>
            ) : null}
            {encounter.radiologyOrders.map((o) => (
              <div key={o.id} className="border border-line rounded-lg p-2.5 flex items-center justify-between text-[13px]">
                <div><span className="font-mono text-teal mr-2">{o.orderNo}</span>{o.modality.toUpperCase()} · {o.studyName}</div>
                <Badge tone="blue">{o.priority} · {o.status}</Badge>
              </div>
            ))}
          </Card>
        </div>
      ) : null}

      {tab === "referral" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Referrals" className="px-0 pt-0" />
            {canWrite ? (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <Select value={ref.referralType} onChange={(e) => setRef({ ...ref, referralType: e.target.value })}>
                    <option value="internal">Internal Referral</option>
                    <option value="external">External Referral</option>
                  </Select>
                  <Select value={ref.priority} onChange={(e) => setRef({ ...ref, priority: e.target.value })}>
                    <option value="routine">Routine</option>
                    <option value="urgent">Urgent</option>
                    <option value="emergency">Emergency</option>
                  </Select>
                  {ref.referralType === "internal" ? (
                    <>
                      <Select value={ref.toHospitalId} onChange={(e) => setRef({ ...ref, toHospitalId: e.target.value })}>
                        {hospitals.map((h) => <option key={h.id} value={h.id}>{h.code} · {h.name}</option>)}
                      </Select>
                      <Select value={ref.toDepartmentId} onChange={(e) => setRef({ ...ref, toDepartmentId: e.target.value })}>
                        {departments.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}
                      </Select>
                      <Select className="col-span-2" value={ref.toDoctorId} onChange={(e) => setRef({ ...ref, toDoctorId: e.target.value })}>
                        <option value="">Any consultant in department</option>
                        {doctors.map((d) => <option key={d.id} value={d.id}>Dr {d.fullName} ({d.specialization})</option>)}
                      </Select>
                    </>
                  ) : (
                    <Input className="col-span-2" placeholder="External Hospital / Specialist" value={ref.externalFacility} onChange={(e) => setRef({ ...ref, externalFacility: e.target.value })} />
                  )}
                </div>
                <Input placeholder="Referral reason *" value={ref.reason} onChange={(e) => setRef({ ...ref, reason: e.target.value })} />
                <Button
                  variant="primary"
                  disabled={pending || !ref.reason.trim()}
                  onClick={() =>
                    start(async () => {
                      const r = await createReferralAction({ ...ref, toDoctorId: ref.toDoctorId || null, encounterId: encounter.id, hospitalId: encounter.hospitalId }, encounter.id);
                      if (toastR(r)) {
                        setRef({ ...ref, reason: "" });
                        router.refresh();
                      }
                    })
                  }
                >
                  <Send size={14} /> Create Referral
                </Button>
              </div>
            ) : null}
            {encounter.referrals.map((r) => (
              <div key={r.id} className="border border-line rounded-lg p-2.5 text-[13px]">
                <div className="font-semibold">{r.referralType.toUpperCase()} ({r.priority}) → {r.toDepartment?.name ?? r.externalFacility ?? "Specialist"}</div>
                <div className="text-muted">{r.reason}</div>
              </div>
            ))}
          </Card>

          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Follow-Up & Digital Signature" sub="Locks clinical notes, sends prescriptions to pharmacy, and completes the OPD visit." className="px-0 pt-0" />
            {isEncounterSigned ? (
              <div className="rounded-lg border border-green-300 bg-green-50 p-3 text-[13px] text-green-950 space-y-1">
                <div className="font-semibold">Digitally Signed by {encounter.signedByName}</div>
                <div className="font-mono text-[11.5px]">SHA-256: {encounter.signatureHash}</div>
                {encounter.followUpDate ? <div>Follow-up: {new Date(encounter.followUpDate).toISOString().slice(0, 10)}</div> : null}
              </div>
            ) : canSign ? (
              <>
                <Field label="Recommended Follow-Up Date"><Input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} /></Field>
                <Field label="Follow-Up Instructions"><Input value={followUpNotes} onChange={(e) => setFollowUpNotes(e.target.value)} placeholder="Review with lab reports after 5 days" /></Field>
                <Button
                  variant="primary"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await signEncounterAction(
                        { encounterId: encounter.id, hospitalId: encounter.hospitalId, followUpDate, followUpNotes },
                        encounter.id,
                      );
                      if (toastR(r)) router.refresh();
                    })
                  }
                >
                  <FileCheck2 size={15} /> Digitally Sign & Complete Consultation
                </Button>
              </>
            ) : null}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
