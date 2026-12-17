"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, Pencil, Plus, ShieldAlert, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHead } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast, useToast } from "@/components/ui/toast";
import {
  ALLERGY_SEVERITIES,
  ALLERGY_TYPES,
  BLOOD_GROUPS,
  CONSENT_TYPES,
  FAMILY_ACCESS_LEVELS,
  GENDERS,
  HISTORY_TYPES,
} from "@/domain/hms/patient/contracts";
import {
  addAllergyAction,
  addHistoryAction,
  amendHistoryAction,
  deactivateAllergyAction,
  grantConsentAction,
  grantFamilyAccessAction,
  revokeConsentAction,
  revokeFamilyAccessAction,
  signHistoryAction,
  updatePatientAction,
} from "../../actions";

type ChartPatient = {
  id: string;
  uhid: string;
  qrToken: string;
  firstName: string;
  middleName: string | null;
  lastName: string | null;
  fullName: string;
  dob: Date | string | null;
  gender: string;
  bloodGroup: string;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  abhaNumber: string | null;
  abhaAddress: string | null;
  patientCategory: string;
  employeeHealthId: string | null;
  employeeNumber: string | null;
  sponsorName: string | null;
  status: string;
  version: number;
  registeredHospitalId: string;
  registeredHospital: { id: string; code: string; name: string };
  mergedInto: { id: string; uhid: string; fullName: string } | null;
  allergies: {
    id: string;
    allergenType: string;
    allergenName: string;
    reaction: string | null;
    severity: string;
    verificationStatus: string;
    recordedByName: string;
    recordedAt: Date | string;
  }[];
  medicalHistories: {
    id: string;
    entryType: string;
    title: string;
    icdCode: string | null;
    status: string;
    notes: string | null;
    version: number;
    supersedesId: string | null;
    recordedByName: string;
    recordedAt: Date | string;
    isSigned: boolean;
    signedByName: string | null;
    signedAt: Date | string | null;
  }[];
  consents: {
    id: string;
    consentType: string;
    status: string;
    grantedByName: string;
    relationship: string;
    purpose: string;
    grantedAt: Date | string;
    revokedReason: string | null;
  }[];
  familyAccesses: {
    id: string;
    guardianName: string;
    guardianPhone: string;
    relationship: string;
    accessLevel: string;
  }[];
  documents: {
    id: string;
    category: string;
    title: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: Date | string;
  }[];
};

type AccessLogRow = {
  id: string;
  at: Date | string;
  userName: string;
  accessType: string;
  resource: string;
  reason: string | null;
  hospital: { code: string; name: string };
};

