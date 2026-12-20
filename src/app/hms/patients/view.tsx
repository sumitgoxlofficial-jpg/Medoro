"use client";

import { AbdmQr } from "@/components/abdm-qr";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, GitMerge, Plus, Search, Siren } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHead, Empty } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { BLOOD_GROUPS, GENDERS, PATIENT_CATEGORIES } from "@/domain/hms/patient/contracts";
import {
  checkDuplicatePatientAction,
  registerPatientAction,
  returningPatientAction,
  requestMergeAction,
  reviewMergeAction,
} from "../actions";

type PatientRow = {
  id: string;
  uhid: string;
  fullName: string;
  phone: string | null;
  gender: string;
  bloodGroup: string;
  dob: Date | string | null;
  patientCategory: string;
  employeeHealthId: string | null;
  status: string;
  registeredHospital: { id: string; code: string; name: string };
};

type MergeReqRow = {
  id: string;
  matchScore: number;
  matchReasons: string[];
  status: string;
  requestNote: string | null;
  reviewNote: string | null;
  sourcePatient: { id: string; uhid: string; fullName: string; phone: string | null };
  targetPatient: { id: string; uhid: string; fullName: string; phone: string | null };
};

export function PatientsView({
  abdmHospitals = [],
  patients,
  hospitals,
  mergeRequests,
  initialQuery,
  initialCategory,
  canRegister,
  canMerge,
}: {
  abdmHospitals?: string[];
  patients: PatientRow[];
  hospitals: { id: string; code: string; name: string }[];
  mergeRequests: MergeReqRow[];
  initialQuery: string;
  initialCategory: string;
  canRegister: boolean;
  canMerge: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"registry" | "merges">("registry");
  const [q, setQ] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [regOpen, setRegOpen] = useState<false | "standard" | "emergency">(false);
  const [mergeOpen, setMergeOpen] = useState(false);

  const [dups, setDups] = useState<{ patientId: string; uhid: string; fullName: string; score: number; reasons: string[] }[]>([]);
  const emptyRegistration = {
    hospitalId: hospitals[0]?.id ?? "",
    firstName: "",
    middleName: "",
    lastName: "",
    dob: "",
    ageYears: "",
    revisitUhid: "",
    gender: "unknown",
    bloodGroup: "unknown",
    phone: "",
    city: "",
    state: "",
    abhaNumber: "",
    abhaAddress: "",
    aadhaarLast4: "",
    patientCategory: "general",
    employeeHealthId: "",
    employeeNumber: "",
    sponsorName: "",
    relationshipToEmployee: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    allowPotentialDuplicate: false,
  };
  const [form, setForm] = useState(emptyRegistration);
  const closeRegistration = () => {
    setRegOpen(false);
    setDups([]);
    setForm(emptyRegistration);
  };

  const [mergeForm, setMergeForm] = useState({
    hospitalId: hospitals[0]?.id ?? "",
    sourcePatientId: "",
    targetPatientId: "",
    requestNote: "",
  });

  const applyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (category !== "all") p.set("category", category);
    router.push(`/hms/patients${p.size ? `?${p}` : ""}`);
  };

  const runDupCheck = () =>
    start(async () => {
      const fullName = [form.firstName, form.middleName, form.lastName].filter(Boolean).join(" ");
      const r = await checkDuplicatePatientAction({
        fullName,
        phone: form.phone,
        dob: form.dob,
        abhaNumber: form.abhaNumber,
        employeeHealthId: form.employeeHealthId,
        aadhaarLast4: form.aadhaarLast4,
      });
      if (r.ok) setDups(r.data);
    });

  const openReturning = () => start(async () => {
    const r = await returningPatientAction({
      hospitalId: form.hospitalId, uhid: form.revisitUhid,
      fullName: [form.firstName, form.middleName, form.lastName].filter(Boolean).join(" "),
      dob: form.dob, gender: form.gender, phone: form.phone,
      abhaNumber: form.abhaNumber, abhaAddress: form.abhaAddress,
    });
    if (toastR(r) && r.ok) {
      closeRegistration();
      router.push(`/hms/patients/${r.data.id}`);
    }
  });

  const submitRegistration = () =>
    start(async () => {
      const isEmerg = regOpen === "emergency";
      const r = await registerPatientAction({
        ...form,
        ageYears: form.ageYears ? Number(form.ageYears) : undefined,
        isUnknownEmergency: isEmerg,
      });
      if (toastR(r) && r.ok) {
        closeRegistration();
        router.push(`/hms/patients/${r.data.id}`);
      }
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Segmented
          value={tab}
          onChange={(v) => setTab(v as typeof tab)}
          className="bg-[#EEF0F2]"
          options={[
            { value: "registry", label: `Patient Registry (${patients.length})` },
            { value: "merges", label: `Merge Approvals (${mergeRequests.filter((m) => m.status === "pending").length})` },
          ]}
        />
        <div className="flex items-center gap-2 flex-wrap">
          {canRegister ? (
            <>
              <Button variant="outline" onClick={() => setMergeOpen(true)}>
                <GitMerge size={15} /> Request Merge
              </Button>
              <Button variant="danger-outline" onClick={() => setRegOpen("emergency")}>
                <Siren size={15} /> Emergency Quick Reg
              </Button>
              <Button variant="primary" onClick={() => setRegOpen("standard")}>
                <Plus size={15} /> Register Patient
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {tab === "registry" ? (
        <>
          <form onSubmit={applyFilter} className="flex gap-2.5 items-center flex-wrap">
            <div className="relative flex-1 min-w-[240px] max-w-[460px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-fainter" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search UHID, name, phone, ABHA, Employee Health ID…"
                className="pl-9"
              />
            </div>
            <Select className="w-48" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All Categories</option>
              {PATIENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c.replace("_", " ")}</option>
              ))}
            </Select>
            <Button type="submit" variant="outline">Search</Button>
          </form>

          <Card className="overflow-auto">
            {patients.length > 0 ? (
              <table className="w-full border-collapse text-[13.5px]">
                <thead>
                  <tr className="bg-subtle text-left text-[12px] text-muted border-b border-line">
                    <th className="px-4 py-2.5">UHID</th>
                    <th className="px-4 py-2.5">Patient Name</th>
                    <th className="px-4 py-2.5">Gender / Blood</th>
                    <th className="px-4 py-2.5">Phone</th>
                    <th className="px-4 py-2.5">Category / Employee ID</th>
                    <th className="px-4 py-2.5">Hospital</th>
                    <th className="px-4 py-2.5 text-right">Chart</th>
                  </tr>
                </thead>
                <tbody>
                  {patients.map((p) => (
                    <tr key={p.id} className="border-b border-row hover:bg-page/60">
                      <td className="px-4 py-2.5 font-mono font-semibold text-teal">{p.uhid}</td>
                      <td className="px-4 py-2.5 font-medium">{p.fullName}</td>
                      <td className="px-4 py-2.5 text-muted">{p.gender} · {p.bloodGroup}</td>
                      <td className="px-4 py-2.5 tnum">{p.phone ?? "—"}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={p.patientCategory === "emergency" ? "red" : "gray"}>{p.patientCategory}</Badge>
                        {p.employeeHealthId ? <span className="ml-1.5 font-mono text-[12px] text-muted">{p.employeeHealthId}</span> : null}
                      </td>
                      <td className="px-4 py-2.5 text-muted">{p.registeredHospital.code}</td>
                      <td className="px-4 py-2.5 text-right">
                        <Link href={`/hms/patients/${p.id}`} className="text-teal font-medium no-underline hover:underline">
                          Open EHR →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty
                title="No matching patients"
                body="Register a patient to generate a unique UHID, QR code, and longitudinal electronic health record."
              />
            )}
          </Card>
        </>
      ) : (
        <Card>
          <CardHead title="Duplicate Merge Approval Queue" sub="Merges transfer clinical records without deleting history and require approval." />
          <div className="p-4 flex flex-col gap-3">
            {mergeRequests.length === 0 ? (
              <div className="text-[13px] text-faint py-6 text-center">No merge requests found.</div>
            ) : (
              mergeRequests.map((m) => (
                <div key={m.id} className="border border-line rounded-lg p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="font-medium">
                      Merge <span className="font-mono text-teal">{m.sourcePatient.uhid}</span> ({m.sourcePatient.fullName}) →{" "}
                      <span className="font-mono text-teal">{m.targetPatient.uhid}</span> ({m.targetPatient.fullName})
                    </div>
                    <Badge tone={m.status === "approved" ? "green" : m.status === "rejected" ? "red" : "amber"}>
                      {m.status} · score {m.matchScore}%
                    </Badge>
                  </div>
                  <div className="text-[12.5px] text-muted">
                    Reasons: {m.matchReasons.join(", ")} · Note: {m.requestNote ?? "—"}
                  </div>
                  {canMerge && m.status === "pending" ? (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={pending}
                        onClick={() =>
                          start(async () => {
                            const r = await reviewMergeAction({
                              mergeRequestId: m.id,
                              hospitalId: hospitals[0]?.id ?? "",
                              decision: "approve",
                              reviewNote: "Verified duplicate UHIDs and approved merge.",
                            });
                            if (toastR(r)) router.refresh();
                          })
                        }
                      >
                        Approve Merge
                      </Button>
                      <Button
                        size="sm"
                        variant="danger-outline"
                        disabled={pending}
                        onClick={() =>
                          start(async () => {
                            const r = await reviewMergeAction({
                              mergeRequestId: m.id,
                              hospitalId: hospitals[0]?.id ?? "",
                              decision: "reject",
                              reviewNote: "Distinct individuals; merge rejected.",
                            });
                            if (toastR(r)) router.refresh();
                          })
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {regOpen ? (
        <Modal
          open
          width={680}
          onClose={closeRegistration}
          title={regOpen === "emergency" ? "Emergency Quick Registration" : "Register New Patient"}
          sub={
            regOpen === "emergency"
              ? "Fast casualty UHID issuance for unidentified or critical patients."
              : "Generates organization-wide UHID and QR identification."
          }
          footer={
            <>
              {regOpen === "standard" ? (
                <Button onClick={runDupCheck} disabled={pending}>Check Duplicates</Button>
              ) : null}
              <Button onClick={closeRegistration}>Cancel</Button>
              <Button variant="primary" disabled={pending || !!form.revisitUhid.trim()} onClick={submitRegistration}>
                {pending ? "Registering…" : "Register & Issue UHID"}
              </Button>
            </>
          }
        >
          {regOpen === "standard" && abdmHospitals.includes(form.hospitalId) && (
            <AbdmQr key={form.hospitalId} apply={draft => {
              setDups([]);
              setForm({ ...emptyRegistration, hospitalId: form.hospitalId, ...draft });
            }} />
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <Field label="Hospital *">
              <Select value={form.hospitalId} onChange={(e) => setForm({ ...form, hospitalId: e.target.value, revisitUhid: "" })}>
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>{h.code} · {h.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="First Name *">
              <Input
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                placeholder={regOpen === "emergency" ? "Unknown Male / Casualty" : "Aarav"}
              />
            </Field>
            <Field label="Last Name">
              <Input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} placeholder="Sharma" />
            </Field>
            <Field label="Gender">
              <Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                {GENDERS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </Select>
            </Field>
            <Field label="Blood Group">
              <Select value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>
                {BLOOD_GROUPS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </Select>
            </Field>
            <Field label="Date of Birth">
              <Input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
            </Field>
            <Field label="Mobile Phone">
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="9876543210" />
            </Field>
            <Field label="Patient Category">
              <Select value={form.patientCategory} onChange={(e) => setForm({ ...form, patientCategory: e.target.value })}>
                {PATIENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c.replace("_", " ")}</option>
                ))}
              </Select>
            </Field>
            <Field label="Employee Health ID">
              <Input value={form.employeeHealthId} onChange={(e) => setForm({ ...form, employeeHealthId: e.target.value })} placeholder="EMP-HLTH-..." />
            </Field>
            <Field label="ABHA address (optional)">
              <Input value={form.abhaAddress} onChange={e => setForm({ ...form, abhaAddress: e.target.value })} placeholder="Self-reported address" />
            </Field>
            <Field label="ABHA number (optional, unverified)">
              <Input value={form.abhaNumber} onChange={(e) => setForm({ ...form, abhaNumber: e.target.value })} placeholder="14-digit ABHA" />
            </Field>
            <Field label="Aadhaar Last 4">
              <Input maxLength={4} value={form.aadhaarLast4} onChange={(e) => setForm({ ...form, aadhaarLast4: e.target.value })} placeholder="1234" />
            </Field>
            <Field label="Emergency Contact Phone">
              <Input value={form.emergencyContactPhone} onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })} />
            </Field>
          </div>
          {regOpen === "standard" && abdmHospitals.includes(form.hospitalId) && (
            <section className="mt-3 grid gap-2 rounded-lg border border-line p-3">
              <strong>Returning patient · ABHA sandbox</strong>
              <p>Enter the name, date of birth, gender, mobile and previously verified test ABHA number above. An exact match opens the existing chart without creating a patient or visit.</p>
              <Field label="Existing UHID (if known)">
                <Input value={form.revisitUhid} onChange={e => setForm({ ...form, revisitUhid: e.target.value })} />
              </Field>
              <Button type="button" disabled={pending || !form.dob || !form.phone || !form.firstName ||
                form.gender === "unknown" || !form.abhaNumber} onClick={openReturning}>Open matching UHID</Button>
            </section>
          )}
          {dups.length > 0 ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-[12.5px]">
              <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                <AlertTriangle size={15} /> Potential Duplicates Detected
              </div>
              <ul className="mt-1.5 list-disc pl-5 space-y-1 text-amber-900">
                {dups.map((d) => (
                  <li key={d.patientId}>
                    <strong>{d.fullName}</strong> ({d.uhid}) — {d.score}% ({d.reasons.join(", ")})
                  </li>
                ))}
              </ul>
              <Checkbox
                className="mt-2"
                label="I verified this is a distinct patient and want to proceed."
                checked={form.allowPotentialDuplicate}
                onChange={(e) => setForm({ ...form, allowPotentialDuplicate: e.target.checked })}
              />
            </div>
          ) : null}
        </Modal>
      ) : null}

      {mergeOpen ? (
        <Modal
          open
          width={520}
          onClose={() => setMergeOpen(false)}
          title="Request Duplicate Patient Merge"
          sub="Source UHID records will transfer into Target UHID after approval."
          footer={
            <>
              <Button onClick={() => setMergeOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending || !mergeForm.sourcePatientId || !mergeForm.targetPatientId}
                onClick={() =>
                  start(async () => {
                    const r = await requestMergeAction(mergeForm);
                    if (toastR(r)) {
                      setMergeOpen(false);
                      router.refresh();
                    }
                  })
                }
              >
                Submit Merge Request
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <Field label="Source Patient (will be marked merged)">
              <Select value={mergeForm.sourcePatientId} onChange={(e) => setMergeForm({ ...mergeForm, sourcePatientId: e.target.value })}>
                <option value="">Select source patient…</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.uhid} · {p.fullName}</option>
                ))}
              </Select>
            </Field>
            <Field label="Target Patient (surviving UHID)">
              <Select value={mergeForm.targetPatientId} onChange={(e) => setMergeForm({ ...mergeForm, targetPatientId: e.target.value })}>
                <option value="">Select target patient…</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.uhid} · {p.fullName}</option>
                ))}
              </Select>
            </Field>
            <Field label="Reason for Merge *">
              <Input
                value={mergeForm.requestNote}
                onChange={(e) => setMergeForm({ ...mergeForm, requestNote: e.target.value })}
                placeholder="Duplicate registration at casualty and OPD"
              />
            </Field>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
