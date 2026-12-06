"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, Empty } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useActionToast } from "@/components/ui/toast";
import { createDoctorAction, updateDoctorAction, upsertScheduleAction } from "../actions";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type DoctorItem = {
  id: string;
  userId?: string | null;
  version: number;
  fullName: string;
  qualification: string;
  specialization: string;
  registrationNo: string;
  hprId: string | null;
  consultationFeePaise: bigint;
  followUpFeePaise: bigint;
  opdSlotMinutes: number;
  status: string;
  primaryHospital: { id: string; code: string; name: string };
  department: { id: string; code: string; name: string };
  schedules: { id: string; dayOfWeek: number; startTime: string; endTime: string; roomNo: string | null; maxTokens: number }[];
};

export function HmsDoctorsView({
  doctors,
  hospitals,
  departments,
  staffUsers,
  canManage,
}: {
  doctors: DoctorItem[];
  hospitals: { id: string; code: string; name: string }[];
  departments: { id: string; hospitalId: string; code: string; name: string }[];
  staffUsers: { id: string; name: string; email: string | null; role: { name: string } }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [addOpen, setAddOpen] = useState(false);
  const [schedDoctor, setSchedDoctor] = useState<DoctorItem | null>(null);
  const [editDoctor, setEditDoctor] = useState<DoctorItem | null>(null);
  const [editForm, setEditForm] = useState({
    userId: "",
    fullName: "",
    qualification: "",
    specialization: "",
    consultationFeeRupees: "300",
    followUpFeeRupees: "150",
    opdSlotMinutes: "15",
    status: "active",
  });

  const firstHosp = hospitals[0]?.id ?? "";
  const [docForm, setDocForm] = useState({
    primaryHospitalId: firstHosp,
    departmentId: departments.find((d) => d.hospitalId === firstHosp)?.id ?? "",
    fullName: "",
    qualification: "",
    specialization: "",
    registrationCouncil: "",
    registrationNo: "",
    hprId: "",
    consultationFeeRupees: "300",
    followUpFeeRupees: "150",
    opdSlotMinutes: "15",
  });

  const [schedForm, setSchedForm] = useState({
    dayOfWeek: "1",
    startTime: "09:00",
    endTime: "13:00",
    roomNo: "OPD-101",
    maxTokens: "40",
    slotMinutes: "15",
  });

  const deptsForHospital = departments.filter((d) => d.hospitalId === docForm.primaryHospitalId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] text-muted">{doctors.length} clinical doctor profile(s)</span>
        {canManage ? (
          <Button variant="primary" onClick={() => setAddOpen(true)}>
            <Plus size={15} /> Add Clinical Doctor
          </Button>
        ) : null}
      </div>

      <Card className="overflow-auto">
        {doctors.length > 0 ? (
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="bg-subtle text-left text-[12px] text-muted border-b border-line">
                <th className="px-4 py-2.5">Doctor</th>
                <th className="px-4 py-2.5">Registration</th>
                <th className="px-4 py-2.5">Hospital & Department</th>
                <th className="px-4 py-2.5">Fees (Consult / F-up)</th>
                <th className="px-4 py-2.5">OPD Schedules</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {doctors.map((d) => (
                <tr key={d.id} className="border-b border-row">
                  <td className="px-4 py-2.5">
                    <div className="font-semibold">Dr {d.fullName}</div>
                    <div className="text-[12px] text-muted">{d.qualification} · {d.specialization}</div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[12.5px]">
                    {d.registrationNo}
                    {d.hprId ? <div className="text-[11.5px] text-faint">HPR: {d.hprId}</div> : null}
                  </td>
                  <td className="px-4 py-2.5">
                    <div>{d.primaryHospital.code} · {d.department.name}</div>
                    <Badge tone={d.status === "active" ? "green" : "amber"}>{d.status}</Badge>
                  </td>
                  <td className="px-4 py-2.5 tnum">
                    ₹{(Number(d.consultationFeePaise) / 100).toFixed(0)} / ₹{(Number(d.followUpFeePaise) / 100).toFixed(0)}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {d.schedules.length === 0 ? (
                        <span className="text-[12px] text-faint">No slots configured</span>
                      ) : (
                        d.schedules.map((s) => (
                          <Badge key={s.id} tone="teal">
                            {DAYS[s.dayOfWeek]} {s.startTime}–{s.endTime}
                          </Badge>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right flex justify-end gap-1.5">
                    {canManage ? (
                      <>
                        <Button
                          size="sm"
                          onClick={() => {
                            setEditDoctor(d);
                            setEditForm({
                              userId: d.userId ?? "",
                              fullName: d.fullName,
                              qualification: d.qualification,
                              specialization: d.specialization,
                              consultationFeeRupees: String(Math.round(Number(d.consultationFeePaise) / 100)),
                              followUpFeeRupees: String(Math.round(Number(d.followUpFeePaise) / 100)),
                              opdSlotMinutes: String(d.opdSlotMinutes),
                              status: d.status,
                            });
                          }}
                        >
                          <Pencil size={13} /> Edit
                        </Button>
                        <Button size="sm" onClick={() => setSchedDoctor(d)}>
                          <CalendarClock size={13} /> Schedule
                        </Button>
                      </>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty title="No clinical doctors yet" body="Add doctors with NMC registration, department assignment, and weekly OPD schedules." />
        )}
      </Card>

      {addOpen ? (
        <Modal
          open
          width={620}
          onClose={() => setAddOpen(false)}
          title="Add Clinical Doctor Profile"
          footer={
            <>
              <Button onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await createDoctorAction({
                      ...docForm,
                      consultationFeeRupees: Number(docForm.consultationFeeRupees) || 0,
                      followUpFeeRupees: Number(docForm.followUpFeeRupees) || 0,
                      opdSlotMinutes: Number(docForm.opdSlotMinutes) || 15,
                    });
                    if (toastR(r)) {
                      setAddOpen(false);
                      router.refresh();
                    }
                  })
                }
              >
                Create Doctor
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Field label="Primary Hospital *">
              <Select
                value={docForm.primaryHospitalId}
                onChange={(e) => {
                  const hid = e.target.value;
                  setDocForm({
                    ...docForm,
                    primaryHospitalId: hid,
                    departmentId: departments.find((d) => d.hospitalId === hid)?.id ?? "",
                  });
                }}
              >
                {hospitals.map((h) => <option key={h.id} value={h.id}>{h.code} · {h.name}</option>)}
              </Select>
            </Field>
            <Field label="Department *">
              <Select value={docForm.departmentId} onChange={(e) => setDocForm({ ...docForm, departmentId: e.target.value })}>
                {deptsForHospital.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}
              </Select>
            </Field>
            <Field label="Full Name *"><Input value={docForm.fullName} onChange={(e) => setDocForm({ ...docForm, fullName: e.target.value })} placeholder="Ananya Verma" /></Field>
            <Field label="Qualification *"><Input value={docForm.qualification} onChange={(e) => setDocForm({ ...docForm, qualification: e.target.value })} placeholder="MBBS, MD (Internal Medicine)" /></Field>
            <Field label="Specialization *"><Input value={docForm.specialization} onChange={(e) => setDocForm({ ...docForm, specialization: e.target.value })} placeholder="Internal Medicine" /></Field>
            <Field label="Registration No. *"><Input value={docForm.registrationNo} onChange={(e) => setDocForm({ ...docForm, registrationNo: e.target.value })} placeholder="MCI-2019-44812" /></Field>
            <Field label="Consult Fee (₹)"><Input type="number" value={docForm.consultationFeeRupees} onChange={(e) => setDocForm({ ...docForm, consultationFeeRupees: e.target.value })} /></Field>
            <Field label="Follow-Up Fee (₹)"><Input type="number" value={docForm.followUpFeeRupees} onChange={(e) => setDocForm({ ...docForm, followUpFeeRupees: e.target.value })} /></Field>
          </div>
        </Modal>
      ) : null}

      {editDoctor ? (
        <Modal
          open
          width={560}
          onClose={() => setEditDoctor(null)}
          title={`Edit Doctor · Dr ${editDoctor.fullName}`}
          footer={
            <>
              <Button onClick={() => setEditDoctor(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await updateDoctorAction(editDoctor.id, {
                      version: editDoctor.version,
                      userId: editForm.userId || null,
                      fullName: editForm.fullName,
                      qualification: editForm.qualification,
                      specialization: editForm.specialization,
                      consultationFeeRupees: Number(editForm.consultationFeeRupees) || 0,
                      followUpFeeRupees: Number(editForm.followUpFeeRupees) || 0,
                      opdSlotMinutes: Number(editForm.opdSlotMinutes) || 15,
                      status: editForm.status,
                    });
                    if (toastR(r)) {
                      setEditDoctor(null);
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Field label="Link Login User (Doctor Portal)">
              <Select value={editForm.userId} onChange={(e) => setEditForm({ ...editForm, userId: e.target.value })}>
                <option value="">Not Linked</option>
                {staffUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role.name})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
                <option value="suspended">Suspended</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
            <Field label="Full Name *"><Input value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} /></Field>
            <Field label="Qualification *"><Input value={editForm.qualification} onChange={(e) => setEditForm({ ...editForm, qualification: e.target.value })} /></Field>
            <Field label="Specialization *"><Input value={editForm.specialization} onChange={(e) => setEditForm({ ...editForm, specialization: e.target.value })} /></Field>
            <Field label="OPD Slot (mins)"><Input type="number" min={5} max={120} value={editForm.opdSlotMinutes} onChange={(e) => setEditForm({ ...editForm, opdSlotMinutes: e.target.value })} /></Field>
            <Field label="Consult Fee (₹)"><Input type="number" min={0} value={editForm.consultationFeeRupees} onChange={(e) => setEditForm({ ...editForm, consultationFeeRupees: e.target.value })} /></Field>
            <Field label="Follow-Up Fee (₹)"><Input type="number" min={0} value={editForm.followUpFeeRupees} onChange={(e) => setEditForm({ ...editForm, followUpFeeRupees: e.target.value })} /></Field>
          </div>
        </Modal>
      ) : null}

      {schedDoctor ? (
        <Modal
          open
          width={480}
          onClose={() => setSchedDoctor(null)}
          title={`OPD Schedule · Dr ${schedDoctor.fullName}`}
          footer={
            <>
              <Button onClick={() => setSchedDoctor(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await upsertScheduleAction({
                      ...schedForm,
                      doctorId: schedDoctor.id,
                      hospitalId: schedDoctor.primaryHospital.id,
                      departmentId: schedDoctor.department.id,
                      dayOfWeek: Number(schedForm.dayOfWeek),
                      maxTokens: Number(schedForm.maxTokens),
                      slotMinutes: Number(schedForm.slotMinutes),
                    });
                    if (toastR(r)) {
                      setSchedDoctor(null);
                      router.refresh();
                    }
                  })
                }
              >
                Save Schedule Slot
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Day of Week">
              <Select value={schedForm.dayOfWeek} onChange={(e) => setSchedForm({ ...schedForm, dayOfWeek: e.target.value })}>
                {DAYS.map((d, idx) => <option key={d} value={idx}>{d}</option>)}
              </Select>
            </Field>
            <Field label="Room No."><Input value={schedForm.roomNo} onChange={(e) => setSchedForm({ ...schedForm, roomNo: e.target.value })} /></Field>
            <Field label="Start Time"><Input type="time" value={schedForm.startTime} onChange={(e) => setSchedForm({ ...schedForm, startTime: e.target.value })} /></Field>
            <Field label="End Time"><Input type="time" value={schedForm.endTime} onChange={(e) => setSchedForm({ ...schedForm, endTime: e.target.value })} /></Field>
            <Field label="Max Tokens"><Input type="number" value={schedForm.maxTokens} onChange={(e) => setSchedForm({ ...schedForm, maxTokens: e.target.value })} /></Field>
            <Field label="Slot Minutes"><Input type="number" value={schedForm.slotMinutes} onChange={(e) => setSchedForm({ ...schedForm, slotMinutes: e.target.value })} /></Field>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
