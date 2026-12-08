"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Megaphone, Play, Plus, SkipForward, Stethoscope, UserCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHead, Empty } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { BOOKING_SOURCES, OPD_PRIORITIES, VISIT_TYPES } from "@/domain/hms/opd/contracts";
import {
  bookAppointmentAction,
  cancelAppointmentAction,
  checkInAppointmentAction,
  convertPreRegistrationAction,
  getDoctorSlotsAction,
  openEncounterAction,
  rescheduleAppointmentAction,
  updateTokenStatusAction,
} from "../actions";

type QueueTokenRow = {
  id: string;
  hospitalId: string;
  departmentId: string;
  doctorId: string;
  patientId: string;
  appointmentId: string;
  tokenNo: string;
  priorityRank: number;
  status: string;
  roomNo: string | null;
  estimatedWaitMinutes: number;
  patient: { id: string; uhid: string; fullName: string };
  doctor: { id: string; fullName: string };
  department: { id: string; code: string; name: string };
};

type AppointmentRow = {
  id: string;
  appointmentNo: string;
  hospitalId: string;
  departmentId: string;
  doctorId: string;
  patientId: string;
  bookingSource: string;
  slotStartTime: string | null;
  visitType: string;
  priority: string;
  status: string;
  version: number;
  chiefComplaint: string | null;
  patient: { id: string; uhid: string; fullName: string; phone: string | null };
  doctor: { id: string; fullName: string; specialization: string };
  department: { id: string; code: string; name: string };
  token: { id: string; tokenNo: string; status: string } | null;
  encounter: { id: string; encounterNo: string; status: string } | null;
};

type PreRegRow = {
  id: string;
  hospitalId: string;
  departmentId: string;
  doctorId: string | null;
  preRegNo: string;
  patientName: string;
  gender: string;
  phone: string;
  preferredDate: Date | string;
  slotStartTime: string | null;
  chiefComplaint: string | null;
  status: string;
  hospital: { id: string; code: string; name: string };
  department: { id: string; code: string; name: string };
};

