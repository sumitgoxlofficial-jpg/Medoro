"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, KeyRound, Plus, ShieldAlert, ShieldCheck, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { HMS_ROLE_OPTIONS } from "@/domain/identity/contracts";
import { ACCESS_SCOPES, DEPT_CATEGORIES } from "@/domain/hms/org/contracts";
import { HMS_PERMS, HMS_PERM_LABEL, type HmsPerm } from "@/domain/hms/permissions";
import {
  createBuildingAction,
  createDepartmentAction,
  createHospitalAction,
  grantHospitalAccessAction,
  inviteHmsStaffAction,
  issueHmsStaffResetAction,
  requestBreakGlassAction,
  reviewBreakGlassAction,
  setHmsUserPermAction,
  updateHospitalAction,
  updateHmsStaffAction,
  upsertCustomHmsRoleAction,
} from "../actions";

type HospitalItem = {
  id: string;
  code: string;
  name: string;
  city: string | null;
  state: string | null;
  bedCapacity: number;
  active: boolean;
  buildings: { id: string; code: string; name: string; floors: number }[];
  departments: { id: string; code: string; name: string; category: string; floor: string | null }[];
};

type AccessItem = {
  id: string;
  scopeType: string;
  canBreakGlass: boolean;
  active: boolean;
  departmentIds: string[];
  user: { id: string; name: string; email: string | null; role: { name: string } };
  hospital: { id: string; code: string; name: string };
};

type StaffMemberItem = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  employeeNo: string | null;
  active: boolean;
  mfaEnabled: boolean;
  mfaRequired: boolean;
  roleName: string;
  rolePerms: string[];
  permGrants: string[];
  permRevokes: string[];
  isMe: boolean;
  hospitalAccesses: {
    id: string;
    hospitalId: string;
    hospitalCode: string;
    hospitalName: string;
    scopeType: string;
    departmentIds: string[];
  }[];
};

type StaffInviteItem = {
  id: string;
  code: string;
  name: string | null;
  contact: string;
  roleName: string;
  expiresAt: string;
  isReset: boolean;
};

type RoleItem = {
  id: string;
  name: string;
  permissions: string[];
  locked: boolean;
};

type BgItem = {
  id: string;
  reason: string;
  emergencyContext: string;
  grantedAt: Date | string;
  expiresAt: Date | string;
  reviewedAt: Date | string | null;
  reviewNote: string | null;
  revokedAt: Date | string | null;
  hospital: { code: string; name: string };
  patient: { id: string; uhid: string; fullName: string };
};

type AuditItem = {
  id: number | bigint;
  at: Date | string;
  userName: string | null;
  action: string;
  entity: string;
  detail: string | null;
  hash: string;
};

