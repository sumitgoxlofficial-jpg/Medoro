"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Droplet, Plus, ScanLine, Scissors } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { BLOOD_COMPONENTS, BLOOD_GROUPS, REACTION_SEVERITIES } from "@/domain/hms/clinical-ops/contracts";
import {
  collectBloodUnitAction,
  createOtRoomAction,
  createRisOrderAction,
  issueBloodUnitAction,
  recordTransfusionReactionAction,
  registerDonorAction,
  reportRisStudyAction,
  scheduleOtAction,
  screenBloodUnitAction,
  updateOtProgressAction,
} from "../actions";

export function ClinicalOpsView({
  hospitals,
  activeHospitalId,
  studies,
  otRooms,
  otSchedules,
  donors,
  bloodUnits,
  bloodIssues,
  doctors,
  patients,
  canRisVerify,
  canOt,
  canBloodBank,
}: {
  hospitals: { id: string; code: string; name: string }[];
  activeHospitalId: string | null;
  studies: {
    id: string;
    accessionNo: string;
    studyUid: string;
    modality: string;
    status: string;
    impression: string | null;
    patient: { uhid: string; fullName: string };
    radiologyOrder: { studyName: string; priority: string };
  }[];
  otRooms: { id: string; code: string; name: string; specialty: string | null; status: string }[];
  otSchedules: {
    id: string;
    otNo: string;
    procedureName: string;
    priority: string;
    status: string;
    whoChecklistCompleted: boolean;
    otRoom: { code: string; name: string };
    patient: { uhid: string; fullName: string };
    surgeon: { fullName: string };
  }[];
  donors: { id: string; donorNo: string; fullName: string; bloodGroup: string; totalDonations: number }[];
  bloodUnits: { id: string; unitNo: string; bloodGroup: string; component: string; volumeMl: number; screeningStatus: string; status: string }[];
  bloodIssues: { id: string; requestNo: string; compatibility: string; patient: { uhid: string; fullName: string }; unit: { unitNo: string; bloodGroup: string; component: string } }[];
  doctors: { id: string; fullName: string; specialization: string }[];
  patients: { id: string; uhid: string; fullName: string; bloodGroup: string }[];
  canRisVerify: boolean;
  canOt: boolean;
  canBloodBank: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"ris" | "ot" | "blood">("ris");

  const [risModal, setRisModal] = useState(false);
  const [risForm, setRisForm] = useState({ patientId: patients[0]?.id ?? "", modality: "xray", studyName: "Chest PA View", priority: "routine" });
  const [reportModal, setReportModal] = useState<string | null>(null);
  const [reportForm, setReportForm] = useState({ findings: "", impression: "", verify: true });

  const [otModal, setOtModal] = useState(false);
  const [otRoomCode, setOtRoomCode] = useState("");
  const [otRoomName, setOtRoomName] = useState("");
  const [otForm, setOtForm] = useState(() => ({
    otRoomId: otRooms[0]?.id ?? "",
    patientId: patients[0]?.id ?? "",
    surgeonId: doctors[0]?.id ?? "",
    procedureName: "",
    scheduledStart: "",
    scheduledEnd: "",
  }));

  const [donorModal, setDonorModal] = useState(false);
  const [donorForm, setDonorForm] = useState({ fullName: "", bloodGroup: "O+", gender: "male", phone: "" });
  const [collectModal, setCollectModal] = useState(false);
  const [collectForm, setCollectForm] = useState({ donorId: donors[0]?.id ?? "", bloodGroup: "O+", component: "prbc", volumeMl: 350 });
  const [screenModal, setScreenModal] = useState<string | null>(null);
  const [screenForm, setScreenForm] = useState({
    hivStatus: "negative",
    hbvStatus: "negative",
    hcvStatus: "negative",
    syphilisStatus: "negative",
    malariaStatus: "negative",
  });
  const [otCompleteModal, setOtCompleteModal] = useState<string | null>(null);
  const [otCompleteForm, setOtCompleteForm] = useState({
    anaesthesiaType: "general",
    anaesthesiaNotes: "",
    implantsUsed: "",
    postOpNotes: "",
    recoveryScore: "9",
  });
  const [reactionModal, setReactionModal] = useState<string | null>(null);
  const [reactionForm, setReactionForm] = useState({
    vitalsBefore: "",
    vitalsAfter: "",
    reactionSeverity: "none",
    symptoms: "",
    actionTaken: "",
  });
  const [issueModal, setIssueModal] = useState<string | null>(null);
  const [issuePatientId, setIssuePatientId] = useState(patients[0]?.id ?? "");

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {hospitals.length > 0 && (
          <Select value={activeHospitalId ?? ""} onChange={(e) => router.push(`/hms/clinical-ops?hospitalId=${encodeURIComponent(e.target.value)}`)} className="w-64">
            {hospitals.map((h) => <option key={h.id} value={h.id}>{h.code} · {h.name}</option>)}
          </Select>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setRisModal(true)}><ScanLine size={14} /> Order Imaging</Button>
          {canOt && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const now = new Date();
                const later = new Date(now.getTime() + 7200_000);
                setOtForm((p) => ({
                  ...p,
                  scheduledStart: p.scheduledStart || now.toISOString().slice(0, 16),
                  scheduledEnd: p.scheduledEnd || later.toISOString().slice(0, 16),
                }));
                setOtModal(true);
              }}
            >
              <Scissors size={14} /> Schedule OT
            </Button>
          )}
          {canBloodBank && (
            <>
              <Button size="sm" variant="outline" onClick={() => setDonorModal(true)}><Plus size={14} /> Donor</Button>
              <Button size="sm" variant="primary" onClick={() => setCollectModal(true)}><Droplet size={14} /> Collect Unit</Button>
            </>
          )}
        </div>
      </div>

      <Segmented
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        options={[
          { value: "ris", label: `Radiology RIS/PACS (${studies.length})` },
          { value: "ot", label: `Operation Theatre (${otSchedules.length})` },
          { value: "blood", label: `Blood Bank (${bloodUnits.length})` },
        ]}
      />

      {tab === "ris" && (
        <Card className="p-4">
          <CardHead title="Radiology Studies & DICOM Accession Queue" />
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-2 pr-3">Accession</th>
                  <th className="py-2 pr-3">Modality / Study</th>
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">DICOM Study UID</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {studies.map((s) => (
                  <tr key={s.id} className="border-b border-line/60">
                    <td className="py-2 pr-3 font-mono font-medium">{s.accessionNo}</td>
                    <td className="py-2 pr-3">{s.modality.toUpperCase()} · {s.radiologyOrder.studyName}</td>
                    <td className="py-2 pr-3">{s.patient.fullName} ({s.patient.uhid})</td>
                    <td className="py-2 pr-3 font-mono text-[11.5px] text-mute">{s.studyUid}</td>
                    <td className="py-2 pr-3"><Badge tone={s.status === "verified" ? "green" : "amber"}>{s.status}</Badge></td>
                    <td className="py-2 flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/hms/clinical-ops/pacs/${s.id}`}
                        className="inline-flex items-center px-2.5 py-1 rounded-md border border-line text-[12px] font-medium hover:bg-subtle"
                      >
                        Open PACS
                      </Link>
                      {canRisVerify && s.status !== "verified" ? (
                        <Button size="sm" variant="soft" onClick={() => setReportModal(s.id)}>Report & Verify</Button>
                      ) : (
                        <span className="text-[12px] text-mute">{s.impression ?? "Verified"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "ot" && (
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <CardHead title="OT Suites" />
            <div className="flex flex-wrap gap-2 mt-2">
              {otRooms.map((r) => (
                <div key={r.id} className="px-3 py-2 rounded-lg border border-line bg-page flex items-center gap-2 text-[13px]">
                  <span className="font-mono font-bold">{r.code}</span>
                  <span>{r.name}</span>
                  <Badge tone={r.status === "available" ? "green" : "amber"}>{r.status}</Badge>
                </div>
              ))}
              {canOt && activeHospitalId && (
                <div className="flex items-center gap-2">
                  <Input className="w-24" placeholder="OT-01" value={otRoomCode} onChange={(e) => setOtRoomCode(e.target.value)} />
                  <Input className="w-44" placeholder="Modular Cardiac OT" value={otRoomName} onChange={(e) => setOtRoomName(e.target.value)} />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pending || !otRoomCode || !otRoomName}
                    onClick={() =>
                      start(async () => {
                        const r = await createOtRoomAction({ hospitalId: activeHospitalId, code: otRoomCode, name: otRoomName });
                        if (toastR(r) && r.ok) {
                          setOtRoomCode("");
                          setOtRoomName("");
                          router.refresh();
                        }
                      })
                    }
                  >
                    Add Suite
                  </Button>
                </div>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <CardHead title="OT Surgical Schedule & WHO Safety Checklist" />
            <div className="flex flex-col gap-2 mt-3">
              {otSchedules.map((s) => (
                <div key={s.id} className="p-3 rounded-lg border border-line flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold">{s.otNo}</span>
                      <Badge tone="teal">{s.otRoom.code}</Badge>
                      <Badge tone={s.status === "completed" ? "green" : "amber"}>{s.status}</Badge>
                      {s.whoChecklistCompleted && <Badge tone="green"><CheckCircle2 size={11} /> WHO Checklist</Badge>}
                    </div>
                    <div className="mt-1 font-medium">{s.procedureName} · {s.patient.fullName} ({s.patient.uhid}) · Surgeon: Dr. {s.surgeon.fullName}</div>
                  </div>
                  {canOt && activeHospitalId && s.status !== "completed" && (
                    <div className="flex gap-1.5">
                      {!s.whoChecklistCompleted && (
                        <Button
                          size="sm"
                          variant="soft"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const r = await updateOtProgressAction({
                                hospitalId: activeHospitalId,
                                scheduleId: s.id,
                                status: "preop_cleared",
                                whoChecklistCompleted: true,
                              });
                              if (toastR(r) && r.ok) router.refresh();
                            })
                          }
                        >
                          Sign WHO Checklist
                        </Button>
                      )}
                      {s.whoChecklistCompleted && s.status !== "in_ot" && (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const r = await updateOtProgressAction({ hospitalId: activeHospitalId, scheduleId: s.id, status: "in_ot" });
                              if (toastR(r) && r.ok) router.refresh();
                            })
                          }
                        >
                          Start Surgery
                        </Button>
                      )}
                      {s.status === "in_ot" && (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={pending}
                          onClick={() => {
                            setOtCompleteModal(s.id);
                            setOtCompleteForm({
                              anaesthesiaType: "general",
                              anaesthesiaNotes: "",
                              implantsUsed: "",
                              postOpNotes: "",
                              recoveryScore: "9",
                            });
                          }}
                        >
                          Complete Surgery
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "blood" && (
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <CardHead title="Blood Unit Inventory & Screening" />
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-line text-left text-mute">
                    <th className="py-2 pr-3">Unit #</th>
                    <th className="py-2 pr-3">Group / Component</th>
                    <th className="py-2 pr-3">Volume</th>
                    <th className="py-2 pr-3">Screening</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {bloodUnits.map((u) => (
                    <tr key={u.id} className="border-b border-line/60">
                      <td className="py-2 pr-3 font-mono font-medium">{u.unitNo}</td>
                      <td className="py-2 pr-3"><Badge tone="red">{u.bloodGroup}</Badge> {u.component.toUpperCase()}</td>
                      <td className="py-2 pr-3">{u.volumeMl} mL</td>
                      <td className="py-2 pr-3"><Badge tone={u.screeningStatus === "cleared" ? "green" : u.screeningStatus === "reactive" ? "red" : "amber"}>{u.screeningStatus}</Badge></td>
                      <td className="py-2 pr-3"><Badge tone="teal">{u.status}</Badge></td>
                      <td className="py-2 flex gap-1.5">
                        {canBloodBank && activeHospitalId && u.screeningStatus === "pending" && (
                          <Button
                            size="sm"
                            variant="soft"
                            disabled={pending}
                            onClick={() => {
                              setScreenModal(u.id);
                              setScreenForm({
                                hivStatus: "negative",
                                hbvStatus: "negative",
                                hcvStatus: "negative",
                                syphilisStatus: "negative",
                                malariaStatus: "negative",
                              });
                            }}
                          >
                            Record TTI Screening
                          </Button>
                        )}
                        {canBloodBank && u.status === "available" && (
                          <Button size="sm" variant="primary" onClick={() => setIssueModal(u.id)}>Crossmatch & Issue</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-4">
            <CardHead title={`Transfusion Issues (${bloodIssues.length})`} />
            <div className="flex flex-col gap-1.5 mt-2 text-[13px]">
              {bloodIssues.map((i) => (
                <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-line/50">
                  <span><strong>{i.requestNo}</strong> · {i.patient.fullName} ({i.patient.uhid})</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span>Unit {i.unit.unitNo} ({i.unit.bloodGroup} {i.unit.component}) · <Badge tone="green">{i.compatibility}</Badge></span>
                    {canBloodBank && activeHospitalId ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setReactionModal(i.id);
                          setReactionForm({ vitalsBefore: "", vitalsAfter: "", reactionSeverity: "none", symptoms: "", actionTaken: "" });
                        }}
                      >
                        Log Reaction
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      <Modal open={risModal} onClose={() => setRisModal(false)} title="Order Radiology Study (DICOM)">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await createRisOrderAction({ hospitalId: activeHospitalId, ...risForm });
              if (toastR(r) && r.ok) {
                setRisModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Patient">
            <Select value={risForm.patientId} onChange={(e) => setRisForm((p) => ({ ...p, patientId: e.target.value }))}>
              {patients.map((pt) => <option key={pt.id} value={pt.id}>{pt.uhid} · {pt.fullName}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Modality">
              <Select value={risForm.modality} onChange={(e) => setRisForm((p) => ({ ...p, modality: e.target.value }))}>
                <option value="xray">X-Ray</option><option value="ct">CT Scan</option><option value="mri">MRI</option><option value="usg">Ultrasound</option><option value="echo">Echo</option>
              </Select>
            </Field>
            <Field label="Priority">
              <Select value={risForm.priority} onChange={(e) => setRisForm((p) => ({ ...p, priority: e.target.value }))}>
                <option value="routine">Routine</option><option value="urgent">Urgent</option><option value="stat">STAT</option>
              </Select>
            </Field>
          </div>
          <Field label="Study Name"><Input required value={risForm.studyName} onChange={(e) => setRisForm((p) => ({ ...p, studyName: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRisModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Schedule Study</Button></div>
        </form>
      </Modal>

      <Modal open={Boolean(reportModal)} onClose={() => setReportModal(null)} title="Radiologist Reporting & Verification">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId || !reportModal) return;
            start(async () => {
              const r = await reportRisStudyAction({ hospitalId: activeHospitalId, studyId: reportModal, ...reportForm });
              if (toastR(r) && r.ok) {
                setReportModal(null);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Findings"><Textarea required rows={3} value={reportForm.findings} onChange={(e) => setReportForm((p) => ({ ...p, findings: e.target.value }))} /></Field>
          <Field label="Impression"><Textarea required rows={2} value={reportForm.impression} onChange={(e) => setReportForm((p) => ({ ...p, impression: e.target.value }))} /></Field>
          <Checkbox label="Digitally verify and release radiology report" checked={reportForm.verify} onChange={(e) => setReportForm((p) => ({ ...p, verify: e.target.checked }))} />
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setReportModal(null)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Save & Verify</Button></div>
        </form>
      </Modal>

      <Modal open={otModal} onClose={() => setOtModal(false)} title="Schedule OT Surgery">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await scheduleOtAction({ hospitalId: activeHospitalId, ...otForm });
              if (toastR(r) && r.ok) {
                setOtModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="OT Suite">
            <Select value={otForm.otRoomId} onChange={(e) => setOtForm((p) => ({ ...p, otRoomId: e.target.value }))}>
              {otRooms.map((r) => <option key={r.id} value={r.id}>{r.code} · {r.name}</option>)}
            </Select>
          </Field>
          <Field label="Patient">
            <Select value={otForm.patientId} onChange={(e) => setOtForm((p) => ({ ...p, patientId: e.target.value }))}>
              {patients.map((pt) => <option key={pt.id} value={pt.id}>{pt.uhid} · {pt.fullName}</option>)}
            </Select>
          </Field>
          <Field label="Surgeon">
            <Select value={otForm.surgeonId} onChange={(e) => setOtForm((p) => ({ ...p, surgeonId: e.target.value }))}>
              {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.fullName}</option>)}
            </Select>
          </Field>
          <Field label="Procedure Name"><Input required value={otForm.procedureName} onChange={(e) => setOtForm((p) => ({ ...p, procedureName: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOtModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Schedule OT</Button></div>
        </form>
      </Modal>

      <Modal open={donorModal} onClose={() => setDonorModal(false)} title="Register Blood Donor">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await registerDonorAction({ hospitalId: activeHospitalId, ...donorForm });
              if (toastR(r) && r.ok) {
                setDonorModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Full Name"><Input required value={donorForm.fullName} onChange={(e) => setDonorForm((p) => ({ ...p, fullName: e.target.value }))} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Blood Group">
              <Select value={donorForm.bloodGroup} onChange={(e) => setDonorForm((p) => ({ ...p, bloodGroup: e.target.value }))}>
                {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </Select>
            </Field>
            <Field label="Phone"><Input required value={donorForm.phone} onChange={(e) => setDonorForm((p) => ({ ...p, phone: e.target.value }))} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDonorModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Save Donor</Button></div>
        </form>
      </Modal>

      <Modal open={collectModal} onClose={() => setCollectModal(false)} title="Collect Blood Unit">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await collectBloodUnitAction({ hospitalId: activeHospitalId, ...collectForm, donorId: collectForm.donorId || null });
              if (toastR(r) && r.ok) {
                setCollectModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <Field label="Blood Group">
              <Select value={collectForm.bloodGroup} onChange={(e) => setCollectForm((p) => ({ ...p, bloodGroup: e.target.value }))}>
                {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </Select>
            </Field>
            <Field label="Component">
              <Select value={collectForm.component} onChange={(e) => setCollectForm((p) => ({ ...p, component: e.target.value }))}>
                {BLOOD_COMPONENTS.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setCollectModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Collect Unit</Button></div>
        </form>
      </Modal>

      <Modal open={Boolean(issueModal)} onClose={() => setIssueModal(null)} title="Crossmatch & Issue Blood Unit">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId || !issueModal) return;
            start(async () => {
              const r = await issueBloodUnitAction({ hospitalId: activeHospitalId, unitId: issueModal, patientId: issuePatientId });
              if (toastR(r) && r.ok) {
                setIssueModal(null);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Recipient Patient (ABO/Rh checked)">
            <Select value={issuePatientId} onChange={(e) => setIssuePatientId(e.target.value)}>
              {patients.map((pt) => <option key={pt.id} value={pt.id}>{pt.uhid} · {pt.fullName} ({pt.bloodGroup})</option>)}
            </Select>
          </Field>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setIssueModal(null)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Crossmatch & Issue</Button></div>
        </form>
      </Modal>

      <Modal open={Boolean(otCompleteModal)} onClose={() => setOtCompleteModal(null)} title="Complete Surgery & Anesthesia / Implants Record">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId || !otCompleteModal) return;
            start(async () => {
              const r = await updateOtProgressAction({
                hospitalId: activeHospitalId,
                scheduleId: otCompleteModal,
                status: "completed",
                anaesthesiaType: otCompleteForm.anaesthesiaType,
                anaesthesiaNotes: otCompleteForm.anaesthesiaNotes,
                implantsUsed: otCompleteForm.implantsUsed,
                postOpNotes: otCompleteForm.postOpNotes,
                recoveryScore: otCompleteForm.recoveryScore ? Number(otCompleteForm.recoveryScore) : null,
              });
              if (toastR(r) && r.ok) {
                setOtCompleteModal(null);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <Field label="Anaesthesia Type">
              <Select value={otCompleteForm.anaesthesiaType} onChange={(e) => setOtCompleteForm((p) => ({ ...p, anaesthesiaType: e.target.value }))}>
                <option value="general">General</option>
                <option value="spinal">Spinal</option>
                <option value="epidural">Epidural</option>
                <option value="regional">Regional</option>
                <option value="local">Local</option>
              </Select>
            </Field>
            <Field label="Aldrete Recovery Score (0-10)">
              <Input type="number" min={0} max={10} value={otCompleteForm.recoveryScore} onChange={(e) => setOtCompleteForm((p) => ({ ...p, recoveryScore: e.target.value }))} />
            </Field>
          </div>
          <Field label="Anaesthesia Notes"><Textarea rows={2} value={otCompleteForm.anaesthesiaNotes} onChange={(e) => setOtCompleteForm((p) => ({ ...p, anaesthesiaNotes: e.target.value }))} /></Field>
          <Field label="Implants / Prostheses / Consumable Batch Used"><Input value={otCompleteForm.implantsUsed} onChange={(e) => setOtCompleteForm((p) => ({ ...p, implantsUsed: e.target.value }))} /></Field>
          <Field label="Post-Op Transfer Notes *"><Textarea required rows={2} value={otCompleteForm.postOpNotes} onChange={(e) => setOtCompleteForm((p) => ({ ...p, postOpNotes: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOtCompleteModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Finalize OT Record</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(screenModal)} onClose={() => setScreenModal(null)} title="Blood Unit TTI Screening (HIV / HBV / HCV / Syphilis / Malaria)">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId || !screenModal) return;
            start(async () => {
              const r = await screenBloodUnitAction({ hospitalId: activeHospitalId, unitId: screenModal, ...screenForm });
              if (toastR(r) && r.ok) {
                setScreenModal(null);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          {(["hivStatus", "hbvStatus", "hcvStatus", "syphilisStatus", "malariaStatus"] as const).map((k) => (
            <Field key={k} label={k.replace("Status", "").toUpperCase()}>
              <Select value={screenForm[k]} onChange={(e) => setScreenForm((p) => ({ ...p, [k]: e.target.value }))}>
                <option value="negative">Negative (Safe)</option>
                <option value="reactive">Reactive (Auto-Discard Unit)</option>
              </Select>
            </Field>
          ))}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setScreenModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Save Screening Result</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(reactionModal)} onClose={() => setReactionModal(null)} title="Record Haemovigilance / Transfusion Reaction">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId || !reactionModal) return;
            start(async () => {
              const r = await recordTransfusionReactionAction({
                hospitalId: activeHospitalId,
                issueId: reactionModal,
                ...reactionForm,
              });
              if (toastR(r) && r.ok) {
                setReactionModal(null);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Reaction Severity">
            <Select value={reactionForm.reactionSeverity} onChange={(e) => setReactionForm((p) => ({ ...p, reactionSeverity: e.target.value }))}>
              {REACTION_SEVERITIES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Vitals Before"><Input value={reactionForm.vitalsBefore} onChange={(e) => setReactionForm((p) => ({ ...p, vitalsBefore: e.target.value }))} placeholder="BP 120/80, HR 78" /></Field>
            <Field label="Vitals After"><Input value={reactionForm.vitalsAfter} onChange={(e) => setReactionForm((p) => ({ ...p, vitalsAfter: e.target.value }))} placeholder="BP 118/76, HR 82" /></Field>
          </div>
          <Field label="Observed Symptoms"><Input value={reactionForm.symptoms} onChange={(e) => setReactionForm((p) => ({ ...p, symptoms: e.target.value }))} /></Field>
          <Field label="Clinical Action Taken *"><Textarea required rows={2} value={reactionForm.actionTaken} onChange={(e) => setReactionForm((p) => ({ ...p, actionTaken: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReactionModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Save Reaction Log</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
