"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, Plus, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { ACCESS_SCOPES, DEPT_CATEGORIES } from "@/domain/hms/org/contracts";
import {
  createBuildingAction,
  createDepartmentAction,
  createHospitalAction,
  grantHospitalAccessAction,
  reviewBreakGlassAction,
} from "../actions";

type HospitalItem = {
  id: string;
  code: string;
  name: string;
  city: string | null;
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
  users,
  canManage,
  canReviewBg,
}: {
  hospitals: HospitalItem[];
  accesses: AccessItem[];
  breakGlass: BgItem[];
  auditEvents: AuditItem[];
  users: { id: string; name: string; email: string | null; role: { name: string } }[];
  canManage: boolean;
  canReviewBg: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"structure" | "access" | "breakglass" | "audit">("structure");

  const [hospForm, setHospForm] = useState({ code: "", name: "", city: "", state: "", bedCapacity: "100" });
  const [bldgForm, setBldgForm] = useState({ hospitalId: hospitals[0]?.id ?? "", code: "", name: "", floors: "3" });
  const [deptForm, setDeptForm] = useState({
    hospitalId: hospitals[0]?.id ?? "",
    buildingId: "",
    code: "",
    name: "",
    category: "clinical",
    floor: "",
  });
  const [accForm, setAccForm] = useState({
    userId: users[0]?.id ?? "",
    hospitalId: hospitals[0]?.id ?? "",
    scopeType: "hospital",
    canBreakGlass: false,
  });
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  return (
    <div className="flex flex-col gap-4">
      <Segmented
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        className="self-start bg-[#EEF0F2]"
        options={[
          { value: "structure", label: "Hospitals & Departments" },
          { value: "access", label: "User ABAC Scope" },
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
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-ink-strong">
                      <Building2 size={16} className="text-teal" />
                      <span>{h.name}</span>
                      <Badge tone="teal">{h.code}</Badge>
                    </div>
                    <span className="text-[12.5px] text-muted">{h.bedCapacity} beds · {h.buildings.length} buildings · {h.departments.length} departments</span>
                  </div>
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

      {tab === "access" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {canManage ? (
            <Card className="p-4">
              <CardHead title="Assign Hospital Scope" sub="Restrict staff to specific hospitals & enable break-glass privilege" className="px-0 pt-0" />
              <div className="flex flex-col gap-3">
                <Field label="Staff User">
                  <Select value={accForm.userId} onChange={(e) => setAccForm({ ...accForm, userId: e.target.value })}>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>{u.name} ({u.role.name})</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Hospital">
                  <Select value={accForm.hospitalId} onChange={(e) => setAccForm({ ...accForm, hospitalId: e.target.value })}>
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
          ) : null}
          <Card className={canManage ? "lg:col-span-2" : "lg:col-span-3"}>
            <CardHead title="Assigned User Scopes" />
            <div className="overflow-auto">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="bg-subtle text-left text-muted border-b border-line">
                    <th className="px-3.5 py-2">User</th>
                    <th className="px-3.5 py-2">Hospital</th>
                    <th className="px-3.5 py-2">Scope</th>
                    <th className="px-3.5 py-2">Break-Glass</th>
                  </tr>
                </thead>
                <tbody>
                  {accesses.map((a) => (
                    <tr key={a.id} className="border-b border-row">
                      <td className="px-3.5 py-2 font-medium">{a.user.name} <span className="text-faint">({a.user.role.name})</span></td>
                      <td className="px-3.5 py-2">{a.hospital.code} · {a.hospital.name}</td>
                      <td className="px-3.5 py-2"><Badge tone="blue">{a.scopeType}</Badge></td>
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