export function OpdView({
  dateIso,
  appointments,
  liveQueue,
  preRegistrations = [],
  hospitals,
  departments,
  doctors,
  patients,
  canManage,
  canConsult,
}: {
  dateIso: string;
  appointments: AppointmentRow[];
  liveQueue: QueueTokenRow[];
  preRegistrations?: PreRegRow[];
  hospitals: { id: string; code: string; name: string }[];
  departments: { id: string; hospitalId: string; code: string; name: string }[];
  doctors: { id: string; primaryHospitalId: string; departmentId: string; fullName: string; specialization: string }[];
  patients: { id: string; uhid: string; fullName: string; phone: string | null }[];
  canManage: boolean;
  canConsult: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"queue" | "appointments" | "pre_reg">("queue");
  const [bookOpen, setBookOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<AppointmentRow | null>(null);
  const [reschedForm, setReschedForm] = useState({ appointmentDate: dateIso, doctorId: "", slotStartTime: "", slotEndTime: "" });
  const [convertTarget, setConvertTarget] = useState<PreRegRow | null>(null);
  const [convertForm, setConvertForm] = useState({ doctorId: "", priority: "normal" as string, autoCheckIn: true });
  const [slots, setSlots] = useState<{ startTime: string; endTime: string; available: boolean }[]>([]);

  const firstHosp = hospitals[0]?.id ?? "";
  const firstDept = departments.find((d) => d.hospitalId === firstHosp)?.id ?? "";
  const firstDoc = doctors.find((d) => d.departmentId === firstDept)?.id ?? doctors[0]?.id ?? "";

  const [form, setForm] = useState({
    hospitalId: firstHosp,
    departmentId: firstDept,
    doctorId: firstDoc,
    patientId: patients[0]?.id ?? "",
    appointmentDate: dateIso,
    slotStartTime: "",
    slotEndTime: "",
    bookingSource: "walk_in",
    visitType: "new",
    priority: "normal",
    chiefComplaint: "",
  });

  const deptsForHosp = departments.filter((d) => d.hospitalId === form.hospitalId);
  const docsForDept = doctors.filter((d) => d.primaryHospitalId === form.hospitalId && (!form.departmentId || d.departmentId === form.departmentId));

  const loadSlots = (hid: string, did: string, dt: string) =>
    start(async () => {
      if (!hid || !did || !dt) return;
      const r = await getDoctorSlotsAction(hid, did, dt);
      if (r.ok) setSlots(r.data);
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Segmented
          value={tab}
          onChange={(v) => setTab(v as typeof tab)}
          className="bg-[#EEF0F2] max-w-full overflow-x-auto"
          options={[
            { value: "queue", label: `Live Queue (${liveQueue.length})` },
            { value: "appointments", label: `All Appointments (${appointments.length})` },
            { value: "pre_reg", label: `Pre-Reg Slips (${preRegistrations.length})` },
          ]}
        />
        <div className="flex items-center gap-2 flex-wrap max-w-full">
          <Input
            type="date"
            className="w-40 h-[34px]"
            value={dateIso}
            onChange={(e) => router.push(`/hms/opd?date=${e.target.value}`)}
          />
          <Link
            href="/hms/opd/display"
            className="inline-flex items-center h-[34px] px-3 rounded-lg border border-line bg-white text-[13px] font-medium text-ink no-underline hover:bg-page"
          >
            TV Queue Display →
          </Link>
          {canManage ? (
            <Button variant="primary" onClick={() => { setBookOpen(true); loadSlots(form.hospitalId, form.doctorId, form.appointmentDate); }}>
              <Plus size={15} /> Book / Walk-In
            </Button>
          ) : null}
        </div>
      </div>

      {tab === "queue" ? (
        <Card className="overflow-auto">
          <CardHead title={`Waiting & Active Queue · ${dateIso}`} sub="Ordered by priority rank (Emergency → Urgent → Senior/Priority → Normal) and token sequence." />
          {liveQueue.length > 0 ? (
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="bg-subtle text-left text-[12px] text-muted border-b border-line">
                  <th className="px-4 py-2.5">Token</th>
                  <th className="px-4 py-2.5">Patient</th>
                  <th className="px-4 py-2.5">Department & Doctor</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Est. Wait</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {liveQueue.map((q) => (
                  <tr key={q.id} className="border-b border-row">
                    <td className="px-4 py-2.5 font-mono font-bold text-teal">
                      {q.tokenNo}
                      {q.priorityRank < 4 ? <Badge className="ml-1.5" tone="red">P{q.priorityRank}</Badge> : null}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{q.patient.fullName}</div>
                      <div className="text-[12px] font-mono text-muted">{q.patient.uhid}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div>{q.department.name} · Dr {q.doctor.fullName}</div>
                      <div className="text-[12px] text-faint">{q.roomNo ? `Room ${q.roomNo}` : "OPD Desk"}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={q.status === "in_consultation" ? "green" : q.status === "called" ? "amber" : "blue"}>
                        {q.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 tnum">{q.status === "waiting" ? `~${q.estimatedWaitMinutes} min` : "Now"}</td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        {canManage && q.status === "waiting" ? (
                          <Button
                            size="sm"
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                const r = await updateTokenStatusAction({ tokenId: q.id, hospitalId: q.hospitalId, status: "called" });
                                if (toastR(r)) router.refresh();
                              })
                            }
                          >
                            <Megaphone size={13} /> Call
                          </Button>
                        ) : null}
                        {canManage && ["waiting", "called"].includes(q.status) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                const r = await updateTokenStatusAction({ tokenId: q.id, hospitalId: q.hospitalId, status: "skipped" });
                                if (toastR(r)) router.refresh();
                              })
                            }
                          >
                            <SkipForward size={13} /> Skip
                          </Button>
                        ) : null}
                        {canConsult ? (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                const r = await openEncounterAction({
                                  hospitalId: q.hospitalId,
                                  departmentId: q.departmentId,
                                  doctorId: q.doctorId,
                                  patientId: q.patientId,
                                  appointmentId: q.appointmentId,
                                });
                                if (toastR(r) && r.ok) router.push(`/hms/doctor-desk/${r.data.id}`);
                              })
                            }
                          >
                            <Stethoscope size={13} /> Consult
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty title="No patients waiting in queue" body="Book a walk-in or check in a scheduled appointment to issue a token." />
          )}
        </Card>
      ) : null}
      {tab === "appointments" ? (
        <Card className="overflow-auto">
          <CardHead title={`OPD Appointments · ${dateIso}`} />
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="bg-subtle text-left text-[12px] text-muted border-b border-line">
                <th className="px-4 py-2.5">Apt No / Slot</th>
                <th className="px-4 py-2.5">Patient</th>
                <th className="px-4 py-2.5">Doctor / Dept</th>
                <th className="px-4 py-2.5">Type / Priority</th>
                <th className="px-4 py-2.5">Status / Token</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map((a) => (
                <tr key={a.id} className="border-b border-row">
                  <td className="px-4 py-2.5">
                    <div className="font-mono font-semibold">{a.appointmentNo}</div>
                    <div className="text-[12px] text-muted">{a.slotStartTime ?? "Walk-in"} ({a.bookingSource})</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-medium">{a.patient.fullName}</div>
                    <div className="text-[12px] font-mono text-muted">{a.patient.uhid}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <div>Dr {a.doctor.fullName}</div>
                    <div className="text-[12px] text-muted">{a.department.name}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone="gray">{a.visitType}</Badge>{" "}
                    <Badge tone={a.priority === "normal" ? "gray" : "amber"}>{a.priority}</Badge>
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone={a.status === "completed" ? "green" : a.status === "cancelled" ? "red" : "blue"}>
                      {a.status.replace("_", " ")}
                    </Badge>
                    {a.token ? <span className="ml-1.5 font-mono text-[12px] text-teal">{a.token.tokenNo}</span> : null}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex gap-1.5">
                      {canManage && a.status === "booked" ? (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const r = await checkInAppointmentAction(a.id, a.hospitalId);
                              if (toastR(r)) router.refresh();
                            })
                          }
                        >
                          <UserCheck size={13} /> Check In
                        </Button>
                      ) : null}
                      {a.encounter ? (
                        <Link href={`/hms/doctor-desk/${a.encounter.id}`} className="inline-flex items-center gap-1 text-[12.5px] font-medium text-teal no-underline">
                          <Play size={13} /> Encounter
                        </Link>
                      ) : null}
                      {canManage && ["booked", "checked_in"].includes(a.status) ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => {
                            setRescheduleTarget(a);
                            setReschedForm({
                              appointmentDate: dateIso,
                              doctorId: a.doctorId,
                              slotStartTime: a.slotStartTime ?? "",
                              slotEndTime: "",
                            });
                            loadSlots(a.hospitalId, a.doctorId, dateIso);
                          }}
                        >
                          <CalendarClock size={13} /> Reschedule
                        </Button>
                      ) : null}
                      {canManage && ["booked", "checked_in"].includes(a.status) ? (
                        <Button
                          size="sm"
                          variant="danger-outline"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const r = await cancelAppointmentAction({
                                appointmentId: a.id,
                                hospitalId: a.hospitalId,
                                reason: "Cancelled from OPD desk",
                              });
                              if (toastR(r)) router.refresh();
                            })
                          }
                        >
                          <XCircle size={13} /> Cancel
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}

      {tab === "pre_reg" ? (
        <Card className="overflow-auto">
          <CardHead
            title={`Online Citizen Pre-Registrations (${preRegistrations.length})`}
            sub="Submitted via /hospital/preregistration. Verify identity & QR slip at OPD reception to convert into UHID + Queue Token."
          />
          {preRegistrations.length > 0 ? (
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="bg-subtle text-left text-[12px] text-muted border-b border-line">
                  <th className="px-4 py-2.5">Pre-Reg No</th>
                  <th className="px-4 py-2.5">Citizen</th>
                  <th className="px-4 py-2.5">Department / Hospital</th>
                  <th className="px-4 py-2.5">Preferred Slot</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {preRegistrations.map((pr) => (
                  <tr key={pr.id} className="border-b border-row">
                    <td className="px-4 py-2.5 font-mono font-semibold text-teal">{pr.preRegNo}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{pr.patientName}</div>
                      <div className="text-[12px] text-muted">{pr.phone} · {pr.gender}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div>{pr.department.name}</div>
                      <div className="text-[12px] text-muted">{pr.hospital.code}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div>{new Date(pr.preferredDate).toISOString().slice(0, 10)}</div>
                      <div className="text-[12px] text-muted">{pr.slotStartTime ?? "Morning OPD"}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {canManage ? (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={pending}
                          onClick={() => {
                            const fallbackDoc =
                              pr.doctorId ??
                              doctors.find((d) => d.primaryHospitalId === pr.hospitalId && d.departmentId === pr.departmentId)?.id ??
                              doctors[0]?.id ??
                              "";
                            setConvertTarget(pr);
                            setConvertForm({ doctorId: fallbackDoc, priority: "normal", autoCheckIn: true });
                          }}
                        >
                          <UserCheck size={13} /> Convert to OPD
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty title="No pending citizen pre-registrations" body="Citizens can pre-register online at /hospital/preregistration." />
          )}
        </Card>
      ) : null}

      {rescheduleTarget ? (
        <Modal
          open
          width={520}
          onClose={() => setRescheduleTarget(null)}
          title={`Reschedule · ${rescheduleTarget.appointmentNo}`}
          sub={`${rescheduleTarget.patient.fullName} (${rescheduleTarget.patient.uhid})`}
          footer={
            <>
              <Button onClick={() => setRescheduleTarget(null)}>Close</Button>
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await rescheduleAppointmentAction({
                      appointmentId: rescheduleTarget.id,
                      hospitalId: rescheduleTarget.hospitalId,
                      appointmentDate: reschedForm.appointmentDate,
                      doctorId: reschedForm.doctorId || undefined,
                      slotStartTime: reschedForm.slotStartTime || undefined,
                      slotEndTime: reschedForm.slotEndTime || undefined,
                      version: rescheduleTarget.version,
                    });
                    if (toastR(r)) {
                      setRescheduleTarget(null);
                      router.refresh();
                    }
                  })
                }
              >
                Save Reschedule
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-1 gap-3">
            <Field label="New Date *">
              <Input
                type="date"
                value={reschedForm.appointmentDate}
                onChange={(e) => {
                  setReschedForm({ ...reschedForm, appointmentDate: e.target.value, slotStartTime: "", slotEndTime: "" });
                  loadSlots(rescheduleTarget.hospitalId, reschedForm.doctorId || rescheduleTarget.doctorId, e.target.value);
                }}
              />
            </Field>
            <Field label="Doctor">
              <Select
                value={reschedForm.doctorId}
                onChange={(e) => {
                  setReschedForm({ ...reschedForm, doctorId: e.target.value, slotStartTime: "", slotEndTime: "" });
                  loadSlots(rescheduleTarget.hospitalId, e.target.value, reschedForm.appointmentDate);
                }}
              >
                {doctors
                  .filter((d) => d.primaryHospitalId === rescheduleTarget.hospitalId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>Dr {d.fullName} ({d.specialization})</option>
                  ))}
              </Select>
            </Field>
            <Field label="Available Slot">
              <Select
                value={reschedForm.slotStartTime}
                onChange={(e) => {
                  const chosen = slots.find((s) => s.startTime === e.target.value);
                  setReschedForm({ ...reschedForm, slotStartTime: e.target.value, slotEndTime: chosen?.endTime ?? "" });
                }}
              >
                <option value="">Keep unslotted / next available</option>
                {slots.filter((s) => s.available).map((s) => (
                  <option key={s.startTime} value={s.startTime}>{s.startTime} – {s.endTime}</option>
                ))}
              </Select>
            </Field>
          </div>
        </Modal>
      ) : null}

      {convertTarget ? (
        <Modal
          open
          width={520}
          onClose={() => setConvertTarget(null)}
          title={`Convert Pre-Registration · ${convertTarget.preRegNo}`}
          sub={`${convertTarget.patientName} · ${convertTarget.department.name}`}
          footer={
            <>
              <Button onClick={() => setConvertTarget(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending || !convertForm.doctorId}
                onClick={() =>
                  start(async () => {
                    const r = await convertPreRegistrationAction({
                      preRegId: convertTarget.id,
                      hospitalId: convertTarget.hospitalId,
                      doctorId: convertForm.doctorId,
                      priority: convertForm.priority,
                      autoCheckIn: convertForm.autoCheckIn,
                    });
                    if (toastR(r)) {
                      setConvertTarget(null);
                      router.refresh();
                    }
                  })
                }
              >
                Create UHID &amp; Issue Token
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-1 gap-3">
            <Field label="Assign Consultant Doctor *">
              <Select value={convertForm.doctorId} onChange={(e) => setConvertForm({ ...convertForm, doctorId: e.target.value })}>
                {doctors
                  .filter((d) => d.primaryHospitalId === convertTarget.hospitalId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>Dr {d.fullName} ({d.specialization})</option>
                  ))}
              </Select>
            </Field>
            <Field label="Queue Priority">
              <Select value={convertForm.priority} onChange={(e) => setConvertForm({ ...convertForm, priority: e.target.value })}>
                {OPD_PRIORITIES.map((p) => <option key={p} value={p}>{p.replace("_", " ")}</option>)}
              </Select>
            </Field>
            <label className="flex items-center gap-2 text-[13.5px]">
              <input
                type="checkbox"
                checked={convertForm.autoCheckIn}
                onChange={(e) => setConvertForm({ ...convertForm, autoCheckIn: e.target.checked })}
              />
              Check in immediately and issue OPD Queue Token
            </label>
          </div>
        </Modal>
      ) : null}

      {bookOpen ? (
        <Modal
          open
          width={640}
          onClose={() => setBookOpen(false)}
          title="Book Appointment / Walk-In OPD"
          sub="Walk-in registrations issue a queue token immediately."
          footer={
            <>
              <Button onClick={() => setBookOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending || !form.patientId || !form.doctorId}
                onClick={() =>
                  start(async () => {
                    const r = await bookAppointmentAction(form);
                    if (toastR(r)) {
                      setBookOpen(false);
                      router.refresh();
                    }
                  })
                }
              >
                {form.bookingSource === "walk_in" ? "Register Walk-In & Issue Token" : "Confirm Appointment"}
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Field label="Patient *">
              <Select value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })}>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.uhid} · {p.fullName}</option>
                ))}
              </Select>
            </Field>
            <Field label="Hospital *">
              <Select
                value={form.hospitalId}
                onChange={(e) => {
                  const hid = e.target.value;
                  const deptId = departments.find((d) => d.hospitalId === hid)?.id ?? "";
                  const docId = doctors.find((d) => d.primaryHospitalId === hid && d.departmentId === deptId)?.id ?? "";
                  setForm({ ...form, hospitalId: hid, departmentId: deptId, doctorId: docId, slotStartTime: "", slotEndTime: "" });
                  loadSlots(hid, docId, form.appointmentDate);
                }}
              >
                {hospitals.map((h) => <option key={h.id} value={h.id}>{h.code} · {h.name}</option>)}
              </Select>
            </Field>
            <Field label="Department *">
              <Select
                value={form.departmentId}
                onChange={(e) => {
                  const did = e.target.value;
                  const docId = doctors.find((d) => d.primaryHospitalId === form.hospitalId && d.departmentId === did)?.id ?? "";
                  setForm({ ...form, departmentId: did, doctorId: docId, slotStartTime: "", slotEndTime: "" });
                  loadSlots(form.hospitalId, docId, form.appointmentDate);
                }}
              >
                {deptsForHosp.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}
              </Select>
            </Field>
            <Field label="Doctor *">
              <Select
                value={form.doctorId}
                onChange={(e) => {
                  const docId = e.target.value;
                  setForm({ ...form, doctorId: docId, slotStartTime: "", slotEndTime: "" });
                  loadSlots(form.hospitalId, docId, form.appointmentDate);
                }}
              >
                {docsForDept.map((d) => <option key={d.id} value={d.id}>Dr {d.fullName} ({d.specialization})</option>)}
              </Select>
            </Field>
            <Field label="Booking Source">
              <Select value={form.bookingSource} onChange={(e) => setForm({ ...form, bookingSource: e.target.value })}>
                {BOOKING_SOURCES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
              </Select>
            </Field>
            <Field label="Date *">
              <Input
                type="date"
                value={form.appointmentDate}
                onChange={(e) => {
                  setForm({ ...form, appointmentDate: e.target.value });
                  loadSlots(form.hospitalId, form.doctorId, e.target.value);
                }}
              />
            </Field>
            <Field label="Visit Type">
              <Select value={form.visitType} onChange={(e) => setForm({ ...form, visitType: e.target.value })}>
                {VISIT_TYPES.map((v) => <option key={v} value={v}>{v.replace("_", " ")}</option>)}
              </Select>
            </Field>
            <Field label="Priority">
              <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                {OPD_PRIORITIES.map((p) => <option key={p} value={p}>{p.replace("_", " ")}</option>)}
              </Select>
            </Field>
            <Field label="Time Slot (Optional for Walk-In)">
              <Select
                value={form.slotStartTime}
                onChange={(e) => {
                  const chosen = slots.find((s) => s.startTime === e.target.value);
                  setForm({ ...form, slotStartTime: e.target.value, slotEndTime: chosen?.endTime ?? "" });
                }}
              >
                <option value="">Walk-in / Next available</option>
                {slots.filter((s) => s.available).map((s) => (
                  <option key={s.startTime} value={s.startTime}>{s.startTime} – {s.endTime}</option>
                ))}
              </Select>
            </Field>
            <Field label="Chief Complaint">
              <Input value={form.chiefComplaint} onChange={(e) => setForm({ ...form, chiefComplaint: e.target.value })} placeholder="Fever and cough x 3 days" />
            </Field>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
