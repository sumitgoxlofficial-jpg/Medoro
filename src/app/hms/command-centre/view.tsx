"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Cpu, RefreshCw, Sparkles } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { AI_CLINICAL_DISCLAIMER, type AiAssistResponse } from "@/domain/hms/ai/contracts";
import { flushHmsNotificationsAction, flushHmsOutboxAction, registerSyncNodeAction, runHmsAiAssistAction } from "../actions";

function inr(p: bigint | number) {
  return `₹${(Number(p) / 100).toFixed(2)}`;
}

export function CommandCentreView({
  metrics,
  aiLogs,
  notifications,
  syncNodes,
  syncBatches,
  patients,
  canAi,
  canSync,
  canCommand,
}: {
  metrics: {
    hospitals: { id: string; code: string; name: string }[];
    filters: { hospitalId: string | null; departmentId: string | null; fromDate: string; toDate: string };
    kpis: {
      totalRegisteredPatients: number;
      opdAppointmentCount: number;
      ipdActiveCount: number;
      pendingDischarges: number;
      emergencyActiveCount: number;
      totalBeds: number;
      availableBeds: number;
      occupiedBeds: number;
      icuTotalBeds: number;
      icuOccupiedBeds: number;
      doctorsActive: number;
      pendingLabOrders: number;
      avgLabTatMinutes: number;
      pendingPharmacyRx: number;
      otActiveOrScheduled: number;
      billedPaise: bigint;
      collectedPaise: bigint;
      corporateCoveredPaise: bigint;
      invoiceCount: number;
      lowStockAlertCount: number;
      staffOnRosterCount: number;
      openGrievances: number;
      pendingPreRegs?: number;
    };
    outboxSummary?: { pending: number; dispatched: number; failed: number };
    departmentWorkload: { id: string; code: string; name: string; category: string; opdVisits: number; activeInpatients: number; openGrievances: number }[];
  } | null;
  aiLogs: { id: string; capability: string; provider: string; modelName: string; draftOutput: string; isDraft: boolean; createdAt: Date | string }[];
  notifications: { id: string; channel: string; recipient: string; eventType: string; message: string; status: string; createdAt: Date | string; patient: { uhid: string; fullName: string } | null }[];
  syncNodes: { id: string; nodeCode: string; nodeType: string; softwareVersion: string; lastCursorSeq: bigint; status: string }[];
  syncBatches: { id: string; direction: string; recordCount: number; conflictPolicy: string; payloadSha256: string; status: string; node: { nodeCode: string } }[];
  patients: { id: string; uhid: string; fullName: string }[];
  canAi: boolean;
  canSync: boolean;
  canCommand: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"command" | "ai" | "notifications" | "sync">("command");

  const [capability, setCapability] = useState("opd_wait_forecast");
  const [patientId, setPatientId] = useState("");
  const [inputText, setInputText] = useState("");
  const [latestDraft, setLatestDraft] = useState<AiAssistResponse | null>(null);

  const [nodeCode, setNodeCode] = useState("ONPREM-HOSP-01");
  const [nodeType, setNodeType] = useState("on_premise_server");

  const activeHospitalId = metrics?.filters.hospitalId ?? metrics?.hospitals[0]?.id ?? undefined;

  return (
    <div className="flex flex-col gap-5">
      {metrics && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={metrics.filters.hospitalId ?? ""}
              onChange={(e) => router.push(`/hms/command-centre?hospitalId=${encodeURIComponent(e.target.value)}`)}
              className="w-64"
            >
              <option value="">All Authorized Hospitals</option>
              {metrics.hospitals.map((h) => (
                <option key={h.id} value={h.id}>{h.code} · {h.name}</option>
              ))}
            </Select>
            <Badge tone="teal">Window: {metrics.filters.fromDate} → {metrics.filters.toDate}</Badge>
          </div>
          <Button size="sm" variant="outline" onClick={() => router.refresh()}>
            <RefreshCw size={14} /> Refresh Live DB Metrics
          </Button>
        </div>
      )}

      <Segmented
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        options={[
          { value: "command", label: "Command Centre KPIs" },
          { value: "ai", label: `AI Intelligence (${aiLogs.length})` },
          ...(canCommand ? [{ value: "notifications", label: `Notifications (${notifications.length})` }] : []),
          { value: "sync", label: `Hybrid On-Prem / Cloud Sync (${syncNodes.length})` },
        ]}
      />

      {tab === "command" && metrics && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 bg-white border border-line rounded-xl shadow-[0_1px_2px_rgba(16,24,40,.04)] overflow-hidden">
            <div style={{ ["--d" as string]: 0 }} className="app-up app-tile app-kpi p-3.5 border-r border-b border-line-soft"><div className="text-[11.5px] text-mute">Registered Patients</div><div className="text-[22px] font-bold tnum">{metrics.kpis.totalRegisteredPatients}</div></div>
            <div style={{ ["--d" as string]: 1 }} className="app-up app-tile app-kpi p-3.5 border-r border-b border-line-soft"><div className="text-[11.5px] text-mute">OPD Visits</div><div className="text-[22px] font-bold tnum">{metrics.kpis.opdAppointmentCount}</div></div>
            <div style={{ ["--d" as string]: 2 }} className="app-up app-tile app-kpi p-3.5 border-r border-b border-line-soft"><div className="text-[11.5px] text-mute">IPD Active</div><div className="text-[22px] font-bold tnum">{metrics.kpis.ipdActiveCount}</div></div>
            <div style={{ ["--d" as string]: 3, ["--accent" as string]: "#C0362C" }} className="app-up app-tile app-kpi p-3.5 border-r border-b border-line-soft"><div className="text-[11.5px] text-mute">Emergency Active</div><div className="text-[22px] font-bold text-bad tnum">{metrics.kpis.emergencyActiveCount}</div></div>
            <div style={{ ["--d" as string]: 4 }} className="app-up app-tile app-kpi p-3.5 border-r border-b border-line-soft"><div className="text-[11.5px] text-mute">Beds Avail / Total</div><div className="text-[22px] font-bold tnum">{metrics.kpis.availableBeds} / {metrics.kpis.totalBeds}</div></div>
            <div style={{ ["--d" as string]: 5, ["--accent" as string]: "#2459C9" }} className="app-up app-tile app-kpi p-3.5 border-b border-line-soft"><div className="text-[11.5px] text-mute">ICU Occupied / Total</div><div className="text-[22px] font-bold tnum">{metrics.kpis.icuOccupiedBeds} / {metrics.kpis.icuTotalBeds}</div></div>
            <div style={{ ["--d" as string]: 6 }} className="app-up app-tile app-kpi p-3.5 border-r border-b border-line-soft"><div className="text-[11.5px] text-mute">Active Doctors</div><div className="text-[22px] font-bold tnum">{metrics.kpis.doctorsActive}</div></div>
            <div style={{ ["--d" as string]: 7 }} className="app-up app-tile app-kpi p-3.5 border-r border-b border-line-soft"><div className="text-[11.5px] text-mute">Pending Labs / TAT</div><div className="text-[22px] font-bold tnum">{metrics.kpis.pendingLabOrders} ({metrics.kpis.avgLabTatMinutes}m)</div></div>
            <div style={{ ["--d" as string]: 8 }} className="app-up app-tile app-kpi p-3.5 border-r border-b border-line-soft"><div className="text-[11.5px] text-mute">Pharmacy Queue</div><div className="text-[22px] font-bold tnum">{metrics.kpis.pendingPharmacyRx}</div></div>
            <div style={{ ["--d" as string]: 9 }} className="app-up app-tile app-kpi p-3.5 border-r border-b border-line-soft"><div className="text-[11.5px] text-mute">OT Cases / Pending D/C</div><div className="text-[22px] font-bold tnum">{metrics.kpis.otActiveOrScheduled} / {metrics.kpis.pendingDischarges}</div></div>
            <div style={{ ["--d" as string]: 10 }} className="app-up app-tile app-kpi p-3.5 border-r border-b border-line-soft"><div className="text-[11.5px] text-mute">Billed / Collected</div><div className="text-[17px] font-bold font-mono">{inr(metrics.kpis.billedPaise)} / {inr(metrics.kpis.collectedPaise)}</div></div>
            <div style={{ ["--d" as string]: 11 }} className="app-up app-tile app-kpi p-3.5 border-b border-line-soft"><div className="text-[11.5px] text-mute">Low Stock / Grievances</div><div className="text-[22px] font-bold tnum">{metrics.kpis.lowStockAlertCount} / {metrics.kpis.openGrievances}</div></div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="app-up app-card p-4 lg:col-span-2 [--d:2]">
              <CardHead title="Department OPD vs IPD Load" sub="Live department transaction volume across selected filters" />
              <div className="h-[220px] w-full mt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.departmentWorkload.map((d) => ({ name: d.code, OPD: d.opdVisits, IPD: d.activeInpatients, Grievances: d.openGrievances }))} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5EAE9" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#4B535B" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: "#6B737B" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #D5DBDA", fontSize: 12.5 }} />
                    <Bar dataKey="OPD" fill="#14B8A6" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="IPD" fill="#0B5E5B" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="Grievances" fill="#C0362C" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="app-up app-card p-4 [--d:3]">
              <CardHead title="Bed & ICU Utilization" sub={`${metrics.kpis.occupiedBeds} occupied · ${metrics.kpis.availableBeds} available`} />
              <div className="h-[190px] w-full mt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: "Available", value: Math.max(0, metrics.kpis.availableBeds), color: "#8FD3C6" },
                        { name: "Ward Occupied", value: Math.max(0, metrics.kpis.occupiedBeds - metrics.kpis.icuOccupiedBeds), color: "#0B5E5B" },
                        { name: "ICU Occupied", value: Math.max(0, metrics.kpis.icuOccupiedBeds), color: "#C0362C" },
                      ].filter((x) => x.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={74}
                      paddingAngle={3}
                    >
                      {[
                        { name: "Available", value: Math.max(0, metrics.kpis.availableBeds), color: "#8FD3C6" },
                        { name: "Ward Occupied", value: Math.max(0, metrics.kpis.occupiedBeds - metrics.kpis.icuOccupiedBeds), color: "#0B5E5B" },
                        { name: "ICU Occupied", value: Math.max(0, metrics.kpis.icuOccupiedBeds), color: "#C0362C" },
                      ]
                        .filter((x) => x.value > 0)
                        .map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #D5DBDA", fontSize: 12.5 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card className="p-4">
            <CardHead title="Department Workload Drill-Down" sub="Real-time OPD, inpatient census & open grievance breakdown by department" />
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-line text-left text-mute">
                    <th className="py-2 pr-3">Code</th>
                    <th className="py-2 pr-3">Department</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">OPD Visits</th>
                    <th className="py-2 pr-3">Active IPD</th>
                    <th className="py-2">Open Grievances</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.departmentWorkload.map((d) => (
                    <tr key={d.id} className="border-b border-line/60">
                      <td className="py-2 pr-3 font-mono">{d.code}</td>
                      <td className="py-2 pr-3 font-medium">{d.name}</td>
                      <td className="py-2 pr-3">{d.category}</td>
                      <td className="py-2 pr-3 font-mono">{d.opdVisits}</td>
                      <td className="py-2 pr-3 font-mono">{d.activeInpatients}</td>
                      <td className="py-2 font-mono">{d.openGrievances}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === "ai" && (
        <div className="flex flex-col gap-4">
          <div className="p-3 rounded-lg border border-amber-300 bg-warn-bg text-[12.5px] text-warn flex items-center gap-2">
            <AlertTriangle size={16} />
            <span>{AI_CLINICAL_DISCLAIMER}</span>
          </div>

          {canAi && (
            <Card className="p-4">
              <CardHead title="Run ABAC-Protected AI Assistance Draft" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                <Field label="Capability">
                  <Select value={capability} onChange={(e) => setCapability(e.target.value)}>
                    <option value="opd_wait_forecast">OPD Waiting-Time Prediction</option>
                    <option value="bed_forecast">Bed Occupancy Forecast</option>
                    <option value="stock_forecast">Store & Inventory Replenishment Forecast</option>
                    <option value="clinical_summary">Patient Chart Summary Draft (ABAC RAG)</option>
                    <option value="soap_draft">Voice / Clinical SOAP Documentation Draft</option>
                    <option value="grievance_triage">Grievance Auto-Classification & Routing</option>
                  </Select>
                </Field>
                <Field label="Patient Scope (Required for Clinical Summary RAG)">
                  <Select value={patientId} onChange={(e) => setPatientId(e.target.value)}>
                    <option value="">None (Hospital Operations)</option>
                    {patients.map((pt) => <option key={pt.id} value={pt.id}>{pt.uhid} · {pt.fullName}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Notes / Dictation / Query" className="mt-3">
                <Textarea rows={2} value={inputText} onChange={(e) => setInputText(e.target.value)} placeholder="Enter clinical dictation, grievance description, or summarization focus..." />
              </Field>
              <div className="flex justify-end mt-3">
                <Button
                  variant="primary"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await runHmsAiAssistAction({
                        hospitalId: activeHospitalId ?? null,
                        patientId: patientId || null,
                        capability,
                        inputText,
                      });
                      if (toastR(r) && r.ok) {
                        setLatestDraft(r.data);
                        router.refresh();
                      }
                    })
                  }
                >
                  <Sparkles size={14} /> Generate Draft
                </Button>
              </div>
              {latestDraft && (
                <div className="mt-4 p-3 rounded-lg border border-teal-line bg-teal-tint text-[13px] whitespace-pre-wrap">
                  <div className="font-bold mb-1">[{latestDraft.provider} · {latestDraft.modelName} · DRAFT ONLY]</div>
                  {latestDraft.draftText}
                </div>
              )}
            </Card>
          )}

          <Card className="p-4">
            <CardHead title={`Logged AI Draft History (${aiLogs.length})`} />
            <div className="flex flex-col gap-2 mt-3 text-[13px]">
              {aiLogs.length === 0 ? (
                <div className="text-mute">No AI assistance drafts generated yet.</div>
              ) : (
                aiLogs.map((l) => (
                  <div key={l.id} className="p-3 border border-line rounded-lg">
                    <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                      <span className="font-semibold">{l.capability} · {l.provider} ({l.modelName})</span>
                      <div className="flex items-center gap-2">
                        <Badge tone="amber">{l.isDraft ? "Draft Only" : "Verified"}</Badge>
                        <span className="text-[12px] text-mute">{new Date(l.createdAt).toLocaleString()}</span>
                      </div>
                    </div>
                    <div className="text-mute whitespace-pre-wrap line-clamp-3">{l.draftOutput}</div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === "notifications" && canCommand && (
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <CardHead title={`Hospital Notification Dispatch Log (${notifications.length})`} className="p-0" />
              {metrics?.outboxSummary && (
                <div className="flex items-center gap-1.5 text-[12px]">
                  <Badge tone="amber">Outbox Pending: {metrics.outboxSummary.pending}</Badge>
                  <Badge tone="green">Dispatched: {metrics.outboxSummary.dispatched}</Badge>
                  {metrics.outboxSummary.failed > 0 && <Badge tone="red">Failed: {metrics.outboxSummary.failed}</Badge>}
                </div>
              )}
            </div>
            {activeHospitalId ? (
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await flushHmsOutboxAction();
                      if (toastR(r) && r.ok) router.refresh();
                    })
                  }
                >
                  Process Outbox Queue
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await flushHmsNotificationsAction(activeHospitalId);
                      if (toastR(r) && r.ok) router.refresh();
                    })
                  }
                >
                  Dispatch Queued Alerts
                </Button>
              </div>
            ) : null}
          </div>
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-2 pr-3">Channel</th>
                  <th className="py-2 pr-3">Event</th>
                  <th className="py-2 pr-3">Patient / Recipient</th>
                  <th className="py-2 pr-3">Message</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Time</th>
                </tr>
              </thead>
              <tbody>
                {notifications.length === 0 ? (
                  <tr><td colSpan={6} className="py-6 text-center text-mute">No hospital notifications recorded yet.</td></tr>
                ) : (
                  notifications.map((n) => (
                    <tr key={n.id} className="border-b border-line/60">
                      <td className="py-2 pr-3 uppercase font-mono text-[12px]">{n.channel}</td>
                      <td className="py-2 pr-3">{n.eventType}</td>
                      <td className="py-2 pr-3">{n.patient ? `${n.patient.fullName} (${n.patient.uhid})` : n.recipient} · <span className="text-mute">{n.recipient}</span></td>
                      <td className="py-2 pr-3 max-w-md truncate" title={n.message}>{n.message}</td>
                      <td className="py-2 pr-3"><Badge tone={n.status === "sent" ? "green" : n.status === "failed" ? "red" : "amber"}>{n.status}</Badge></td>
                      <td className="py-2 text-[12px] text-mute whitespace-nowrap">{new Date(n.createdAt).toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "sync" && (
        <div className="flex flex-col gap-4">
          {canSync && (
            <Card className="p-4">
              <CardHead title="Register On-Premise Hospital Server or Android Node" />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-3">
                <Input value={nodeCode} onChange={(e) => setNodeCode(e.target.value)} placeholder="ONPREM-BGH-01" />
                <Select value={nodeType} onChange={(e) => setNodeType(e.target.value)}>
                  <option value="on_premise_server">On-Premise Hospital Server</option>
                  <option value="cloud_hub">Cloud Management Hub</option>
                  <option value="android_doctor">Android Doctor App</option>
                  <option value="android_nurse">Android Nurse App</option>
                  <option value="android_staff">Android Staff App</option>
                </Select>
                <Button
                  variant="primary"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await registerSyncNodeAction({
                        hospitalId: activeHospitalId ?? null,
                        nodeCode,
                        nodeType,
                        deviceFingerprint: `fp-${nodeCode.toLowerCase()}`,
                        softwareVersion: "2.0.0",
                      });
                      if (toastR(r) && r.ok) router.refresh();
                    })
                  }
                >
                  <Cpu size={14} /> Register / Heartbeat Node
                </Button>
              </div>
            </Card>
          )}

          <Card className="p-4">
            <CardHead title={`Registered Sync Nodes (${syncNodes.length}) & Recent Batches (${syncBatches.length})`} />
            <div className="flex flex-col gap-2 mt-3 text-[13px]">
              {syncNodes.map((n) => (
                <div key={n.id} className="p-2.5 border border-line rounded-lg flex items-center justify-between">
                  <span><strong>{n.nodeCode}</strong> · {n.nodeType} (v{n.softwareVersion})</span>
                  <span>Cursor: {String(n.lastCursorSeq)} · <Badge tone="green">{n.status}</Badge></span>
                </div>
              ))}
              {syncBatches.map((b) => (
                <div key={b.id} className="p-2 border border-line/60 rounded text-[12px] text-mute flex justify-between">
                  <span>{b.node.nodeCode} · {b.direction} ({b.recordCount} records)</span>
                  <span className="font-mono">{b.payloadSha256.slice(0, 12)}… ({b.status})</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