export function PatientChartView({
  patient,
  accessVia,
  qrDataUrl,
  accessHistory,
  canEdit,
  canWriteEhr,
  canSignEhr,
  canConsent,
}: {
  patient: ChartPatient;
  accessVia: string;
  qrDataUrl: string;
  accessHistory: AccessLogRow[];
  canEdit: boolean;
  canWriteEhr: boolean;
  canSignEhr: boolean;
  canConsent: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"clinical" | "consents" | "documents" | "access">("clinical");
  const [editOpen, setEditOpen] = useState(false);
  const [amendTarget, setAmendTarget] = useState<ChartPatient["medicalHistories"][number] | null>(null);

  const [demo, setDemo] = useState({
    firstName: patient.firstName,
    lastName: patient.lastName ?? "",
    gender: patient.gender,
    bloodGroup: patient.bloodGroup,
    phone: patient.phone ?? "",
    city: patient.city ?? "",
    state: patient.state ?? "",
    abhaNumber: patient.abhaNumber ?? "",
    abhaAddress: patient.abhaAddress ?? "",
  });

  const [allergy, setAllergy] = useState({
    allergenType: "drug",
    allergenName: "",
    reaction: "",
    severity: "moderate",
  });

  const [history, setHistory] = useState({
    entryType: "chronic_condition",
    title: "",
    icdCode: "",
    status: "active",
    notes: "",
  });

  const [amendForm, setAmendForm] = useState({
    title: "",
    icdCode: "",
    status: "active",
    notes: "",
    amendmentReason: "",
  });

  const [consent, setConsent] = useState({
    consentType: "general_treatment",
    grantedByName: patient.fullName,
    relationship: "self",
    purpose: "Clinical consultation, diagnostics, and hospital treatment",
  });

  const [family, setFamily] = useState({
    guardianName: "",
    guardianPhone: "",
    relationship: "spouse",
    accessLevel: "view_reports",
  });

  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState("external_record");
  const [docFile, setDocFile] = useState<File | null>(null);

  const uploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return toast("Choose a PDF or image file.", "amber");
    const fd = new FormData();
    fd.set("file", docFile);
    fd.set("hospitalId", patient.registeredHospitalId);
    fd.set("category", docCategory);
    fd.set("title", docTitle || docFile.name);
    const res = await fetch(`/api/hms/v1/patients/${patient.id}/documents`, { method: "POST", body: fd });
    const body = await res.json().catch(() => null);
    if (!res.ok) return toast(body?.error ?? "Upload failed.", "red");
    toast("Document attached to patient chart.", "green");
    setDocFile(null);
    setDocTitle("");
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      {accessVia === "break_glass" ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] text-amber-950 flex items-center gap-2">
          <ShieldAlert size={16} />
          <span><strong>Break-Glass Session Active:</strong> All actions on this patient chart are logged for compliance review.</span>
        </div>
      ) : null}

      {patient.mergedInto ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-900">
          This record was merged into <strong>{patient.mergedInto.fullName}</strong> ({patient.mergedInto.uhid}).
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <Card className="lg:col-span-3 p-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-[15px] font-bold text-teal">{patient.uhid}</span>
                <Badge tone={patient.status === "active" ? "green" : "red"}>{patient.status}</Badge>
                <Badge tone="blue">{patient.patientCategory}</Badge>
                <Badge tone="purple">Blood: {patient.bloodGroup}</Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2 mt-3 text-[13px]">
                <div><span className="text-faint block text-[11.5px]">Gender</span>{patient.gender}</div>
                <div><span className="text-faint block text-[11.5px]">Phone</span>{patient.phone ?? "—"}</div>
                <div><span className="text-faint block text-[11.5px]">ABHA · self-reported</span>{patient.abhaNumber ? "•••• " + patient.abhaNumber.slice(-4) : "—"}</div>
                <div><span className="text-faint block text-[11.5px]">Employee Health ID</span>{patient.employeeHealthId ?? "—"}</div>
                <div><span className="text-faint block text-[11.5px]">DOB</span>{patient.dob ? new Date(patient.dob).toISOString().slice(0, 10) : "—"}</div>
                <div className="col-span-2"><span className="text-faint block text-[11.5px]">City / State</span>{[patient.city, patient.state].filter(Boolean).join(", ") || "—"}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <a
                href={`/api/hms/v1/fhir/r4/patient/${patient.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-line bg-white text-[12.5px] font-medium text-ink no-underline hover:bg-page"
              >
                <FileText size={13} /> FHIR R4 Export
              </a>
              {canEdit && patient.status !== "merged" ? (
                <Button size="sm" onClick={() => setEditOpen(true)}><Pencil size={14} /> Edit Demographics</Button>
              ) : null}
            </div>
          </div>
        </Card>

        <Card className="p-4 flex flex-col items-center justify-center text-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrDataUrl} alt={`QR ID for ${patient.uhid}`} className="size-28 rounded border border-line" />
          <div className="text-[12px] font-mono font-semibold">{patient.uhid}</div>
          <div className="text-[11px] text-faint">QR Patient Identity Card</div>
        </Card>
      </div>

      <Segmented
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        className="self-start bg-[#EEF0F2]"
        options={[
          { value: "clinical", label: `Allergies (${patient.allergies.length}) & History (${patient.medicalHistories.length})` },
          { value: "consents", label: `Consents (${patient.consents.length}) & Family` },
          { value: "documents", label: `Documents (${patient.documents.length})` },
          { value: "access", label: `Access History (${accessHistory.length})` },
        ]}
      />

      {tab === "clinical" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Allergy Records" sub="Critical safety flags displayed across OPD, IPD, and Pharmacy" className="px-0 pt-0" />
            {canWriteEhr ? (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <Select value={allergy.allergenType} onChange={(e) => setAllergy({ ...allergy, allergenType: e.target.value })}>
                  {ALLERGY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </Select>
                <Input placeholder="Allergen (e.g. Penicillin)" value={allergy.allergenName} onChange={(e) => setAllergy({ ...allergy, allergenName: e.target.value })} />
                <Select value={allergy.severity} onChange={(e) => setAllergy({ ...allergy, severity: e.target.value })}>
                  {ALLERGY_SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
                </Select>
                <Button
                  variant="primary"
                  disabled={pending || !allergy.allergenName.trim()}
                  onClick={() =>
                    start(async () => {
                      const r = await addAllergyAction({ ...allergy, patientId: patient.id, hospitalId: patient.registeredHospitalId }, patient.id);
                      if (toastR(r)) {
                        setAllergy({ ...allergy, allergenName: "", reaction: "" });
                        router.refresh();
                      }
                    })
                  }
                >
                  <Plus size={14} /> Add
                </Button>
              </div>
            ) : null}
            <div className="flex flex-col gap-2">
              {patient.allergies.length === 0 ? (
                <div className="text-[13px] text-faint py-4">No active allergies recorded.</div>
              ) : (
                patient.allergies.map((a) => (
                  <div key={a.id} className="border border-line rounded-lg p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[13.5px]">
                        {a.allergenName} <Badge tone={a.severity === "severe" || a.severity === "life_threatening" ? "red" : "amber"}>{a.severity}</Badge>
                      </div>
                      <div className="text-[12px] text-muted">{a.allergenType} · Recorded by {a.recordedByName}</div>
                    </div>
                    {canWriteEhr ? (
                      <Button
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          start(async () => {
                            const r = await deactivateAllergyAction(a.id, patient.registeredHospitalId, "Refuted on clinical review", patient.id);
                            if (toastR(r)) router.refresh();
                          })
                        }
                      >
                        Deactivate
                      </Button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Versioned Medical History" sub="Signed entries are immutable; edits create a new version." className="px-0 pt-0" />
            {canWriteEhr ? (
              <div className="flex flex-col gap-2 border-b border-line-soft pb-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Select value={history.entryType} onChange={(e) => setHistory({ ...history, entryType: e.target.value })}>
                    {HISTORY_TYPES.map((t) => <option key={t} value={t}>{t.replace("_", " ")}</option>)}
                  </Select>
                  <Input placeholder="Condition / Surgery / Note title *" value={history.title} onChange={(e) => setHistory({ ...history, title: e.target.value })} />
                  <Input placeholder="ICD-10 (optional)" value={history.icdCode} onChange={(e) => setHistory({ ...history, icdCode: e.target.value })} />
                </div>
                <div className="flex gap-2">
                  <Input placeholder="Clinical notes" value={history.notes} onChange={(e) => setHistory({ ...history, notes: e.target.value })} />
                  <Button
                    variant="primary"
                    disabled={pending || !history.title.trim()}
                    onClick={() =>
                      start(async () => {
                        const r = await addHistoryAction({ ...history, patientId: patient.id, hospitalId: patient.registeredHospitalId }, patient.id);
                        if (toastR(r)) {
                          setHistory({ ...history, title: "", icdCode: "", notes: "" });
                          router.refresh();
                        }
                      })
                    }
                  >
                    Record
                  </Button>
                </div>
              </div>
            ) : null}
            <div className="flex flex-col gap-2">
              {patient.medicalHistories.length === 0 ? (
                <div className="text-[13px] text-faint py-4">No medical history entries recorded.</div>
              ) : (
                patient.medicalHistories.map((h) => (
                  <div key={h.id} className="border border-line rounded-lg p-3 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="font-semibold text-[13.5px]">
                        {h.title} {h.icdCode ? <span className="font-mono text-[12px] text-muted">({h.icdCode})</span> : null}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge tone="gray">v{h.version}</Badge>
                        <Badge tone={h.isSigned ? "green" : "amber"}>{h.isSigned ? "Signed" : "Draft"}</Badge>
                      </div>
                    </div>
                    {h.notes ? <div className="text-[12.5px] text-ink-2 whitespace-pre-wrap">{h.notes}</div> : null}
                    <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted mt-1">
                      <span>{h.entryType.replace("_", " ")} · By {h.recordedByName}{h.signedByName ? ` · Signed by ${h.signedByName}` : ""}</span>
                      <div className="flex gap-1.5">
                        {canSignEhr && !h.isSigned ? (
                          <Button
                            size="sm"
                            variant="soft"
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                const r = await signHistoryAction(h.id, patient.registeredHospitalId, patient.id);
                                if (toastR(r)) router.refresh();
                              })
                            }
                          >
                            <CheckCircle2 size={13} /> Sign
                          </Button>
                        ) : null}
                        {canSignEhr && h.isSigned ? (
                          <Button
                            size="sm"
                            onClick={() => {
                              setAmendTarget(h);
                              setAmendForm({
                                title: h.title,
                                icdCode: h.icdCode ?? "",
                                status: h.status,
                                notes: h.notes ?? "",
                                amendmentReason: "",
                              });
                            }}
                          >
                            Amend (v{h.version + 1})
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "consents" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Patient Consents" className="px-0 pt-0" />
            {canConsent ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-b border-line-soft pb-3">
                <Select value={consent.consentType} onChange={(e) => setConsent({ ...consent, consentType: e.target.value })}>
                  {CONSENT_TYPES.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
                </Select>
                <Input value={consent.grantedByName} onChange={(e) => setConsent({ ...consent, grantedByName: e.target.value })} placeholder="Granted by name" />
                <Input className="sm:col-span-2" value={consent.purpose} onChange={(e) => setConsent({ ...consent, purpose: e.target.value })} placeholder="Consent purpose" />
                <div className="sm:col-span-2 flex justify-end">
                  <Button
                    variant="primary"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await grantConsentAction({ ...consent, patientId: patient.id, hospitalId: patient.registeredHospitalId }, patient.id);
                        if (toastR(r)) router.refresh();
                      })
                    }
                  >
                    Record Consent
                  </Button>
                </div>
              </div>
            ) : null}
            {patient.consents.map((c) => (
              <div key={c.id} className="border border-line rounded-lg p-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[13px]">{c.consentType.replace(/_/g, " ")} <Badge tone={c.status === "granted" ? "green" : "red"}>{c.status}</Badge></div>
                  <div className="text-[12px] text-muted">{c.purpose} · By {c.grantedByName} ({c.relationship})</div>
                </div>
                {canConsent && c.status === "granted" ? (
                  <Button
                    size="sm"
                    variant="danger-outline"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await revokeConsentAction({ consentId: c.id, hospitalId: patient.registeredHospitalId, revokedReason: "Revoked at patient request" }, patient.id);
                        if (toastR(r)) router.refresh();
                      })
                    }
                  >
                    Revoke
                  </Button>
                ) : null}
              </div>
            ))}
          </Card>

          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Family / Proxy Access" className="px-0 pt-0" />
            {canConsent ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-b border-line-soft pb-3">
                <Input placeholder="Guardian / Family member name" value={family.guardianName} onChange={(e) => setFamily({ ...family, guardianName: e.target.value })} />
                <Input placeholder="Phone (10 digits)" value={family.guardianPhone} onChange={(e) => setFamily({ ...family, guardianPhone: e.target.value })} />
                <Input placeholder="Relationship (e.g. spouse)" value={family.relationship} onChange={(e) => setFamily({ ...family, relationship: e.target.value })} />
                <Select value={family.accessLevel} onChange={(e) => setFamily({ ...family, accessLevel: e.target.value })}>
                  {FAMILY_ACCESS_LEVELS.map((l) => <option key={l} value={l}>{l.replace("_", " ")}</option>)}
                </Select>
                <div className="sm:col-span-2 flex justify-end">
                  <Button
                    variant="primary"
                    disabled={pending || !family.guardianName || !family.guardianPhone}
                    onClick={() =>
                      start(async () => {
                        const r = await grantFamilyAccessAction({ ...family, patientId: patient.id, hospitalId: patient.registeredHospitalId }, patient.id);
                        if (toastR(r)) {
                          setFamily({ ...family, guardianName: "", guardianPhone: "" });
                          router.refresh();
                        }
                      })
                    }
                  >
                    Grant Family Access
                  </Button>
                </div>
              </div>
            ) : null}
            {patient.familyAccesses.map((f) => (
              <div key={f.id} className="border border-line rounded-lg p-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[13px]">{f.guardianName} ({f.relationship})</div>
                  <div className="text-[12px] text-muted">{f.guardianPhone} · <Badge tone="teal">{f.accessLevel}</Badge></div>
                </div>
                {canConsent ? (
                  <Button
                    size="sm"
                    variant="danger-outline"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await revokeFamilyAccessAction(f.id, patient.registeredHospitalId, patient.id);
                        if (toastR(r)) router.refresh();
                      })
                    }
                  >
                    Revoke
                  </Button>
                ) : null}
              </div>
            ))}
          </Card>
        </div>
      ) : null}

      {tab === "documents" ? (
        <Card className="p-4 flex flex-col gap-3">
          <CardHead title="Patient Photographs & Clinical Documents" className="px-0 pt-0" />
          {canEdit ? (
            <form onSubmit={uploadDocument} className="flex gap-2 items-center flex-wrap border-b border-line-soft pb-3">
              <Select className="w-44" value={docCategory} onChange={(e) => setDocCategory(e.target.value)}>
                <option value="external_record">External Record</option>
                <option value="id_proof">ID Proof</option>
                <option value="consent_form">Signed Consent</option>
                <option value="referral_letter">Referral Letter</option>
                <option value="medical_report">Medical Report</option>
                <option value="photo">Patient Photo</option>
              </Select>
              <Input className="w-56" placeholder="Document title" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} />
              <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setDocFile(e.target.files?.[0] ?? null)} className="text-[13px]" />
              <Button type="submit" variant="primary"><Upload size={14} /> Upload</Button>
            </form>
          ) : null}
          <div className="flex flex-col gap-2">
            {patient.documents.map((d) => (
              <div key={d.id} className="border border-line rounded-lg p-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText size={16} className="text-teal" />
                  <div>
                    <div className="font-medium text-[13.5px]">{d.title}</div>
                    <div className="text-[12px] text-muted">{d.category} · {(d.sizeBytes / 1024).toFixed(1)} KB</div>
                  </div>
                </div>
                <a
                  href={`/api/hms/v1/patients/${patient.id}/documents?docId=${d.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[13px] font-medium text-teal no-underline hover:underline"
                >
                  Open Document →
                </a>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {tab === "access" ? (
        <Card>
          <CardHead title="Patient Record Access History" sub="Immutable PostgreSQL trigger-protected access log." />
          <div className="overflow-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="bg-subtle text-left text-muted border-b border-line">
                  <th className="px-3.5 py-2">When</th>
                  <th className="px-3.5 py-2">User</th>
                  <th className="px-3.5 py-2">Access</th>
                  <th className="px-3.5 py-2">Resource</th>
                  <th className="px-3.5 py-2">Hospital</th>
                  <th className="px-3.5 py-2">Reason</th>
                </tr>
              </thead>
              <tbody>
                {accessHistory.map((a) => (
                  <tr key={a.id} className="border-b border-row">
                    <td className="px-3.5 py-2 whitespace-nowrap text-[12px] text-muted">{new Date(a.at).toLocaleString()}</td>
                    <td className="px-3.5 py-2 font-medium">{a.userName}</td>
                    <td className="px-3.5 py-2"><Badge tone={a.accessType === "break_glass" ? "red" : "blue"}>{a.accessType}</Badge></td>
                    <td className="px-3.5 py-2 font-mono text-[12px]">{a.resource}</td>
                    <td className="px-3.5 py-2">{a.hospital.code}</td>
                    <td className="px-3.5 py-2 text-muted">{a.reason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {editOpen ? (
        <Modal
          open
          width={560}
          onClose={() => setEditOpen(false)}
          title="Edit Patient Demographics"
          footer={
            <>
              <Button onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await updatePatientAction(patient.id, patient.registeredHospitalId, { ...demo, version: patient.version });
                    if (toastR(r)) {
                      setEditOpen(false);
                      router.refresh();
                    }
                  })
                }
              >
                Save Changes
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="First Name *"><Input value={demo.firstName} onChange={(e) => setDemo({ ...demo, firstName: e.target.value })} /></Field>
            <Field label="Last Name"><Input value={demo.lastName} onChange={(e) => setDemo({ ...demo, lastName: e.target.value })} /></Field>
            <Field label="Gender">
              <Select value={demo.gender} onChange={(e) => setDemo({ ...demo, gender: e.target.value })}>
                {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
              </Select>
            </Field>
            <Field label="Blood Group">
              <Select value={demo.bloodGroup} onChange={(e) => setDemo({ ...demo, bloodGroup: e.target.value })}>
                {BLOOD_GROUPS.map((b) => <option key={b} value={b}>{b}</option>)}
              </Select>
            </Field>
            <Field label="Phone"><Input value={demo.phone} onChange={(e) => setDemo({ ...demo, phone: e.target.value })} /></Field>
            <Field label="ABHA address (self-reported)"><Input value={demo.abhaAddress} onChange={e => setDemo({ ...demo, abhaAddress: e.target.value })} /></Field>
            <Field label="ABHA number (self-reported)"><Input value={demo.abhaNumber} onChange={(e) => setDemo({ ...demo, abhaNumber: e.target.value })} /></Field>
            <Field label="City"><Input value={demo.city} onChange={(e) => setDemo({ ...demo, city: e.target.value })} /></Field>
            <Field label="State"><Input value={demo.state} onChange={(e) => setDemo({ ...demo, state: e.target.value })} /></Field>
          </div>
        </Modal>
      ) : null}

      {amendTarget ? (
        <Modal
          open
          width={520}
          onClose={() => setAmendTarget(null)}
          title={`Amend Signed Record (v${amendTarget.version} → v${amendTarget.version + 1})`}
          sub="The original signed entry stays preserved in full."
          footer={
            <>
              <Button onClick={() => setAmendTarget(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending || amendForm.amendmentReason.trim().length < 5}
                onClick={() =>
                  start(async () => {
                    const r = await amendHistoryAction(
                      { ...amendForm, historyId: amendTarget.id, hospitalId: patient.registeredHospitalId },
                      patient.id,
                    );
                    if (toastR(r)) {
                      setAmendTarget(null);
                      router.refresh();
                    }
                  })
                }
              >
                Create Amendment v{amendTarget.version + 1}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <Field label="Title *"><Input value={amendForm.title} onChange={(e) => setAmendForm({ ...amendForm, title: e.target.value })} /></Field>
            <Field label="ICD-10 Code"><Input value={amendForm.icdCode} onChange={(e) => setAmendForm({ ...amendForm, icdCode: e.target.value })} /></Field>
            <Field label="Clinical Notes"><Textarea value={amendForm.notes} onChange={(e) => setAmendForm({ ...amendForm, notes: e.target.value })} /></Field>
            <Field label="Mandatory Amendment Reason *">
              <Input
                value={amendForm.amendmentReason}
                onChange={(e) => setAmendForm({ ...amendForm, amendmentReason: e.target.value })}
                placeholder="Clarified onset year and updated medication details"
              />
            </Field>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
