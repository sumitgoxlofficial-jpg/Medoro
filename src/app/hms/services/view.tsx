"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { SERVICE_AREAS, STORE_TYPES } from "@/domain/hms/operations/contracts";
import {
  completeCssdCycleAction,
  completeServiceTicketAction,
  createCssdCycleAction,
  createServiceTicketAction,
  fileGrievanceAction,
  receiveStoreStockAction,
  recordBirthDeathAction,
  resolveGrievanceAction,
  upsertStaffRosterAction,
} from "../actions";

export function OperationsAndServicesView({
  hospitals,
  activeHospitalId,
  rosters,
  storeStocks,
  tickets,
  birthDeathRecords,
  grievances,
  cssdCycles = [],
  enquiryWards = [],
  enquiryInpatients = [],
}: {
  hospitals: { id: string; code: string; name: string }[];
  activeHospitalId: string | null;
  rosters: { id: string; staffCode: string; staffName: string; designation: string; shiftName: string; attendanceStatus: string; hrProfileId: string | null }[];
  storeStocks: {
    id: string;
    batchOrAssetTag: string;
    qtyOnHand: number;
    store: { code: string; name: string; storeType: string };
    item: { skuCode: string; name: string; category: string; reorderLevel: number };
  }[];
  tickets: { id: string; ticketNo: string; serviceArea: string; summary: string; priority: string; status: string; requestedBy: string }[];
  birthDeathRecords: { id: string; recordNo: string; recordType: string; fullName: string; gender: string; certificateNo: string | null }[];
  grievances: { id: string; grievanceNo: string; category: string; severity: string; description: string; aiSuggestedDept: string | null; status: string }[];
  cssdCycles?: {
    id: string;
    cycleNo: string;
    autoclaveUnit: string;
    packSummary: string;
    temperatureC: number;
    pressurePsi: number;
    durationMinutes: number;
    bioIndicatorPassed: boolean;
    status: string;
    operatorName: string;
    startedAt: Date | string;
  }[];
  enquiryWards?: {
    id: string;
    code: string;
    name: string;
    wardType: string;
    floor: string | null;
    totalBeds: number;
    availableBeds: number;
    occupiedBeds: number;
  }[];
  enquiryInpatients?: {
    id: string;
    ipdNo: string;
    status: string;
    admittedAt: Date | string;
    patient: { uhid: string; fullName: string };
    currentWard: { code: string; name: string; floor: string | null };
    currentBed: { bedCode: string };
    attendingDoctor: { fullName: string };
  }[];
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"tickets" | "cssd" | "enquiry" | "stores" | "mrd" | "grievances" | "hrms">("tickets");

  const [cssdModal, setCssdModal] = useState(false);
  const [cssdForm, setCssdForm] = useState({
    autoclaveUnit: "AUTO-01",
    packSummary: "General OT Laparotomy Pack x 4",
    temperatureC: 134,
    pressurePsi: 30,
    durationMinutes: 18,
    bioIndicatorPassed: true,
  });
  const [resolveGrvModal, setResolveGrvModal] = useState<string | null>(null);
  const [resolveGrvNotes, setResolveGrvNotes] = useState("");
  const [enquiryQuery, setEnquiryQuery] = useState("");

  const [ticketModal, setTicketModal] = useState(false);
  const [ticketForm, setTicketForm] = useState({ serviceArea: "cssd", summary: "", priority: "normal", assignedToName: "" });

  const [stockModal, setStockModal] = useState(false);
  const [stockForm, setStockForm] = useState({
    storeCode: "MAIN-STR",
    storeName: "Central Surgical Store",
    storeType: "main_store",
    skuCode: "",
    itemName: "",
    category: "consumable",
    batchOrAssetTag: "LOT-01",
    qtyOnHand: 50,
    reorderLevel: 10,
  });

  const [mrdModal, setMrdModal] = useState(false);
  const [mrdForm, setMrdForm] = useState({
    recordType: "birth",
    fullName: "",
    gender: "female",
    eventAt: new Date().toISOString().slice(0, 16),
    weightGrams: 3100,
    causeOfDeath: "",
  });

  const [grvModal, setGrvModal] = useState(false);
  const [grvForm, setGrvForm] = useState({ category: "waiting_time", severity: "medium", description: "" });

  const [rosterModal, setRosterModal] = useState(false);
  const [rosterForm, setRosterForm] = useState({
    staffCode: "",
    staffName: "",
    designation: "Staff Nurse",
    shiftName: "morning",
    rosterDate: new Date().toISOString().slice(0, 10),
    attendanceStatus: "present",
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {hospitals.length > 0 && (
          <Select value={activeHospitalId ?? ""} onChange={(e) => router.push(`/hms/services?hospitalId=${encodeURIComponent(e.target.value)}`)} className="w-64">
            {hospitals.map((h) => <option key={h.id} value={h.id}>{h.code} · {h.name}</option>)}
          </Select>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="primary" onClick={() => setTicketModal(true)}>New Service Ticket</Button>
          <Button size="sm" variant="outline" onClick={() => setCssdModal(true)}>Start CSSD Autoclave</Button>
          <Button size="sm" variant="outline" onClick={() => setStockModal(true)}>Add Store / Asset</Button>
          <Button size="sm" variant="outline" onClick={() => setMrdModal(true)}>Birth / Death MRD</Button>
          <Button size="sm" variant="outline" onClick={() => setGrvModal(true)}>Log Grievance</Button>
          <Button size="sm" variant="outline" onClick={() => setRosterModal(true)}>Add Staff Roster</Button>
        </div>
      </div>

      <Segmented
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        options={[
          { value: "tickets", label: `Support & BMW (${tickets.length})` },
          { value: "cssd", label: `CSSD Autoclave (${cssdCycles.length})` },
          { value: "enquiry", label: `Bed & Patient Enquiry (${enquiryInpatients.length})` },
          { value: "stores", label: `Stores & Assets (${storeStocks.length})` },
          { value: "mrd", label: `Birth & Death MRD (${birthDeathRecords.length})` },
          { value: "grievances", label: `Grievances (${grievances.length})` },
          { value: "hrms", label: `Staff Roster (${rosters.length})` },
        ]}
      />

      {tab === "tickets" && (
        <Card className="p-4">
          <CardHead title="CSSD, Diet, Biomedical Waste, Ambulance, Laundry & Maintenance Tickets" />
          <div className="flex flex-col gap-2 mt-3">
            {tickets.map((t) => (
              <div key={t.id} className="p-3 rounded-lg border border-line flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <div>
                  <span className="font-mono font-bold mr-2">{t.ticketNo}</span>
                  <Badge tone="teal">{t.serviceArea}</Badge>
                  <Badge tone={t.status === "completed" ? "green" : "amber"} className="ml-1.5">{t.status}</Badge>
                  <span className="ml-2 font-medium">{t.summary}</span>
                </div>
                {activeHospitalId && t.status !== "completed" && (
                  <Button
                    size="sm"
                    variant="soft"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await completeServiceTicketAction(activeHospitalId, t.id, "completed");
                        if (toastR(r) && r.ok) router.refresh();
                      })
                    }
                  >
                    Mark Completed
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "stores" && (
        <Card className="p-4">
          <CardHead title="Non-Pharma Stores, Consumables & Biomedical Assets" />
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-2 pr-3">Store</th>
                  <th className="py-2 pr-3">SKU / Item</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Batch / Asset Tag</th>
                  <th className="py-2">On Hand</th>
                </tr>
              </thead>
              <tbody>
                {storeStocks.map((s) => (
                  <tr key={s.id} className="border-b border-line/60">
                    <td className="py-2 pr-3">{s.store.code} · {s.store.name}</td>
                    <td className="py-2 pr-3 font-medium">{s.item.skuCode} · {s.item.name}</td>
                    <td className="py-2 pr-3">{s.item.category}</td>
                    <td className="py-2 pr-3 font-mono">{s.batchOrAssetTag}</td>
                    <td className="py-2">
                      <Badge tone={s.qtyOnHand <= s.item.reorderLevel ? "red" : "green"}>{s.qtyOnHand}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "mrd" && (
        <Card className="p-4">
          <CardHead title="Legal Birth & Death Registry (MRD Append-Only)" />
          <div className="flex flex-col gap-2 mt-3">
            {birthDeathRecords.map((b) => (
              <div key={b.id} className="p-2.5 border border-line rounded-lg flex items-center justify-between text-[13px]">
                <span><strong>{b.recordNo}</strong> · <Badge tone={b.recordType === "birth" ? "green" : "red"}>{b.recordType}</Badge> {b.fullName} ({b.gender})</span>
                <span className="font-mono text-mute">{b.certificateNo}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "grievances" && (
        <Card className="p-4">
          <CardHead title="Patient Grievance Management & Routing" />
          <div className="flex flex-col gap-2 mt-3">
            {grievances.map((g) => (
              <div key={g.id} className="p-3 border border-line rounded-lg flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <div>
                  <span className="font-mono font-bold mr-2">{g.grievanceNo}</span>
                  <Badge tone={g.status === "resolved" ? "green" : "amber"}>{g.status}</Badge>
                  <Badge tone="blue" className="ml-1.5">Route: {g.aiSuggestedDept ?? "Quality"}</Badge>
                  <div className="mt-1">{g.description}</div>
                </div>
                {activeHospitalId && g.status !== "resolved" && (
                  <Button
                    size="sm"
                    variant="soft"
                    disabled={pending}
                    onClick={() => {
                      setResolveGrvModal(g.id);
                      setResolveGrvNotes("");
                    }}
                  >
                    Resolve
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "cssd" && (
        <Card className="p-4">
          <CardHead title="CSSD Autoclave Sterilization Cycles" sub="Track steam autoclave batch parameters, biological indicators, and sterile release." />
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-2 pr-3">Cycle #</th>
                  <th className="py-2 pr-3">Autoclave / Load</th>
                  <th className="py-2 pr-3">Parameters</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {cssdCycles.length === 0 ? (
                  <tr><td colSpan={5} className="py-6 text-center text-mute">No CSSD sterilization cycles logged yet.</td></tr>
                ) : (
                  cssdCycles.map((c) => (
                    <tr key={c.id} className="border-b border-line/60">
                      <td className="py-2 pr-3 font-mono font-semibold">{c.cycleNo}</td>
                      <td className="py-2 pr-3">
                        <div className="font-medium">{c.autoclaveUnit} · {c.packSummary}</div>
                        <div className="text-[12px] text-mute">Operator: {c.operatorName}</div>
                      </td>
                      <td className="py-2 pr-3 font-mono text-[12px]">{c.temperatureC}°C · {c.pressurePsi} PSI · {c.durationMinutes}m</td>
                      <td className="py-2 pr-3">
                        <Badge tone={c.status === "sterile_released" ? "green" : c.status === "failed" ? "red" : "amber"}>{c.status}</Badge>
                      </td>
                      <td className="py-2 text-right">
                        {activeHospitalId && c.status === "running" && (
                          <div className="inline-flex gap-1.5">
                            <Button
                              size="sm"
                              variant="soft"
                              disabled={pending}
                              onClick={() =>
                                start(async () => {
                                  const r = await completeCssdCycleAction({
                                    hospitalId: activeHospitalId,
                                    cycleId: c.id,
                                    status: "sterile_released",
                                    bioIndicatorPassed: true,
                                  });
                                  if (toastR(r) && r.ok) router.refresh();
                                })
                              }
                            >
                              Release Sterile
                            </Button>
                            <Button
                              size="sm"
                              variant="danger-outline"
                              disabled={pending}
                              onClick={() =>
                                start(async () => {
                                  const r = await completeCssdCycleAction({
                                    hospitalId: activeHospitalId,
                                    cycleId: c.id,
                                    status: "failed",
                                    bioIndicatorPassed: false,
                                  });
                                  if (toastR(r) && r.ok) router.refresh();
                                })
                              }
                            >
                              Mark Failed
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "enquiry" && (
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <CardHead title="Live Ward & Bed Vacancy Enquiry" sub="Reception helpdesk occupancy overview." />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
              {enquiryWards.map((w) => (
                <div key={w.id} className="rounded-lg border border-line p-3 text-[13px]">
                  <div className="font-semibold">{w.name} ({w.code})</div>
                  <div className="text-[12px] text-mute">{w.wardType} {w.floor ? `· Floor ${w.floor}` : ""}</div>
                  <div className="mt-1.5 font-mono text-[12.5px]">
                    Avail: <strong className="text-teal">{w.availableBeds}</strong> / {w.totalBeds}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <CardHead title="Active Inpatient Location Enquiry" sub="Search admitted patient by Name, UHID, or IPD No for visitor/reception desk." className="p-0" />
              <Input
                value={enquiryQuery}
                onChange={(e) => setEnquiryQuery(e.target.value)}
                placeholder="Search UHID, name, ward..."
                className="w-64"
              />
            </div>
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-line text-left text-mute">
                    <th className="py-2 pr-3">IPD #</th>
                    <th className="py-2 pr-3">Patient</th>
                    <th className="py-2 pr-3">Ward / Floor / Bed</th>
                    <th className="py-2">Attending Consultant</th>
                  </tr>
                </thead>
                <tbody>
                  {enquiryInpatients
                    .filter((row) => {
                      const q = enquiryQuery.trim().toLowerCase();
                      if (!q) return true;
                      return `${row.ipdNo} ${row.patient.uhid} ${row.patient.fullName} ${row.currentWard.name} ${row.currentBed.bedCode}`
                        .toLowerCase()
                        .includes(q);
                    })
                    .map((row) => (
                      <tr key={row.id} className="border-b border-line/60">
                        <td className="py-2 pr-3 font-mono font-medium">{row.ipdNo}</td>
                        <td className="py-2 pr-3 font-medium">{row.patient.fullName} ({row.patient.uhid})</td>
                        <td className="py-2 pr-3">{row.currentWard.name} · Bed <Badge tone="blue">{row.currentBed.bedCode}</Badge></td>
                        <td className="py-2">Dr. {row.attendingDoctor.fullName}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === "hrms" && (
        <Card className="p-4">
          <CardHead title="Hospital Shift Roster (Linked to Medoro HRMS)" />
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Designation</th>
                  <th className="py-2 pr-3">Shift</th>
                  <th className="py-2 pr-3">Attendance</th>
                  <th className="py-2">HRMS Bridge</th>
                </tr>
              </thead>
              <tbody>
                {rosters.map((r) => (
                  <tr key={r.id} className="border-b border-line/60">
                    <td className="py-2 pr-3 font-mono">{r.staffCode}</td>
                    <td className="py-2 pr-3 font-medium">{r.staffName}</td>
                    <td className="py-2 pr-3">{r.designation}</td>
                    <td className="py-2 pr-3">{r.shiftName}</td>
                    <td className="py-2 pr-3"><Badge tone="teal">{r.attendanceStatus}</Badge></td>
                    <td className="py-2">{r.hrProfileId ? <Badge tone="green">Linked</Badge> : "HMS Only"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={ticketModal} onClose={() => setTicketModal(false)} title="Create Hospital Support Service Ticket">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await createServiceTicketAction({ hospitalId: activeHospitalId, ...ticketForm });
              if (toastR(r) && r.ok) {
                setTicketModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Service Area">
            <Select value={ticketForm.serviceArea} onChange={(e) => setTicketForm((p) => ({ ...p, serviceArea: e.target.value }))}>
              {SERVICE_AREAS.map((a) => <option key={a} value={a}>{a}</option>)}
            </Select>
          </Field>
          <Field label="Summary"><Textarea required rows={2} value={ticketForm.summary} onChange={(e) => setTicketForm((p) => ({ ...p, summary: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setTicketModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Submit Ticket</Button></div>
        </form>
      </Modal>

      <Modal open={stockModal} onClose={() => setStockModal(false)} title="Receive Store Consumable / Biomedical Asset">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await receiveStoreStockAction({ hospitalId: activeHospitalId, ...stockForm });
              if (toastR(r) && r.ok) {
                setStockModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <Field label="Store Code"><Input required value={stockForm.storeCode} onChange={(e) => setStockForm((p) => ({ ...p, storeCode: e.target.value }))} /></Field>
            <Field label="Store Type">
              <Select value={stockForm.storeType} onChange={(e) => setStockForm((p) => ({ ...p, storeType: e.target.value }))}>
                {STORE_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="SKU Code"><Input required value={stockForm.skuCode} onChange={(e) => setStockForm((p) => ({ ...p, skuCode: e.target.value }))} /></Field>
            <Field label="Item Name"><Input required value={stockForm.itemName} onChange={(e) => setStockForm((p) => ({ ...p, itemName: e.target.value }))} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Qty"><Input type="number" required value={stockForm.qtyOnHand} onChange={(e) => setStockForm((p) => ({ ...p, qtyOnHand: Number(e.target.value) }))} /></Field>
            <Field label="Batch / Asset Tag"><Input required value={stockForm.batchOrAssetTag} onChange={(e) => setStockForm((p) => ({ ...p, batchOrAssetTag: e.target.value }))} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setStockModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Save Stock</Button></div>
        </form>
      </Modal>

      <Modal open={mrdModal} onClose={() => setMrdModal(false)} title="Record Birth / Death Entry (MRD)">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await recordBirthDeathAction({ hospitalId: activeHospitalId, ...mrdForm });
              if (toastR(r) && r.ok) {
                setMrdModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <Field label="Record Type">
              <Select value={mrdForm.recordType} onChange={(e) => setMrdForm((p) => ({ ...p, recordType: e.target.value }))}>
                <option value="birth">Birth</option><option value="death">Death</option>
              </Select>
            </Field>
            <Field label="Gender">
              <Select value={mrdForm.gender} onChange={(e) => setMrdForm((p) => ({ ...p, gender: e.target.value }))}>
                <option value="female">Female</option><option value="male">Male</option><option value="other">Other</option>
              </Select>
            </Field>
          </div>
          <Field label="Full Name"><Input required value={mrdForm.fullName} onChange={(e) => setMrdForm((p) => ({ ...p, fullName: e.target.value }))} /></Field>
          {mrdForm.recordType === "death" && (
            <Field label="Cause of Death"><Input required value={mrdForm.causeOfDeath} onChange={(e) => setMrdForm((p) => ({ ...p, causeOfDeath: e.target.value }))} /></Field>
          )}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setMrdModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Save Record</Button></div>
        </form>
      </Modal>

      <Modal open={grvModal} onClose={() => setGrvModal(false)} title="Register Patient Grievance">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await fileGrievanceAction({ hospitalId: activeHospitalId, ...grvForm });
              if (toastR(r) && r.ok) {
                setGrvModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Category">
            <Select value={grvForm.category} onChange={(e) => setGrvForm((p) => ({ ...p, category: e.target.value }))}>
              <option value="waiting_time">Waiting Time</option><option value="billing">Billing</option><option value="clinical_care">Clinical Care</option><option value="pharmacy">Pharmacy</option><option value="lab">Lab</option><option value="facility">Facility</option>
            </Select>
          </Field>
          <Field label="Description"><Textarea required rows={3} value={grvForm.description} onChange={(e) => setGrvForm((p) => ({ ...p, description: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setGrvModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Submit Grievance</Button></div>
        </form>
      </Modal>

      <Modal open={rosterModal} onClose={() => setRosterModal(false)} title="Assign Staff Shift Roster">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await upsertStaffRosterAction({ hospitalId: activeHospitalId, ...rosterForm });
              if (toastR(r) && r.ok) {
                setRosterModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <Field label="Staff Code"><Input required value={rosterForm.staffCode} onChange={(e) => setRosterForm((p) => ({ ...p, staffCode: e.target.value }))} /></Field>
            <Field label="Staff Name"><Input required value={rosterForm.staffName} onChange={(e) => setRosterForm((p) => ({ ...p, staffName: e.target.value }))} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Designation"><Input required value={rosterForm.designation} onChange={(e) => setRosterForm((p) => ({ ...p, designation: e.target.value }))} /></Field>
            <Field label="Shift">
              <Select value={rosterForm.shiftName} onChange={(e) => setRosterForm((p) => ({ ...p, shiftName: e.target.value }))}>
                <option value="morning">Morning</option><option value="evening">Evening</option><option value="night">Night</option><option value="on_call">On Call</option>
              </Select>
            </Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRosterModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Save Roster</Button></div>
        </form>
      </Modal>

      <Modal open={cssdModal} onClose={() => setCssdModal(false)} title="Start CSSD Autoclave Sterilization Cycle">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await createCssdCycleAction({ hospitalId: activeHospitalId, ...cssdForm });
              if (toastR(r) && r.ok) {
                setCssdModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Autoclave Unit *"><Input required value={cssdForm.autoclaveUnit} onChange={(e) => setCssdForm((p) => ({ ...p, autoclaveUnit: e.target.value }))} /></Field>
          <Field label="Instrument / Linen Pack Summary *"><Textarea required rows={2} value={cssdForm.packSummary} onChange={(e) => setCssdForm((p) => ({ ...p, packSummary: e.target.value }))} /></Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Temp (°C)"><Input type="number" value={cssdForm.temperatureC} onChange={(e) => setCssdForm((p) => ({ ...p, temperatureC: Number(e.target.value) }))} /></Field>
            <Field label="Pressure (PSI)"><Input type="number" value={cssdForm.pressurePsi} onChange={(e) => setCssdForm((p) => ({ ...p, pressurePsi: Number(e.target.value) }))} /></Field>
            <Field label="Duration (min)"><Input type="number" value={cssdForm.durationMinutes} onChange={(e) => setCssdForm((p) => ({ ...p, durationMinutes: Number(e.target.value) }))} /></Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCssdModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>Start Cycle</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(resolveGrvModal)} onClose={() => setResolveGrvModal(null)} title="Resolve Patient Grievance">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId || !resolveGrvModal || !resolveGrvNotes.trim()) return;
            start(async () => {
              const r = await resolveGrievanceAction(activeHospitalId, resolveGrvModal, resolveGrvNotes.trim());
              if (toastR(r) && r.ok) {
                setResolveGrvModal(null);
                setResolveGrvNotes("");
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Resolution Remarks / Corrective Action *">
            <Textarea required rows={3} value={resolveGrvNotes} onChange={(e) => setResolveGrvNotes(e.target.value)} placeholder="Describe verified corrective action taken with the department..." />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResolveGrvModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending || !resolveGrvNotes.trim()}>Confirm Resolution</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
