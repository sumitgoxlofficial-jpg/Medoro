"use client";

import {
  acceptShiftHandoverAction,
  closeEmergencyVisitAction,
  createDietaryOrderAction,
  createShiftHandoverAction,
} from "../actions";
import { DIET_TYPES } from "@/domain/hms/ipd/contracts";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Activity, AlertTriangle, ArrowLeftRight, BedDouble, ClipboardCheck, HeartPulse, Plus, Siren, Stethoscope } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { NURSING_RECORD_TYPES, TRIAGE_LEVELS, WARD_TYPES } from "@/domain/hms/ipd/contracts";
import {
  addDoctorRoundAction,
  admitPatientAction,
  createWardAction,
  dischargePatientAction,
  recordNursingAction,
  registerEmergencyAction,
  transferBedAction,
  updateBedStatusAction,
} from "../actions";

const BED_TONE: Record<string, Tone> = {
  available: "green",
  occupied: "blue",
  reserved: "amber",
  cleaning: "amber",
  maintenance: "red",
  isolated: "purple",
};

const TRIAGE_TONE: Record<string, Tone> = {
  red_resuscitation: "red",
  orange_emergent: "amber",
  yellow_urgent: "amber",
  green_less_urgent: "green",
  blue_non_urgent: "blue",
};