export function HmsAdminView({
  hospitals,
  accesses,
  breakGlass,
  auditEvents,
  staffTeam,
  patients,
  unlinkedDoctors,
  canManage,
  canOrgManage,
  canReviewBg,
  canRequestBg,
}: {
  hospitals: HospitalItem[];
  accesses: AccessItem[];
  breakGlass: BgItem[];
  auditEvents: AuditItem[];
  staffTeam: { staff: StaffMemberItem[]; invites: StaffInviteItem[]; roles: RoleItem[] };
  patients: { id: string; uhid: string; fullName: string }[];
  unlinkedDoctors: { id: string; fullName: string; specialization: string; primaryHospitalId: string }[];
  canManage: boolean;
  canOrgManage: boolean;
  canReviewBg: boolean;
  canRequestBg: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"structure" | "staff" | "access" | "breakglass" | "audit">("structure");

  const [hospForm, setHospForm] = useState({ code: "", name: "", city: "", state: "", bedCapacity: "100" });
  const [editingHospitalId, setEditingHospitalId] = useState<string | null>(null);
  const [editHospForm, setEditHospForm] = useState({ name: "", city: "", state: "", bedCapacity: "100", active: true });

  const [bldgForm, setBldgForm] = useState({ hospitalId: hospitals[0]?.id ?? "", code: "", name: "", floors: "3" });
  const [deptForm, setDeptForm] = useState({
    hospitalId: hospitals[0]?.id ?? "",
    buildingId: "",
    code: "",
    name: "",
    category: "clinical",
    floor: "",
  });

  const [inviteForm, setInviteForm] = useState({
    name: "",
    contact: "",
    roleName: "Doctor" as (typeof HMS_ROLE_OPTIONS)[number],
    hospitalId: hospitals[0]?.id ?? "",
    doctorProfileId: "",
  });
  const [generatedCode, setGeneratedCode] = useState<{ code: string; tenantCode: string; name: string; note: string } | null>(null);
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [customRoleName, setCustomRoleName] = useState("");
  const [customRolePerms, setCustomRolePerms] = useState<HmsPerm[]>(["hms.patient.view", "hms.opd.view"]);

  const [accForm, setAccForm] = useState({
    userId: staffTeam.staff[0]?.id ?? "",
    hospitalId: hospitals[0]?.id ?? "",
    scopeType: "hospital",
    departmentIds: [] as string[],
    canBreakGlass: false,
  });

  const [bgForm, setBgForm] = useState({
    hospitalId: hospitals[0]?.id ?? "",
    patientId: patients[0]?.id ?? "",
    emergencyContext: "ER Code Blue",
    reason: "",
    durationMinutes: "60",
  });
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const selectedHospitalForAccess = hospitals.find((h) => h.id === accForm.hospitalId);
  const selectableDepts = selectedHospitalForAccess?.departments ?? [];

  const allRoleNames = Array.from(
    new Set([
      ...HMS_ROLE_OPTIONS,
      ...staffTeam.roles.map((r) => r.name).filter((n) => n !== "Owner"),
    ]),
  );

  return (
    <div className="flex flex-col gap-4">
      <Segmented
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        className="self-start bg-[#EEF0F2]"
        options={[
          { value: "structure", label: "Hospitals & Depts" },
          ...(canManage ? [{ value: "staff", label: `Staff & Roles (${staffTeam.staff.length})` }] : []),
          ...(canManage ? [{ value: "access", label: "User ABAC Scope" }] : []),
          { value: "breakglass", label: `Break-Glass (${breakGlass.filter((b) => !b.reviewedAt).length})` },
          { value: "audit", label: "Audit Trail" },
        ]}
      />

      {tab === "structure" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {canManage ? (
            <>
              <Card className="p-4">
                <CardHead title="Add Hospital Unit" sub="Multi-campus / multi-city hospital location" className="px-0 pt-0" />
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label="Code *">
                    <Input value={hospForm.code} onChange={(e) => setHospForm({ ...hospForm, code: e.target.value.toUpperCase() })} placeholder="RGH" />
                  </Field>
                  <Field label="Name *">
                    <Input value={hospForm.name} onChange={(e) => setHospForm({ ...hospForm, name: e.target.value })} placeholder="Rourkela General Hospital" />
                  </Field>
                  <Field label="City">
                    <Input value={hospForm.city} onChange={(e) => setHospForm({ ...hospForm, city: e.target.value })} />
                  </Field>
                  <Field label="Bed Capacity">
                    <Input type="number" min={0} value={hospForm.bedCapacity} onChange={(e) => setHospForm({ ...hospForm, bedCapacity: e.target.value })} />
                  </Field>
                </div>
                <div className="mt-3 flex justify-end">
                  <Button
                    variant="primary"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await createHospitalAction({ ...hospForm, bedCapacity: Number(hospForm.bedCapacity) || 0 });
                        if (toastR(r)) {
                          setHospForm({ code: "", name: "", city: "", state: "", bedCapacity: "100" });
                          router.refresh();
                        }
                      })
                    }
                  >
                    <Plus size={15} /> Create Hospital
                  </Button>
                </div>
              </Card>

              <Card className="p-4">
                <CardHead title="Add Building / Department" sub="Buildings and clinical/diagnostic units inside a hospital" className="px-0 pt-0" />
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label="Hospital *">
                    <Select value={deptForm.hospitalId} onChange={(e) => { setDeptForm({ ...deptForm, hospitalId: e.target.value }); setBldgForm({ ...bldgForm, hospitalId: e.target.value }); }}>
                      {hospitals.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.code} · {h.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Department Category">
                    <Select value={deptForm.category} onChange={(e) => setDeptForm({ ...deptForm, category: e.target.value })}>
                      {DEPT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Department Code *">
                    <Input value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })} placeholder="CARDIO" />
                  </Field>
                  <Field label="Department Name *">
                    <Input value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} placeholder="Cardiology" />
                  </Field>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Input className="w-24 h-[34px]" value={bldgForm.code} onChange={(e) => setBldgForm({ ...bldgForm, code: e.target.value.toUpperCase() })} placeholder="BLK-A" />
                    <Input className="w-40 h-[34px]" value={bldgForm.name} onChange={(e) => setBldgForm({ ...bldgForm, name: e.target.value })} placeholder="Surgical Block" />
                    <Button
                      size="sm"
                      disabled={pending || !bldgForm.code || !bldgForm.name}
                      onClick={() =>
                        start(async () => {
                          const r = await createBuildingAction({ ...bldgForm, floors: Number(bldgForm.floors) || 1 });
                          if (toastR(r)) {
                            setBldgForm({ ...bldgForm, code: "", name: "" });
                            router.refresh();
                          }
                        })
                      }
                    >
                      Add Building
                    </Button>
                  </div>
                  <Button
                    variant="primary"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await createDepartmentAction(deptForm);
                        if (toastR(r)) {
                          setDeptForm({ ...deptForm, code: "", name: "", floor: "" });
                          router.refresh();
                        }
                      })
                    }
                  >
                    <Plus size={15} /> Add Department
                  </Button>
                </div>
              </Card>
            </>
          ) : null}

          <Card className="lg:col-span-2">
            <CardHead title="Hospitals, Buildings & Departments" />
            <div className="px-4 pb-4 flex flex-col gap-3">
              {hospitals.map((h) => (
                <div key={h.id} className="border border-line rounded-lg p-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 font-semibold text-ink-strong">
                      <Building2 size={16} className="text-teal" />
                      <span>{h.name}</span>
                      <Badge tone="teal">{h.code}</Badge>
                      <Badge tone={h.active ? "green" : "gray"}>{h.active ? "Active" : "Suspended"}</Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[12.5px] text-muted">{h.bedCapacity} beds · {h.buildings.length} buildings · {h.departments.length} departments</span>
                      {canManage ? (
                        <Button
                          size="sm"
                          onClick={() => {
                            if (editingHospitalId === h.id) {
                              setEditingHospitalId(null);
                            } else {
                              setEditingHospitalId(h.id);
                              setEditHospForm({
                                name: h.name,
                                city: h.city ?? "",
                                state: h.state ?? "",
                                bedCapacity: String(h.bedCapacity),
                                active: h.active,
                              });
                            }
                          }}
                        >
                          {editingHospitalId === h.id ? "Close" : "Edit Unit"}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  {editingHospitalId === h.id ? (
                    <div className="mt-3 pt-3 border-t border-row grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
                      <Field label="Name">
                        <Input value={editHospForm.name} onChange={(e) => setEditHospForm({ ...editHospForm, name: e.target.value })} />
                      </Field>
                      <Field label="City">
                        <Input value={editHospForm.city} onChange={(e) => setEditHospForm({ ...editHospForm, city: e.target.value })} />
                      </Field>
                      <Field label="Beds">
                        <Input type="number" min={0} value={editHospForm.bedCapacity} onChange={(e) => setEditHospForm({ ...editHospForm, bedCapacity: e.target.value })} />
                      </Field>
                      <div className="pb-1.5">
                        <Checkbox label="Unit Active" checked={editHospForm.active} onChange={(e) => setEditHospForm({ ...editHospForm, active: e.target.checked })} />
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={pending}
                        onClick={() =>
                          start(async () => {
                            const r = await updateHospitalAction(h.id, {
                              name: editHospForm.name,
                              city: editHospForm.city || undefined,
                              state: editHospForm.state || undefined,
                              bedCapacity: Number(editHospForm.bedCapacity) || 0,
                              active: editHospForm.active,
                            });
                            if (toastR(r)) {
                              setEditingHospitalId(null);
                              router.refresh();
                            }
                          })
                        }
                      >
                        Save Unit
                      </Button>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {h.departments.map((d) => (
                      <Badge key={d.id} tone="gray">
                        {d.code}: {d.name} ({d.category})
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "staff" && canManage ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="flex flex-col gap-4">
            <Card className="p-4">
              <CardHead title="Invite HMS Staff Member" sub="Provision any of the 12 hospital clinical or administrative roles" className="px-0 pt-0" />
              <div className="flex flex-col gap-2.5">
                <Field label="Full Name *">
                  <Input value={inviteForm.name} onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })} placeholder="Dr. Ananya Rao" />
                </Field>
                <Field label="Role *">
                  <Select value={inviteForm.roleName} onChange={(e) => setInviteForm({ ...inviteForm, roleName: e.target.value as typeof inviteForm.roleName })}>
                    {HMS_ROLE_OPTIONS.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Hospital access">
                  <Select value={inviteForm.hospitalId} onChange={(e) => setInviteForm({ ...inviteForm, hospitalId: e.target.value, doctorProfileId: "" })}>
                    {hospitals.map((h) => (
                      <option key={h.id} value={h.id}>{h.code} · {h.name}</option>
                    ))}
                  </Select>
                </Field>
                {inviteForm.roleName === "Doctor" ? (
                  <Field label="Link to doctor profile (optional)">
                    <Select value={inviteForm.doctorProfileId} onChange={(e) => setInviteForm({ ...inviteForm, doctorProfileId: e.target.value })}>
                      <option value="">Create / link later in Doctors</option>
                      {unlinkedDoctors.filter((d) => d.primaryHospitalId === inviteForm.hospitalId).map((d) => (
                        <option key={d.id} value={d.id}>Dr {d.fullName} ({d.specialization})</option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
                <Field label={inviteForm.roleName === "MedicalSuperintendent" || inviteForm.roleName === "HospitalAdmin" ? "Work Email (Required for 2FA) *" : "Email or 10-digit Mobile *"}>
                  <Input value={inviteForm.contact} onChange={(e) => setInviteForm({ ...inviteForm, contact: e.target.value })} placeholder="doctor@hospital.in or 98XXXXXXXX" />
                </Field>
                <Button
                  variant="primary"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await inviteHmsStaffAction({ ...inviteForm, doctorProfileId: inviteForm.roleName === "Doctor" && inviteForm.doctorProfileId ? inviteForm.doctorProfileId : null });
                      if (toastR(r) && r.ok) {
                        const d = r.data as { inviteCode: string; tenantCode: string; name: string; loginMode: string };
                        setGeneratedCode({
                          code: d.inviteCode,
                          tenantCode: d.tenantCode,
                          name: d.name,
                          note: d.loginMode === "email_password" ? "Activates with Email + Password + 2FA" : "Activates with Employee ID + 4-digit PIN",
                        });
                        setInviteForm({ ...inviteForm, name: "", contact: "" });
                        router.refresh();
                      }
                    })
                  }
                >
                  <UserPlus size={15} /> Create Invite Code
                </Button>
                {generatedCode ? (
                  <div className="rounded-lg bg-teal-soft border border-teal-line p-3 text-[12.5px]">
                    <div className="font-semibold text-ink-strong">Share Join Credentials — {generatedCode.name}</div>
                    <div className="mt-1 font-mono">
                      Org Code: <strong>{generatedCode.tenantCode}</strong> · Invite: <strong>{generatedCode.code}</strong>
                    </div>
                    <div className="text-muted mt-1">{generatedCode.note} at <strong>/signin?view=join</strong></div>
                  </div>
                ) : null}
              </div>
            </Card>

            {canOrgManage ? (
              <Card className="p-4">
                <CardHead title="Create / Update Custom HMS Role" sub="Tailor granular HMS module permissions" className="px-0 pt-0" />
                <div className="flex flex-col gap-2.5">
                  <Field label="Role Name *">
                    <Input value={customRoleName} onChange={(e) => setCustomRoleName(e.target.value)} placeholder="ICUCoordinator" />
                  </Field>
                  <div className="max-h-48 overflow-auto border border-line rounded-md p-2 flex flex-col gap-1.5">
                    {HMS_PERMS.map((perm) => (
                      <Checkbox
                        key={perm}
                        label={`${perm} — ${HMS_PERM_LABEL[perm]}`}
                        checked={customRolePerms.includes(perm)}
                        onChange={(e) =>
                          setCustomRolePerms((prev) =>
                            e.target.checked ? [...prev, perm] : prev.filter((p) => p !== perm),
                          )
                        }
                      />
                    ))}
                  </div>
                  <Button
                    disabled={pending || !customRoleName.trim() || customRolePerms.length === 0}
                    onClick={() =>
                      start(async () => {
                        const r = await upsertCustomHmsRoleAction({ roleName: customRoleName, permissions: customRolePerms });
                        if (toastR(r)) {
                          setCustomRoleName("");
                          router.refresh();
                        }
                      })
                    }
                  >
                    <ShieldCheck size={15} /> Save Custom Role
                  </Button>
                </div>
              </Card>
            ) : null}
          </div>

          <div className="lg:col-span-2 flex flex-col gap-4">
            <Card>
              <CardHead title="Hospital Staff Directory & Permission Controls" sub="Change roles, suspend/reactivate accounts, revoke sessions, and apply per-user HMS permission overrides." />
              <div className="p-4 flex flex-col gap-3">
                {staffTeam.staff.map((u) => {
                  const isExpanded = expandedUserId === u.id;
                  return (
                    <div key={u.id} className="border border-line rounded-lg p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Users size={15} className="text-teal" />
                          <span className="font-semibold text-ink-strong">{u.name}</span>
                          {u.employeeNo ? <Badge tone="teal">{u.employeeNo}</Badge> : null}
                          <Badge tone={u.active ? "green" : "gray"}>{u.active ? "Active" : "Suspended"}</Badge>
                          <Badge tone={u.mfaEnabled ? "blue" : "gray"}>{u.mfaEnabled ? "2FA Enrolled" : u.mfaRequired ? "2FA Pending" : "PIN"}</Badge>
                        </div>
                        <span className="text-[12px] text-muted">{u.email ?? u.phone ?? "No contact"}</span>
                      </div>

                      {u.roleName !== "Owner" ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          <Select
                            className="w-52 h-[32px]"
                            value={u.roleName}
                            disabled={pending}
                            onChange={(e) =>
                              start(async () => {
                                const r = await updateHmsStaffAction({ userId: u.id, roleName: e.target.value });
                                if (toastR(r)) router.refresh();
                              })
                            }
                          >
                            {allRoleNames.map((rn) => (
                              <option key={rn} value={rn}>
                                {rn}
                              </option>
                            ))}
                          </Select>
                          {!u.isMe ? (
                            <Button
                              size="sm"
                              variant={u.active ? "danger-outline" : "primary"}
                              disabled={pending}
                              onClick={() =>
                                start(async () => {
                                  const r = await updateHmsStaffAction({ userId: u.id, active: !u.active });
                                  if (toastR(r)) router.refresh();
                                })
                              }
                            >
                              {u.active ? "Suspend" : "Reactivate"}
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                const r = await issueHmsStaffResetAction(u.id);
                                if (toastR(r) && r.ok) {
                                  const d = r.data as { inviteCode: string; tenantCode: string; name: string };
                                  setGeneratedCode({
                                    code: d.inviteCode,
                                    tenantCode: d.tenantCode,
                                    name: d.name,
                                    note: "Credential reset issued (sessions invalidated)",
                                  });
                                  router.refresh();
                                }
                              })
                            }
                          >
                            <KeyRound size={13} /> Reset PIN/Pwd
                          </Button>
                          <Button
                            size="sm"
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                const r = await updateHmsStaffAction({ userId: u.id, revokeSessions: true });
                                if (toastR(r)) router.refresh();
                              })
                            }
                          >
                            Revoke Sessions
                          </Button>
                          <Button size="sm" onClick={() => setExpandedUserId(isExpanded ? null : u.id)}>
                            {isExpanded ? "Hide Perms" : `Overrides (${u.permGrants.length}+ / ${u.permRevokes.length}-)`}
                          </Button>
                        </div>
                      ) : (
                        <div className="text-[12px] text-muted">Organization Owner holds full system authority.</div>
                      )}

                      {isExpanded && u.roleName !== "Owner" ? (
                        <div className="mt-2 pt-2 border-t border-row max-h-64 overflow-auto grid grid-cols-1 md:grid-cols-2 gap-1.5">
                          {HMS_PERMS.map((perm) => {
                            const mode = u.permGrants.includes(perm) ? "grant" : u.permRevokes.includes(perm) ? "revoke" : "default";
                            const inherited = u.rolePerms.includes(perm);
                            return (
                              <div key={perm} className="flex items-center justify-between gap-2 text-[12px] bg-subtle rounded px-2 py-1">
                                <div className="truncate" title={HMS_PERM_LABEL[perm]}>
                                  <span className="font-mono">{perm}</span>
                                  {inherited ? <span className="ml-1 text-teal">(role)</span> : null}
                                </div>
                                <Select
                                  className="w-24 h-[26px] text-[11.5px]"
                                  value={mode}
                                  disabled={pending}
                                  onChange={(e) =>
                                    start(async () => {
                                      const r = await setHmsUserPermAction({ userId: u.id, perm, mode: e.target.value });
                                      if (toastR(r)) router.refresh();
                                    })
                                  }
                                >
                                  <option value="default">Default</option>
                                  <option value="grant">Grant</option>
                                  <option value="revoke">Revoke</option>
                                </Select>
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </Card>

            {staffTeam.invites.length > 0 ? (
              <Card>
                <CardHead title="Pending Staff Invites & Resets" />
                <div className="p-4 flex flex-col gap-2">
                  {staffTeam.invites.map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between gap-2 text-[12.5px] border-b border-row pb-2">
                      <div>
                        <strong>{inv.name ?? "Staff"}</strong> · <Badge tone="teal">{inv.roleName}</Badge> · {inv.contact}
                      </div>
                      <div className="font-mono">
                        {inv.code} {inv.isReset ? "(reset)" : ""}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === "access" && canManage ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="p-4">
            <CardHead title="Assign Hospital & Department Scope" sub="Restrict staff to specific hospitals & clinical departments" className="px-0 pt-0" />
            <div className="flex flex-col gap-3">
              <Field label="Staff User">
                <Select value={accForm.userId} onChange={(e) => setAccForm({ ...accForm, userId: e.target.value })}>
                  {staffTeam.staff.map((u) => (
                    <option key={u.id} value={u.id}>{u.name} ({u.roleName})</option>
                  ))}
                </Select>
              </Field>
              <Field label="Hospital">
                <Select value={accForm.hospitalId} onChange={(e) => setAccForm({ ...accForm, hospitalId: e.target.value, departmentIds: [] })}>
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>{h.code} · {h.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Scope Level">
                <Select value={accForm.scopeType} onChange={(e) => setAccForm({ ...accForm, scopeType: e.target.value })}>
                  {ACCESS_SCOPES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </Select>
              </Field>
              {selectableDepts.length > 0 ? (
                <Field label={accForm.scopeType === "department" ? "Allowed Departments *" : "Department Filter (Optional)"}>
                  <div className="max-h-36 overflow-auto border border-line rounded-md p-2 flex flex-col gap-1">
                    {selectableDepts.map((d) => (
                      <Checkbox
                        key={d.id}
                        label={`${d.code} · ${d.name}`}
                        checked={accForm.departmentIds.includes(d.id)}
                        onChange={(e) =>
                          setAccForm((prev) => ({
                            ...prev,
                            departmentIds: e.target.checked
                              ? [...prev.departmentIds, d.id]
                              : prev.departmentIds.filter((id) => id !== d.id),
                          }))
                        }
                      />
                    ))}
                  </div>
                </Field>
              ) : null}
              <Checkbox
                label="Allow Emergency Break-Glass Override"
                checked={accForm.canBreakGlass}
                onChange={(e) => setAccForm({ ...accForm, canBreakGlass: e.target.checked })}
              />
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await grantHospitalAccessAction(accForm);
                    if (toastR(r)) router.refresh();
                  })
                }
              >
                Save Access Scope
              </Button>
            </div>
          </Card>

          <Card className="lg:col-span-2">
            <CardHead title="Assigned User Scopes" />
            <div className="overflow-auto">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="bg-subtle text-left text-muted border-b border-line">
                    <th className="px-3.5 py-2">User</th>
                    <th className="px-3.5 py-2">Hospital</th>
                    <th className="px-3.5 py-2">Scope & Departments</th>
                    <th className="px-3.5 py-2">Break-Glass</th>
                  </tr>
                </thead>
                <tbody>
                  {accesses.map((a) => (
                    <tr key={a.id} className="border-b border-row">
                      <td className="px-3.5 py-2 font-medium">{a.user.name} <span className="text-faint">({a.user.role.name})</span></td>
                      <td className="px-3.5 py-2">{a.hospital.code} · {a.hospital.name}</td>
                      <td className="px-3.5 py-2">
                        <Badge tone="blue">{a.scopeType}</Badge>
                        {a.departmentIds.length > 0 ? <span className="ml-1.5 text-[11.5px] text-muted">{a.departmentIds.length} dept(s)</span> : null}
                      </td>
                      <td className="px-3.5 py-2"><Badge tone={a.canBreakGlass ? "amber" : "gray"}>{a.canBreakGlass ? "Allowed" : "No"}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "breakglass" ? (
        <div className="flex flex-col gap-4">
          {canRequestBg && patients.length > 0 ? (
            <Card className="p-4">
              <CardHead title="Invoke Emergency Break-Glass Chart Override" sub="Every emergency override is time-bound and immediately logged for Medical Superintendent audit." className="px-0 pt-0" />
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                <Field label="Hospital *">
                  <Select value={bgForm.hospitalId} onChange={(e) => setBgForm({ ...bgForm, hospitalId: e.target.value })}>
                    {hospitals.map((h) => (
                      <option key={h.id} value={h.id}>{h.code} · {h.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Patient *">
                  <Select value={bgForm.patientId} onChange={(e) => setBgForm({ ...bgForm, patientId: e.target.value })}>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>{p.uhid} · {p.fullName}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Emergency Context *">
                  <Input value={bgForm.emergencyContext} onChange={(e) => setBgForm({ ...bgForm, emergencyContext: e.target.value })} placeholder="ER Code Blue / Trauma" />
                </Field>
                <Field label="Duration (mins)">
                  <Input type="number" min={15} max={240} value={bgForm.durationMinutes} onChange={(e) => setBgForm({ ...bgForm, durationMinutes: e.target.value })} />
                </Field>
                <div className="md:col-span-3">
                  <Field label="Clinical Justification *">
                    <Input value={bgForm.reason} onChange={(e) => setBgForm({ ...bgForm, reason: e.target.value })} placeholder="Unconscious trauma patient requiring urgent cross-department allergy & medication history" />
                  </Field>
                </div>
                <div className="flex items-end">
                  <Button
                    variant="danger-outline"
                    disabled={pending || bgForm.reason.trim().length < 10}
                    onClick={() =>
                      start(async () => {
                        const r = await requestBreakGlassAction({ ...bgForm, durationMinutes: Number(bgForm.durationMinutes) || 60 });
                        if (toastR(r)) {
                          setBgForm({ ...bgForm, reason: "" });
                          router.refresh();
                        }
                      })
                    }
                  >
                    <ShieldAlert size={15} /> Grant Break-Glass
                  </Button>
                </div>
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHead title="Break-Glass Emergency Access Events" sub="Every emergency chart override requires justification and supervisory review." />
            <div className="p-4 flex flex-col gap-3">
              {breakGlass.length === 0 ? (
                <div className="text-[13px] text-faint py-6 text-center">No break-glass events recorded.</div>
              ) : (
                breakGlass.map((b) => (
                  <div key={b.id} className="border border-line rounded-lg p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 font-semibold">
                        <ShieldAlert size={16} className="text-amber-600" />
                        <span>{b.patient.fullName} ({b.patient.uhid})</span>
                        <Badge tone="teal">{b.hospital.code}</Badge>
                        <Badge tone={b.reviewedAt ? "green" : "amber"}>{b.reviewedAt ? "Reviewed" : "Pending Review"}</Badge>
                      </div>
                      <span className="text-[12px] text-muted">
                        Expires: {new Date(b.expiresAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-[13px]">
                      <strong>{b.emergencyContext}:</strong> {b.reason}
                    </div>
                    {canReviewBg && !b.reviewedAt ? (
                      <div className="flex items-center gap-2 pt-1">
                        <Input
                          placeholder="Supervisor review note"
                          value={reviewNotes[b.id] ?? ""}
                          onChange={(e) => setReviewNotes({ ...reviewNotes, [b.id]: e.target.value })}
                        />
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const r = await reviewBreakGlassAction({
                                breakGlassId: b.id,
                                reviewNote: reviewNotes[b.id] || "Reviewed and verified emergency clinical need.",
                                revokeImmediately: false,
                              });
                              if (toastR(r)) router.refresh();
                            })
                          }
                        >
                          Approve & Close
                        </Button>
                        <Button
                          size="sm"
                          variant="danger-outline"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const r = await reviewBreakGlassAction({
                                breakGlassId: b.id,
                                reviewNote: reviewNotes[b.id] || "Revoked by compliance officer.",
                                revokeImmediately: true,
                              });
                              if (toastR(r)) router.refresh();
                            })
                          }
                        >
                          Revoke Now
                        </Button>
                      </div>
                    ) : b.reviewNote ? (
                      <div className="text-[12.5px] text-muted">Review note: {b.reviewNote}</div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "audit" ? (
        <Card>
          <CardHead title="Immutable Hash-Chained Audit Events" sub="Append-only SHA-256 chained audit trail." />
          <div className="overflow-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="bg-subtle text-left text-muted border-b border-line">
                  <th className="px-3.5 py-2">Timestamp</th>
                  <th className="px-3.5 py-2">Actor</th>
                  <th className="px-3.5 py-2">Action</th>
                  <th className="px-3.5 py-2">Entity</th>
                  <th className="px-3.5 py-2">Detail</th>
                  <th className="px-3.5 py-2">Hash</th>
                </tr>
              </thead>
              <tbody>
                {auditEvents.map((e) => (
                  <tr key={String(e.id)} className="border-b border-row">
                    <td className="px-3.5 py-2 whitespace-nowrap text-[12px] text-muted">{new Date(e.at).toLocaleString()}</td>
                    <td className="px-3.5 py-2">{e.userName ?? "System"}</td>
                    <td className="px-3.5 py-2 font-medium">{e.action}</td>
                    <td className="px-3.5 py-2 font-mono text-[12px]">{e.entity}</td>
                    <td className="px-3.5 py-2">{e.detail ?? "—"}</td>
                    <td className="px-3.5 py-2 font-mono text-[11px] text-faint">{e.hash.slice(0, 12)}…</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