export function IpdEmergencyNursingView({
  hospitals,
  activeHospitalId,
  wards,
  admissions,
  emergencyVisits,
  nursingAlerts,
  departments,
  doctors,
  patients,
  canAdmit,
  canDischarge,
  canTriage,
  canNurse,
  canManageWards,
}: {
  hospitals: { id: string; code: string; name: string }[];
  activeHospitalId: string | null;
  wards: {
    id: string;
    code: string;
    name: string;
    wardType: string;
    floor: string | null;
    beds: { id: string; bedCode: string; bedType: string; status: string }[];
  }[];
  admissions: {
    id: string;
    ipdNo: string;
    status: string;
    admissionType: string;
    provisionalDiagnosis: string | null;
    patient: { id: string; uhid: string; fullName: string; gender: string; bloodGroup: string };
    attendingDoctor: { id: string; fullName: string };
    department: { id: string; name: string };
    currentWard: { id: string; name: string; wardType: string };
    currentBed: { id: string; bedCode: string };
    rounds: { id: string; clinicalSummary: string; doctor: { fullName: string }; roundedAt: Date | string }[];
    nursingRecords: { id: string; recordType: string; vitalsBpSystolic: number | null; vitalsSpo2: number | null; criticalAlert: boolean; recordedByName: string }[];
  }[];
  emergencyVisits: {
    id: string;
    erNo: string;
    triageLevel: string;
    arrivalMode: string;
    chiefComplaint: string;
    mlcFlag: boolean;
    mlcCaseNo: string | null;
    status: string;
    patient: { id: string; uhid: string; fullName: string };
    doctor: { fullName: string } | null;
  }[];
  nursingAlerts: {
    id: string;
    vitalsBpSystolic: number | null;
    vitalsSpo2: number | null;
    vitalsPulse: number | null;
    recordedByName: string;
    patient: { uhid: string; fullName: string };
  }[];
  departments: { id: string; name: string; category: string }[];
  doctors: { id: string; fullName: string; specialization: string }[];
  patients: { id: string; uhid: string; fullName: string }[];
  canAdmit: boolean;
  canDischarge: boolean;
  canTriage: boolean;
  canNurse: boolean;
  canManageWards: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"beds" | "admissions" | "emergency" | "nursing">("beds");

  const [wardModal, setWardModal] = useState(false);
  const [wardForm, setWardForm] = useState({ code: "", name: "", wardType: "general", floor: "1", dailyRateRupees: 1500, bedCount: 6 });

  const [erModal, setErModal] = useState(false);
  const [erForm, setErForm] = useState({
    patientId: patients[0]?.id ?? "",
    doctorId: doctors[0]?.id ?? "",
    triageLevel: "orange_emergent",
    arrivalMode: "walk_in",
    chiefComplaint: "",
    mlcFlag: false,
    mlcCaseNo: "",
    mlcPoliceStation: "",
  });

  const availableBeds = wards.flatMap((w) => w.beds.filter((b) => b.status === "available").map((b) => ({ ...b, wardName: w.name })));

  const [admitModal, setAdmitModal] = useState(false);
  const [admitForm, setAdmitForm] = useState({
    patientId: patients[0]?.id ?? "",
    departmentId: departments[0]?.id ?? "",
    attendingDoctorId: doctors[0]?.id ?? "",
    bedId: availableBeds[0]?.id ?? "",
    admissionType: "elective",
    admissionCategory: "general",
    provisionalDiagnosis: "",
    emergencyVisitId: "",
  });

  const [nurseModal, setNurseModal] = useState<string | null>(null);
  const [nurseForm, setNurseForm] = useState({
    recordType: "vitals",
    vitalsBpSystolic: "",
    vitalsBpDiastolic: "",
    vitalsPulse: "",
    vitalsSpo2: "",
    intakeMl: "",
    outputMl: "",
    medicationName: "",
    doseGiven: "",
    shift: "morning",
    notes: "",
  });

  const [roundModal, setRoundModal] = useState<string | null>(null);
  const [roundForm, setRoundForm] = useState({ doctorId: doctors[0]?.id ?? "", clinicalSummary: "", ordersSummary: "", plan: "" });

  const [transferModal, setTransferModal] = useState<string | null>(null);
  const [transferForm, setTransferForm] = useState({ toBedId: availableBeds[0]?.id ?? "", reason: "" });

  const [dischargeModal, setDischargeModal] = useState<string | null>(null);
  const [dischargeForm, setDischargeForm] = useState({ dischargeSummary: "", dischargeCondition: "improved", planDischargeOnly: false });

  const [dietModal, setDietModal] = useState<string | null>(null);
  const [dietForm, setDietForm] = useState({ dietType: "normal", caloriesKcal: "1800", allergiesNote: "", instructions: "" });

  const [handoverModal, setHandoverModal] = useState<string | null>(null);
  const [handoverForm, setHandoverForm] = useState({ shiftName: "evening", situation: "", background: "", assessment: "", recommendation: "" });

  const [closeErModal, setCloseErModal] = useState<string | null>(null);
  const [closeErForm, setCloseErForm] = useState({ status: "discharged", dispositionNotes: "" });

  const allBeds = wards.flatMap((w) => w.beds);
  const occupiedCount = allBeds.filter((b) => b.status === "occupied").length;

  function handleCreateWard(e: React.FormEvent) {
    e.preventDefault();
    if (!activeHospitalId) return;
    start(async () => {
      const r = await createWardAction({
        hospitalId: activeHospitalId,
        code: wardForm.code,
        name: wardForm.name,
        wardType: wardForm.wardType,
        floor: wardForm.floor,
        dailyRateRupees: Number(wardForm.dailyRateRupees),
        bedCount: Number(wardForm.bedCount),
      });
      if (toastR(r) && r.ok) {
        setWardModal(false);
        router.refresh();
      }
    });
  }

  function handleEr(e: React.FormEvent) {
    e.preventDefault();
    if (!activeHospitalId) return;
    start(async () => {
      const r = await registerEmergencyAction({
        hospitalId: activeHospitalId,
        patientId: erForm.patientId,
        doctorId: erForm.doctorId || null,
        triageLevel: erForm.triageLevel,
        arrivalMode: erForm.arrivalMode,
        chiefComplaint: erForm.chiefComplaint,
        mlcFlag: erForm.mlcFlag,
        mlcCaseNo: erForm.mlcCaseNo,
        mlcPoliceStation: erForm.mlcPoliceStation,
      });
      if (toastR(r) && r.ok) {
        setErModal(false);
        router.refresh();
      }
    });
  }

  function handleAdmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeHospitalId) return;
    start(async () => {
      const r = await admitPatientAction({
        hospitalId: activeHospitalId,
        departmentId: admitForm.departmentId,
        patientId: admitForm.patientId,
        attendingDoctorId: admitForm.attendingDoctorId,
        bedId: admitForm.bedId,
        admissionType: admitForm.admissionType,
        admissionCategory: admitForm.admissionCategory,
        provisionalDiagnosis: admitForm.provisionalDiagnosis,
        emergencyVisitId: admitForm.emergencyVisitId || null,
      });
      if (toastR(r) && r.ok) {
        setAdmitModal(false);
        router.refresh();
      }
    });
  }

  function handleNursing(e: React.FormEvent) {
    e.preventDefault();
    if (!activeHospitalId || !nurseModal) return;
    start(async () => {
      const r = await recordNursingAction({
        hospitalId: activeHospitalId,
        admissionId: nurseModal,
        recordType: nurseForm.recordType,
        vitalsBpSystolic: nurseForm.vitalsBpSystolic ? Number(nurseForm.vitalsBpSystolic) : null,
        vitalsBpDiastolic: nurseForm.vitalsBpDiastolic ? Number(nurseForm.vitalsBpDiastolic) : null,
        vitalsPulse: nurseForm.vitalsPulse ? Number(nurseForm.vitalsPulse) : null,
        vitalsSpo2: nurseForm.vitalsSpo2 ? Number(nurseForm.vitalsSpo2) : null,
        intakeMl: nurseForm.intakeMl ? Number(nurseForm.intakeMl) : null,
        outputMl: nurseForm.outputMl ? Number(nurseForm.outputMl) : null,
        medicationName: nurseForm.medicationName,
        doseGiven: nurseForm.doseGiven,
        shift: nurseForm.shift,
        notes: nurseForm.notes,
      });
      if (toastR(r) && r.ok) {
        setNurseModal(null);
        router.refresh();
      }
    });
  }

  function handleRound(e: React.FormEvent) {
    e.preventDefault();
    if (!activeHospitalId || !roundModal) return;
    start(async () => {
      const r = await addDoctorRoundAction({
        hospitalId: activeHospitalId,
        admissionId: roundModal,
        doctorId: roundForm.doctorId,
        clinicalSummary: roundForm.clinicalSummary,
        ordersSummary: roundForm.ordersSummary,
        plan: roundForm.plan,
      });
      if (toastR(r) && r.ok) {
        setRoundModal(null);
        router.refresh();
      }
    });
  }

  function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!activeHospitalId || !transferModal) return;
    start(async () => {
      const r = await transferBedAction({
        hospitalId: activeHospitalId,
        admissionId: transferModal,
        toBedId: transferForm.toBedId,
        reason: transferForm.reason,
      });
      if (toastR(r) && r.ok) {
        setTransferModal(null);
        router.refresh();
      }
    });
  }

  function handleDischarge(e: React.FormEvent) {
    e.preventDefault();
    if (!activeHospitalId || !dischargeModal) return;
    start(async () => {
      const r = await dischargePatientAction({
        hospitalId: activeHospitalId,
        admissionId: dischargeModal,
        dischargeSummary: dischargeForm.dischargeSummary,
        dischargeCondition: dischargeForm.dischargeCondition,
        planDischargeOnly: dischargeForm.planDischargeOnly,
      });
      if (toastR(r) && r.ok) {
        setDischargeModal(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {hospitals.length > 0 && (
          <Select
            value={activeHospitalId ?? ""}
            onChange={(e) => router.push(`/hms/ipd?hospitalId=${encodeURIComponent(e.target.value)}`)}
            className="w-64"
          >
            {hospitals.map((h) => (
              <option key={h.id} value={h.id}>
                {h.code} · {h.name}
              </option>
            ))}
          </Select>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {canManageWards && (
            <Button size="sm" variant="outline" onClick={() => setWardModal(true)}>
              <Plus size={14} /> Add Ward & Beds
            </Button>
          )}
          {canTriage && (
            <Button size="sm" variant="danger-outline" onClick={() => setErModal(true)}>
              <Siren size={14} /> Emergency Triage
            </Button>
          )}
          {canAdmit && (
            <Button size="sm" variant="primary" onClick={() => setAdmitModal(true)} disabled={availableBeds.length === 0}>
              <BedDouble size={14} /> Admit IPD Patient
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <div className="text-[12px] text-mute">Beds Occupied / Total</div>
          <div className="text-[24px] font-bold mt-1">{occupiedCount} / {allBeds.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] text-mute">Active Admissions</div>
          <div className="text-[24px] font-bold mt-1">
            {admissions.filter((a) => ["admitted", "icu", "discharge_planned"].includes(a.status)).length}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] text-mute">Active ER Visits</div>
          <div className="text-[24px] font-bold mt-1">
            {emergencyVisits.filter((e) => ["triaged", "in_resuscitation", "observation"].includes(e.status)).length}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] text-mute">Critical Nursing Alerts</div>
          <div className="text-[24px] font-bold text-bad mt-1">{nursingAlerts.length}</div>
        </Card>
      </div>

      <Segmented
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        options={[
          { value: "beds", label: `Ward & Bed Map (${wards.length})` },
          { value: "admissions", label: `Inpatients (${admissions.length})` },
          { value: "emergency", label: `Emergency & MLC (${emergencyVisits.length})` },
          { value: "nursing", label: `Critical Alerts (${nursingAlerts.length})` },
        ]}
      />

      {tab === "beds" && (
        <div className="flex flex-col gap-4">
          {wards.length === 0 ? (
            <Card className="p-6 text-center text-mute">No wards configured for this hospital yet. Click Add Ward & Beds.</Card>
          ) : (
            wards.map((w) => (
              <Card key={w.id} className="p-4">
                <CardHead
                  title={`${w.code} · ${w.name}`}
                  sub={`Type: ${w.wardType.toUpperCase()} · Floor ${w.floor ?? "G"}`}
                  right={<Badge tone="teal">{w.beds.filter((b) => b.status === "available").length} Available</Badge>}
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5 mt-3">
                  {w.beds.map((b) => (
                    <div key={b.id} className="border border-line rounded-lg p-2.5 flex flex-col gap-1.5 bg-page">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-[13px]">{b.bedCode}</span>
                        <Badge tone={BED_TONE[b.status] ?? "gray"}>{b.status}</Badge>
                      </div>
                      {canAdmit && b.status === "cleaning" && activeHospitalId && (
                        <Button
                          size="sm"
                          variant="soft"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const r = await updateBedStatusAction(activeHospitalId, b.id, "available");
                              if (toastR(r) && r.ok) router.refresh();
                            })
                          }
                        >
                          Mark Ready
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === "admissions" && (
        <div className="flex flex-col gap-3">
          {admissions.map((a) => (
            <Card key={a.id} className="p-4 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold">{a.ipdNo}</span>
                  <Badge tone={a.status === "icu" ? "red" : a.status === "discharged" ? "gray" : "teal"}>{a.status}</Badge>
                  <Badge tone="blue">{a.currentWard.name} / {a.currentBed.bedCode}</Badge>
                  <span className="text-[13.5px] font-semibold">
                    {a.patient.fullName} ({a.patient.uhid})
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {canNurse && ["admitted", "icu", "discharge_planned"].includes(a.status) && (
                    <>
                      <Button size="sm" variant="soft" onClick={() => setNurseModal(a.id)}>
                        <HeartPulse size={13} /> Vitals / MAR
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setDietModal(a.id)}>
                        Diet
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setHandoverModal(a.id)}>
                        ISBAR
                      </Button>
                    </>
                  )}
                  {canAdmit && ["admitted", "icu", "discharge_planned"].includes(a.status) && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => setRoundModal(a.id)}>
                        <Stethoscope size={13} /> Doctor Round
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setTransferModal(a.id)}>
                        <ArrowLeftRight size={13} /> Transfer Bed
                      </Button>
                    </>
                  )}
                  {canDischarge && ["admitted", "icu", "discharge_planned"].includes(a.status) && (
                    <Button size="sm" variant="primary" onClick={() => setDischargeModal(a.id)}>
                      <ClipboardCheck size={13} /> Discharge
                    </Button>
                  )}
                </div>
              </div>
              <div className="text-[12.5px] text-mute">
                Attending: Dr. {a.attendingDoctor.fullName} · {a.department.name} · Dx: {a.provisionalDiagnosis ?? "—"}
              </div>
              {a.rounds.length > 0 && (
                <div className="text-[12px] bg-page rounded-md p-2 border border-line">
                  <strong>Latest Round ({a.rounds[0].doctor.fullName}):</strong> {a.rounds[0].clinicalSummary}
                </div>
              )}
              {(() => {
                const extras = a as unknown as {
                  dietaryOrders?: { id: string; dietType: string; caloriesKcal: number | null; status: string }[];
                  shiftHandovers?: { id: string; shiftName: string; situation: string; handedOverBy: string; acceptedBy: string | null }[];
                };
                return (
                  <div className="flex flex-col gap-1.5">
                    {extras.dietaryOrders && extras.dietaryOrders.length > 0 ? (
                      <div className="text-[12px] text-mute">
                        <strong>Therapeutic Diet:</strong>{" "}
                        <Badge tone="teal">{extras.dietaryOrders[0].dietType}</Badge>{" "}
                        {extras.dietaryOrders[0].caloriesKcal ? `(${extras.dietaryOrders[0].caloriesKcal} kcal)` : ""}
                      </div>
                    ) : null}
                    {extras.shiftHandovers && extras.shiftHandovers.length > 0 ? (
                      <div className="text-[12px] bg-subtle rounded-md p-2 border border-line flex items-center justify-between gap-2 flex-wrap">
                        <span>
                          <strong>ISBAR ({extras.shiftHandovers[0].shiftName} · {extras.shiftHandovers[0].handedOverBy}):</strong>{" "}
                          {extras.shiftHandovers[0].situation}
                        </span>
                        {extras.shiftHandovers[0].acceptedBy ? (
                          <Badge tone="green">Accepted: {extras.shiftHandovers[0].acceptedBy}</Badge>
                        ) : canNurse && activeHospitalId ? (
                          <Button
                            size="sm"
                            variant="soft"
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                const r = await acceptShiftHandoverAction(activeHospitalId, extras.shiftHandovers![0].id);
                                if (toastR(r) && r.ok) router.refresh();
                              })
                            }
                          >
                            Accept Handover
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })()}
            </Card>
          ))}
        </div>
      )}

      {tab === "emergency" && (
        <Card className="p-4">
          <CardHead title="Emergency & Medico-Legal Register" />
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-2 pr-3">ER #</th>
                  <th className="py-2 pr-3">Triage</th>
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Chief Complaint</th>
                  <th className="py-2 pr-3">MLC</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {emergencyVisits.map((ev) => (
                  <tr key={ev.id} className="border-b border-line/60">
                    <td className="py-2 pr-3 font-mono font-medium">{ev.erNo}</td>
                    <td className="py-2 pr-3"><Badge tone={TRIAGE_TONE[ev.triageLevel] ?? "gray"}>{ev.triageLevel}</Badge></td>
                    <td className="py-2 pr-3">{ev.patient.fullName} ({ev.patient.uhid})</td>
                    <td className="py-2 pr-3">{ev.chiefComplaint}</td>
                    <td className="py-2 pr-3">{ev.mlcFlag ? <Badge tone="red">MLC {ev.mlcCaseNo ?? "Yes"}</Badge> : "No"}</td>
                    <td className="py-2 pr-3"><Badge tone="teal">{ev.status}</Badge></td>
                    <td className="py-2 text-right">
                      {canTriage && ["triaged", "in_resuscitation", "observation"].includes(ev.status) ? (
                        <Button size="sm" variant="outline" onClick={() => { setCloseErModal(ev.id); setCloseErForm({ status: "discharged", dispositionNotes: "" }); }}>
                          Close / Disposition
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "nursing" && (
        <Card className="p-4">
          <CardHead title="Critical Inpatient Vitals Alerts" sub="Triggered on SpO2 < 90%, SBP < 90 or > 180, HR < 45 or > 130, Temp >= 39.5°C" />
          <div className="flex flex-col gap-2 mt-3">
            {nursingAlerts.map((n) => (
              <div key={n.id} className="p-3 rounded-lg border border-red-200 bg-bad-bg flex items-center justify-between text-[13px]">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={15} className="text-bad" />
                  <strong>{n.patient.fullName} ({n.patient.uhid})</strong>
                  <span>SBP: {n.vitalsBpSystolic ?? "—"} · HR: {n.vitalsPulse ?? "—"} · SpO2: {n.vitalsSpo2 ?? "—"}%</span>
                </div>
                <span className="text-mute">By {n.recordedByName}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal open={wardModal} onClose={() => setWardModal(false)} title="Create Ward & Generate Beds">
        <form onSubmit={handleCreateWard} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ward Code"><Input required value={wardForm.code} onChange={(e) => setWardForm((p) => ({ ...p, code: e.target.value }))} placeholder="ICU-1" /></Field>
            <Field label="Ward Type">
              <Select value={wardForm.wardType} onChange={(e) => setWardForm((p) => ({ ...p, wardType: e.target.value }))}>
                {WARD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Ward Name"><Input required value={wardForm.name} onChange={(e) => setWardForm((p) => ({ ...p, name: e.target.value }))} placeholder="Surgical Intensive Care" /></Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Floor"><Input value={wardForm.floor} onChange={(e) => setWardForm((p) => ({ ...p, floor: e.target.value }))} /></Field>
            <Field label="Daily ₹"><Input type="number" value={wardForm.dailyRateRupees} onChange={(e) => setWardForm((p) => ({ ...p, dailyRateRupees: Number(e.target.value) }))} /></Field>
            <Field label="Bed Count"><Input type="number" min={1} max={100} value={wardForm.bedCount} onChange={(e) => setWardForm((p) => ({ ...p, bedCount: Number(e.target.value) }))} /></Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setWardModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Create Ward</Button>
          </div>
        </form>
      </Modal>

      <Modal open={erModal} onClose={() => setErModal(false)} title="Emergency Casualty Registration & Triage">
        <form onSubmit={handleEr} className="flex flex-col gap-3">
          <Field label="Patient">
            <Select value={erForm.patientId} onChange={(e) => setErForm((p) => ({ ...p, patientId: e.target.value }))}>
              {patients.map((pt) => <option key={pt.id} value={pt.id}>{pt.uhid} · {pt.fullName}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Triage Priority">
              <Select value={erForm.triageLevel} onChange={(e) => setErForm((p) => ({ ...p, triageLevel: e.target.value }))}>
                {TRIAGE_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </Select>
            </Field>
            <Field label="Arrival Mode">
              <Select value={erForm.arrivalMode} onChange={(e) => setErForm((p) => ({ ...p, arrivalMode: e.target.value }))}>
                <option value="walk_in">Walk-in</option>
                <option value="ambulance">Ambulance</option>
                <option value="police">Police / MLC</option>
                <option value="referred">Referred</option>
              </Select>
            </Field>
          </div>
          <Field label="Chief Complaint"><Textarea required rows={2} value={erForm.chiefComplaint} onChange={(e) => setErForm((p) => ({ ...p, chiefComplaint: e.target.value }))} /></Field>
          <Checkbox label="Medico-Legal Case (MLC)" checked={erForm.mlcFlag} onChange={(e) => setErForm((p) => ({ ...p, mlcFlag: e.target.checked }))} />
          {erForm.mlcFlag && (
            <div className="grid grid-cols-2 gap-2">
              <Field label="MLC Case No"><Input value={erForm.mlcCaseNo} onChange={(e) => setErForm((p) => ({ ...p, mlcCaseNo: e.target.value }))} /></Field>
              <Field label="Police Station"><Input value={erForm.mlcPoliceStation} onChange={(e) => setErForm((p) => ({ ...p, mlcPoliceStation: e.target.value }))} /></Field>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setErModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Register ER Triage</Button>
          </div>
        </form>
      </Modal>

      <Modal open={admitModal} onClose={() => setAdmitModal(false)} title="Admit Inpatient (IPD / ICU)">
        <form onSubmit={handleAdmit} className="flex flex-col gap-3">
          <Field label="Patient">
            <Select value={admitForm.patientId} onChange={(e) => setAdmitForm((p) => ({ ...p, patientId: e.target.value }))}>
              {patients.map((pt) => <option key={pt.id} value={pt.id}>{pt.uhid} · {pt.fullName}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Department">
              <Select value={admitForm.departmentId} onChange={(e) => setAdmitForm((p) => ({ ...p, departmentId: e.target.value }))}>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
            <Field label="Attending Doctor">
              <Select value={admitForm.attendingDoctorId} onChange={(e) => setAdmitForm((p) => ({ ...p, attendingDoctorId: e.target.value }))}>
                {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.fullName}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Assign Available Bed">
            <Select value={admitForm.bedId} onChange={(e) => setAdmitForm((p) => ({ ...p, bedId: e.target.value }))}>
              {availableBeds.map((b) => <option key={b.id} value={b.id}>{b.wardName} · {b.bedCode} ({b.bedType})</option>)}
            </Select>
          </Field>
          <Field label="Provisional Diagnosis"><Input value={admitForm.provisionalDiagnosis} onChange={(e) => setAdmitForm((p) => ({ ...p, provisionalDiagnosis: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAdmitModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Confirm Admission</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(nurseModal)} onClose={() => setNurseModal(null)} title="Record Nursing Assessment / Vitals / MAR / IO" width={600}>
        <form onSubmit={handleNursing} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Entry Type">
              <Select value={nurseForm.recordType} onChange={(e) => setNurseForm((p) => ({ ...p, recordType: e.target.value }))}>
                {NURSING_RECORD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </Field>
            <Field label="Shift">
              <Select value={nurseForm.shift} onChange={(e) => setNurseForm((p) => ({ ...p, shift: e.target.value }))}>
                <option value="morning">Morning</option>
                <option value="evening">Evening</option>
                <option value="night">Night</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <Field label="BP Sys"><Input type="number" value={nurseForm.vitalsBpSystolic} onChange={(e) => setNurseForm((p) => ({ ...p, vitalsBpSystolic: e.target.value }))} /></Field>
            <Field label="BP Dia"><Input type="number" value={nurseForm.vitalsBpDiastolic} onChange={(e) => setNurseForm((p) => ({ ...p, vitalsBpDiastolic: e.target.value }))} /></Field>
            <Field label="Pulse"><Input type="number" value={nurseForm.vitalsPulse} onChange={(e) => setNurseForm((p) => ({ ...p, vitalsPulse: e.target.value }))} /></Field>
            <Field label="SpO2 %"><Input type="number" value={nurseForm.vitalsSpo2} onChange={(e) => setNurseForm((p) => ({ ...p, vitalsSpo2: e.target.value }))} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Intake (mL)"><Input type="number" value={nurseForm.intakeMl} onChange={(e) => setNurseForm((p) => ({ ...p, intakeMl: e.target.value }))} /></Field>
            <Field label="Output (mL)"><Input type="number" value={nurseForm.outputMl} onChange={(e) => setNurseForm((p) => ({ ...p, outputMl: e.target.value }))} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="MAR Medication"><Input value={nurseForm.medicationName} onChange={(e) => setNurseForm((p) => ({ ...p, medicationName: e.target.value }))} /></Field>
            <Field label="Dose Given"><Input value={nurseForm.doseGiven} onChange={(e) => setNurseForm((p) => ({ ...p, doseGiven: e.target.value }))} /></Field>
          </div>
          <Field label="Nursing Notes / Handover"><Textarea rows={2} value={nurseForm.notes} onChange={(e) => setNurseForm((p) => ({ ...p, notes: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNurseModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}><Activity size={14} /> Save Record</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(roundModal)} onClose={() => setRoundModal(null)} title="Doctor Daily Round Note">
        <form onSubmit={handleRound} className="flex flex-col gap-3">
          <Field label="Rounding Doctor">
            <Select value={roundForm.doctorId} onChange={(e) => setRoundForm((p) => ({ ...p, doctorId: e.target.value }))}>
              {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.fullName}</option>)}
            </Select>
          </Field>
          <Field label="Clinical Findings Summary"><Textarea required rows={3} value={roundForm.clinicalSummary} onChange={(e) => setRoundForm((p) => ({ ...p, clinicalSummary: e.target.value }))} /></Field>
          <Field label="Plan & Orders"><Textarea rows={2} value={roundForm.plan} onChange={(e) => setRoundForm((p) => ({ ...p, plan: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRoundModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Sign Round Note</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(transferModal)} onClose={() => setTransferModal(null)} title="Transfer Patient to Another Bed">
        <form onSubmit={handleTransfer} className="flex flex-col gap-3">
          <Field label="Destination Available Bed">
            <Select value={transferForm.toBedId} onChange={(e) => setTransferForm((p) => ({ ...p, toBedId: e.target.value }))}>
              {availableBeds.map((b) => <option key={b.id} value={b.id}>{b.wardName} · {b.bedCode}</option>)}
            </Select>
          </Field>
          <Field label="Clinical / Operational Reason"><Input required value={transferForm.reason} onChange={(e) => setTransferForm((p) => ({ ...p, reason: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTransferModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Confirm Transfer</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(dischargeModal)} onClose={() => setDischargeModal(null)} title="Discharge Planning & Final Summary">
        <form onSubmit={handleDischarge} className="flex flex-col gap-3">
          <Field label="Condition at Discharge">
            <Select value={dischargeForm.dischargeCondition} onChange={(e) => setDischargeForm((p) => ({ ...p, dischargeCondition: e.target.value }))}>
              <option value="improved">Improved</option>
              <option value="stable">Stable</option>
              <option value="referred">Referred</option>
              <option value="lama">LAMA</option>
              <option value="expired">Expired</option>
            </Select>
          </Field>
          <Field label="Discharge Summary & Follow-up Advice">
            <Textarea required rows={4} value={dischargeForm.dischargeSummary} onChange={(e) => setDischargeForm((p) => ({ ...p, dischargeSummary: e.target.value }))} />
          </Field>
          <Checkbox
            label="Stage as Discharge Planned only (keep bed occupied until final billing clearance)"
            checked={dischargeForm.planDischargeOnly}
            onChange={(e) => setDischargeForm((p) => ({ ...p, planDischargeOnly: e.target.checked }))}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDischargeModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Confirm Discharge</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(dietModal)} onClose={() => setDietModal(null)} title="Prescribe Therapeutic Inpatient Diet">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId || !dietModal) return;
            start(async () => {
              const r = await createDietaryOrderAction({
                hospitalId: activeHospitalId,
                admissionId: dietModal,
                dietType: dietForm.dietType,
                caloriesKcal: dietForm.caloriesKcal ? Number(dietForm.caloriesKcal) : null,
                allergiesNote: dietForm.allergiesNote,
                instructions: dietForm.instructions,
              });
              if (toastR(r) && r.ok) {
                setDietModal(null);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <Field label="Therapeutic Diet Type">
              <Select value={dietForm.dietType} onChange={(e) => setDietForm((p) => ({ ...p, dietType: e.target.value }))}>
                {DIET_TYPES.map((d) => <option key={d} value={d}>{d.replace("_", " ")}</option>)}
              </Select>
            </Field>
            <Field label="Calories (kcal/day)">
              <Input type="number" value={dietForm.caloriesKcal} onChange={(e) => setDietForm((p) => ({ ...p, caloriesKcal: e.target.value }))} />
            </Field>
          </div>
          <Field label="Food Allergies Note"><Input value={dietForm.allergiesNote} onChange={(e) => setDietForm((p) => ({ ...p, allergiesNote: e.target.value }))} placeholder="No gluten / lactose intolerance" /></Field>
          <Field label="Dietary Kitchen Instructions"><Textarea rows={2} value={dietForm.instructions} onChange={(e) => setDietForm((p) => ({ ...p, instructions: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDietModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Save Diet Order</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(handoverModal)} onClose={() => setHandoverModal(null)} title="ISBAR Shift Clinical Handover">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId || !handoverModal) return;
            start(async () => {
              const r = await createShiftHandoverAction({
                hospitalId: activeHospitalId,
                admissionId: handoverModal,
                ...handoverForm,
              });
              if (toastR(r) && r.ok) {
                setHandoverModal(null);
                setHandoverForm({ shiftName: "evening", situation: "", background: "", assessment: "", recommendation: "" });
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Shift">
            <Select value={handoverForm.shiftName} onChange={(e) => setHandoverForm((p) => ({ ...p, shiftName: e.target.value }))}>
              <option value="morning">Morning</option>
              <option value="evening">Evening</option>
              <option value="night">Night</option>
            </Select>
          </Field>
          <Field label="S · Situation *"><Textarea required rows={2} value={handoverForm.situation} onChange={(e) => setHandoverForm((p) => ({ ...p, situation: e.target.value }))} /></Field>
          <Field label="B · Background *"><Textarea required rows={2} value={handoverForm.background} onChange={(e) => setHandoverForm((p) => ({ ...p, background: e.target.value }))} /></Field>
          <Field label="A · Assessment *"><Textarea required rows={2} value={handoverForm.assessment} onChange={(e) => setHandoverForm((p) => ({ ...p, assessment: e.target.value }))} /></Field>
          <Field label="R · Recommendation *"><Textarea required rows={2} value={handoverForm.recommendation} onChange={(e) => setHandoverForm((p) => ({ ...p, recommendation: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setHandoverModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Submit Handover</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(closeErModal)} onClose={() => setCloseErModal(null)} title="Emergency Visit Disposition">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId || !closeErModal) return;
            start(async () => {
              const r = await closeEmergencyVisitAction({
                hospitalId: activeHospitalId,
                emergencyVisitId: closeErModal,
                status: closeErForm.status,
                dispositionNotes: closeErForm.dispositionNotes,
              });
              if (toastR(r) && r.ok) {
                setCloseErModal(null);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Final Disposition">
            <Select value={closeErForm.status} onChange={(e) => setCloseErForm((p) => ({ ...p, status: e.target.value }))}>
              <option value="discharged">Discharged Stable</option>
              <option value="admitted">Admitted to IPD/ICU</option>
              <option value="referred">Referred to Higher Centre</option>
              <option value="lama">LAMA</option>
              <option value="deceased">Deceased</option>
            </Select>
          </Field>
          <Field label="Clinical Disposition Notes *">
            <Textarea required rows={3} value={closeErForm.dispositionNotes} onChange={(e) => setCloseErForm((p) => ({ ...p, dispositionNotes: e.target.value }))} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCloseErModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Confirm Disposition</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
