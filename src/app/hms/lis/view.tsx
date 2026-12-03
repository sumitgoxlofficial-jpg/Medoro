"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Barcode, CheckCircle2, ClipboardCheck, FlaskConical, Plus, Printer, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHead } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { CONTAINER_TYPES, LAB_CATEGORIES, SAMPLE_TYPES } from "@/domain/hms/lis/contracts";
import {
  acknowledgeCriticalAlertAction,
  collectLabSampleAction,
  createLabTestAction,
  enterLabResultsAction,
  ingestAnalyzerAction,
  recordLabQcAction,
  registerLabOrderAction,
  updateLabSampleStageAction,
  verifyLabResultAction,
} from "../actions";

type CatalogItem = {
  id: string;
  testCode: string;
  testName: string;
  category: string;
  sampleType: string;
  containerType: string;
  tatMinutes: number;
  pricePaise: bigint;
  parameters: { id: string; parameterCode: string; parameterName: string; unit: string | null }[];
};

type OrderRow = {
  id: string;
  hospitalId: string;
  patientId: string;
  orderNo: string;
  testCode: string;
  testName: string;
  labSection: string | null;
  priority: string;
  status: string;
  patient: { id: string; uhid: string; fullName: string; gender: string };
  sample: { id: string; accessionNo: string; barcode: string; status: string } | null;
  results: {
    id: string;
    version: number;
    status: string;
    qcPassed: boolean;
    hasCriticalValue: boolean;
    items: { id: string; parameterCode: string; parameterName: string; valueText: string | null; unit: string | null; flag: string; refRangeDisplay: string | null }[];
  }[];
};

type SampleRow = {
  id: string;
  hospitalId: string;
  accessionNo: string;
  barcode: string;
  sampleType: string;
  containerType: string;
  labSection: string | null;
  status: string;
  patient: { uhid: string; fullName: string };
  events: { id: string; eventType: string; location: string | null; actorName: string; at: Date | string }[];
};

type QcRow = {
  id: string;
  labSection: string;
  analyzerName: string;
  testCode: string;
  level: string;
  measuredValue: number;
  targetMean: number;
  zScore: number;
  passed: boolean;
  performedAt: Date | string;
};

type AlertRow = {
  id: string;
  hospitalId: string;
  parameterName: string;
  observedValue: string;
  flag: string;
  acknowledgedAt: Date | string | null;
  notifiedTo: string | null;
  patient: { uhid: string; fullName: string };
  labOrder: { orderNo: string; testName: string };
};

export function LisPortalView({
  catalog,
  orders,
  samples,
  qcRuns,
  criticalAlerts,
  hospitals,
  patients,
  canOrder,
  canCollect,
  canEnter,
  canVerify,
  canManageCatalog,
}: {
  catalog: CatalogItem[];
  orders: OrderRow[];
  samples: SampleRow[];
  qcRuns: QcRow[];
  criticalAlerts: AlertRow[];
  hospitals: { id: string; code: string; name: string }[];
  patients: { id: string; uhid: string; fullName: string }[];
  canOrder: boolean;
  canCollect: boolean;
  canEnter: boolean;
  canVerify: boolean;
  canManageCatalog: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"orders" | "samples" | "results" | "catalog">("orders");

  const [orderOpen, setOrderOpen] = useState(false);
  const [collectOrder, setCollectOrder] = useState<OrderRow | null>(null);
  const [resultOrder, setResultOrder] = useState<OrderRow | null>(null);
  const [analyzerOpen, setAnalyzerOpen] = useState(false);

  const [newOrder, setNewOrder] = useState({
    hospitalId: hospitals[0]?.id ?? "",
    patientId: patients[0]?.id ?? "",
    testCode: catalog[0]?.testCode ?? "CBC",
    testName: catalog[0]?.testName ?? "Complete Blood Count",
    priority: "routine",
    clinicalIndication: "",
  });

  const [collectForm, setCollectForm] = useState({
    sampleType: "whole_blood",
    containerType: "EDTA",
    labSection: "hematology",
    notes: "",
  });

  const [resultForm, setResultForm] = useState({
    parameterCode: "HB",
    parameterName: "Hemoglobin",
    valueNumeric: "",
    unit: "g/dL",
    qcPassed: true,
    amendmentReason: "",
  });

  const [analyzerText, setAnalyzerText] = useState(
    "MSH|^~\\&|SYS-XN550|LAB|MEDORO|HOSP|202612031200||ORU^R01|1|P|2.5\nOBR|1||SMP-2026-000001|CBC\nOBX|1|NM|HB^Hemoglobin||13.8|g/dL",
  );

  const [catForm, setCatForm] = useState({
    testCode: "",
    testName: "",
    category: "hematology",
    sampleType: "whole_blood",
    containerType: "EDTA",
    tatMinutes: "120",
    priceRupees: "350",
    paramCode: "",
    paramName: "",
    paramUnit: "",
    normalLow: "",
    normalHigh: "",
    criticalLow: "",
    criticalHigh: "",
  });

  const [qcForm, setQcForm] = useState({
    hospitalId: hospitals[0]?.id ?? "",
    labSection: "hematology",
    analyzerName: "Sysmex XN-550",
    controlLotNo: "QC-2026-L1",
    testCode: "HB",
    measuredValue: "13.5",
    targetMean: "13.4",
    targetSd: "0.4",
  });

  const unackedAlerts = criticalAlerts.filter((a) => !a.acknowledgedAt);

  return (
    <div className="flex flex-col gap-4">
      {unackedAlerts.length > 0 ? (
        <div className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-[13px] text-red-950 space-y-2">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle size={16} className="text-red-700" />
            <span>{unackedAlerts.length} Unacknowledged Critical Value Alert(s)</span>
          </div>
          {unackedAlerts.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-2 flex-wrap border-t border-red-200 pt-2">
              <span>
                <strong>{a.patient.fullName}</strong> ({a.patient.uhid}) · {a.labOrder.testName}: <strong>{a.parameterName} = {a.observedValue}</strong> ({a.flag})
              </span>
              {canVerify ? (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await acknowledgeCriticalAlertAction({
                        alertId: a.id,
                        hospitalId: a.hospitalId,
                        notifiedTo: "Attending Physician",
                        acknowledgementNote: "Clinician notified telephonically and documented",
                      });
                      if (toastR(r)) router.refresh();
                    })
                  }
                >
                  Acknowledge & Log Notification
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Segmented
          value={tab}
          onChange={(v) => setTab(v as typeof tab)}
          className="bg-[#EEF0F2]"
          options={[
            { value: "orders", label: `Lab Orders (${orders.length})` },
            { value: "samples", label: `Samples & Tracking (${samples.length})` },
            { value: "results", label: "Results & Verification" },
            { value: "catalog", label: `Test Catalogue (${catalog.length}) & QC` },
          ]}
        />
        <div className="flex gap-2">
          {canEnter ? (
            <Button variant="outline" onClick={() => setAnalyzerOpen(true)}>
              <UploadCloud size={15} /> Analyzer HL7/ASTM Ingest
            </Button>
          ) : null}
          {canOrder ? (
            <Button variant="primary" onClick={() => setOrderOpen(true)}>
              <Plus size={15} /> Register Lab Order
            </Button>
          ) : null}
        </div>
      </div>

      {tab === "orders" ? (
        <Card className="overflow-auto">
          <CardHead title="Laboratory Order Queue" sub="Includes orders from Doctor Desk and direct Laboratory registrations." />
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="bg-subtle text-left text-[12px] text-muted border-b border-line">
                <th className="px-4 py-2.5">Order No</th>
                <th className="px-4 py-2.5">Patient</th>
                <th className="px-4 py-2.5">Test & Section</th>
                <th className="px-4 py-2.5">Sample / Barcode</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const latestRes = o.results[0];
                return (
                  <tr key={o.id} className="border-b border-row">
                    <td className="px-4 py-2.5 font-mono font-semibold text-teal">
                      {o.orderNo}
                      {o.priority !== "routine" ? <Badge className="ml-1.5" tone="red">{o.priority}</Badge> : null}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{o.patient.fullName}</div>
                      <div className="text-[12px] font-mono text-muted">{o.patient.uhid}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div>{o.testName} ({o.testCode})</div>
                      <div className="text-[12px] text-muted">{o.labSection ?? "unrouted"}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[12px]">
                      {o.sample ? `${o.sample.accessionNo} (${o.sample.barcode})` : "Pending collection"}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={o.status === "verified" ? "green" : o.status === "pending_verification" ? "amber" : "blue"}>
                        {o.status.replace(/_/g, " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        {canCollect && o.status === "ordered" ? (
                          <Button size="sm" variant="primary" onClick={() => setCollectOrder(o)}>
                            <Barcode size={13} /> Collect Sample
                          </Button>
                        ) : null}
                        {canEnter && o.status !== "ordered" ? (
                          <Button
                            size="sm"
                            onClick={() => {
                              setResultOrder(o);
                              const cat = catalog.find((c) => c.testCode === o.testCode);
                              const p0 = cat?.parameters[0];
                              setResultForm({
                                parameterCode: p0?.parameterCode ?? o.testCode,
                                parameterName: p0?.parameterName ?? o.testName,
                                valueNumeric: "",
                                unit: p0?.unit ?? "",
                                qcPassed: true,
                                amendmentReason: "",
                              });
                            }}
                          >
                            <FlaskConical size={13} /> {latestRes?.status === "verified" ? "Amend" : "Enter Result"}
                          </Button>
                        ) : null}
                        {latestRes ? (
                          <Link
                            href={`/hms/lis/report/${latestRes.id}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-teal no-underline px-2"
                          >
                            <Printer size={13} /> Report
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : null}

      {tab === "samples" ? (
        <Card className="overflow-auto">
          <CardHead title="Specimen Tracking & Chain of Custody" />
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="bg-subtle text-left text-muted border-b border-line">
                <th className="px-4 py-2">Accession / Barcode</th>
                <th className="px-4 py-2">Patient</th>
                <th className="px-4 py-2">Type / Section</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Latest Event</th>
                <th className="px-4 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {samples.map((s) => (
                <tr key={s.id} className="border-b border-row">
                  <td className="px-4 py-2 font-mono">
                    <div className="font-semibold text-teal">{s.accessionNo}</div>
                    <div className="text-[11.5px] text-muted">{s.barcode}</div>
                  </td>
                  <td className="px-4 py-2">{s.patient.fullName} ({s.patient.uhid})</td>
                  <td className="px-4 py-2">{s.sampleType} · {s.containerType} → {s.labSection ?? "lab"}</td>
                  <td className="px-4 py-2"><Badge tone={s.status === "rejected" ? "red" : s.status === "completed" ? "green" : "blue"}>{s.status.replace(/_/g, " ")}</Badge></td>
                  <td className="px-4 py-2 text-[12px] text-muted">{s.events[0] ? `${s.events[0].eventType} (${s.events[0].actorName})` : "—"}</td>
                  <td className="px-4 py-2 text-right">
                    <div className="inline-flex gap-1.5">
                      <Link href={`/hms/lis/labels/${s.id}`} target="_blank" className="text-[12px] text-teal font-medium no-underline px-2 py-1">
                        Label
                      </Link>
                      {canCollect && s.status === "collected" ? (
                        <Button
                          size="sm"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const r = await updateLabSampleStageAction({ sampleId: s.id, hospitalId: s.hospitalId, action: "receive" });
                              if (toastR(r)) router.refresh();
                            })
                          }
                        >
                          Receive in Lab
                        </Button>
                      ) : null}
                      {canCollect && s.status === "received_in_lab" ? (
                        <Button
                          size="sm"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const r = await updateLabSampleStageAction({ sampleId: s.id, hospitalId: s.hospitalId, action: "process" });
                              if (toastR(r)) router.refresh();
                            })
                          }
                        >
                          Start Processing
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

      {tab === "results" ? (
        <Card className="p-4 space-y-3">
          <CardHead title="Pathologist Verification Queue & Versioned Reports" className="px-0 pt-0" />
          {orders
            .filter((o) => o.results.length > 0)
            .map((o) =>
              o.results.map((r) => (
                <div key={r.id} className="border border-line rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="font-semibold text-[13.5px]">
                      <span className="font-mono text-teal mr-2">{o.orderNo}</span>
                      {o.testName} · {o.patient.fullName} ({o.patient.uhid})
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge tone="gray">v{r.version}</Badge>
                      <Badge tone={r.qcPassed ? "green" : "red"}>{r.qcPassed ? "QC Pass" : "QC Fail"}</Badge>
                      <Badge tone={r.status === "verified" ? "green" : "amber"}>{r.status.replace(/_/g, " ")}</Badge>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12.5px]">
                    {r.items.map((it) => (
                      <div key={it.id} className="bg-page rounded px-2.5 py-1.5">
                        <span className="font-medium">{it.parameterName}:</span>{" "}
                        <span className="font-mono font-semibold">{it.valueText} {it.unit ?? ""}</span>{" "}
                        <Badge tone={it.flag.includes("critical") ? "red" : it.flag === "normal" ? "green" : "amber"}>{it.flag}</Badge>
                        <div className="text-[11px] text-faint">Ref: {it.refRangeDisplay ?? "—"}</div>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <Link href={`/hms/lis/report/${r.id}`} target="_blank" className="text-[12.5px] font-medium text-teal no-underline">
                      <Printer size={13} className="inline mr-1" /> Print Report
                    </Link>
                    {canVerify && r.status !== "verified" ? (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={pending || !r.qcPassed}
                        onClick={() =>
                          start(async () => {
                            const res = await verifyLabResultAction({ resultVersionId: r.id, hospitalId: o.hospitalId });
                            if (toastR(res)) router.refresh();
                          })
                        }
                      >
                        <CheckCircle2 size={14} /> Verify & Release Report
                      </Button>
                    ) : null}
                  </div>
                </div>
              )),
            )}
        </Card>
      ) : null}

      {tab === "catalog" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {canManageCatalog ? (
            <Card className="p-4 space-y-3">
              <CardHead title="Add Test to Catalogue" sub="Define parameters, reference ranges & critical thresholds" className="px-0 pt-0" />
              <div className="grid grid-cols-2 gap-2">
                <Field label="Test Code *"><Input value={catForm.testCode} onChange={(e) => setCatForm({ ...catForm, testCode: e.target.value.toUpperCase() })} placeholder="LFT" /></Field>
                <Field label="Test Name *"><Input value={catForm.testName} onChange={(e) => setCatForm({ ...catForm, testName: e.target.value })} placeholder="Liver Function Test" /></Field>
                <Field label="Category">
                  <Select value={catForm.category} onChange={(e) => setCatForm({ ...catForm, category: e.target.value })}>
                    {LAB_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                </Field>
                <Field label="Sample / Container">
                  <Select value={catForm.sampleType} onChange={(e) => setCatForm({ ...catForm, sampleType: e.target.value })}>
                    {SAMPLE_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select>
                </Field>
                <Field label="Parameter Code *"><Input value={catForm.paramCode} onChange={(e) => setCatForm({ ...catForm, paramCode: e.target.value.toUpperCase() })} placeholder="SGOT" /></Field>
                <Field label="Parameter Name *"><Input value={catForm.paramName} onChange={(e) => setCatForm({ ...catForm, paramName: e.target.value })} placeholder="AST (SGOT)" /></Field>
                <Field label="Normal Low / High">
                  <div className="flex gap-1.5">
                    <Input placeholder="Low" value={catForm.normalLow} onChange={(e) => setCatForm({ ...catForm, normalLow: e.target.value })} />
                    <Input placeholder="High" value={catForm.normalHigh} onChange={(e) => setCatForm({ ...catForm, normalHigh: e.target.value })} />
                  </div>
                </Field>
                <Field label="Critical Low / High">
                  <div className="flex gap-1.5">
                    <Input placeholder="Crit Low" value={catForm.criticalLow} onChange={(e) => setCatForm({ ...catForm, criticalLow: e.target.value })} />
                    <Input placeholder="Crit High" value={catForm.criticalHigh} onChange={(e) => setCatForm({ ...catForm, criticalHigh: e.target.value })} />
                  </div>
                </Field>
              </div>
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await createLabTestAction({
                      testCode: catForm.testCode,
                      testName: catForm.testName,
                      category: catForm.category,
                      sampleType: catForm.sampleType,
                      containerType: catForm.containerType,
                      tatMinutes: Number(catForm.tatMinutes) || 120,
                      priceRupees: Number(catForm.priceRupees) || 0,
                      parameters: [
                        {
                          parameterCode: catForm.paramCode || catForm.testCode,
                          parameterName: catForm.paramName || catForm.testName,
                          unit: catForm.paramUnit,
                          ranges: [
                            {
                              gender: "all",
                              normalLow: catForm.normalLow ? Number(catForm.normalLow) : null,
                              normalHigh: catForm.normalHigh ? Number(catForm.normalHigh) : null,
                              criticalLow: catForm.criticalLow ? Number(catForm.criticalLow) : null,
                              criticalHigh: catForm.criticalHigh ? Number(catForm.criticalHigh) : null,
                            },
                          ],
                        },
                      ],
                    });
                    if (toastR(r)) router.refresh();
                  })
                }
              >
                Save Test to Catalogue
              </Button>
            </Card>
          ) : null}

          <Card className="p-4 space-y-3">
            <CardHead title="Quality Control (QC) Log" sub="Westgard ±2 SD check per analyzer & control lot" className="px-0 pt-0" />
            {canEnter ? (
              <div className="grid grid-cols-3 gap-2">
                <Input placeholder="Analyzer" value={qcForm.analyzerName} onChange={(e) => setQcForm({ ...qcForm, analyzerName: e.target.value })} />
                <Input placeholder="Test Code" value={qcForm.testCode} onChange={(e) => setQcForm({ ...qcForm, testCode: e.target.value })} />
                <Input placeholder="Measured" value={qcForm.measuredValue} onChange={(e) => setQcForm({ ...qcForm, measuredValue: e.target.value })} />
                <Input placeholder="Target Mean" value={qcForm.targetMean} onChange={(e) => setQcForm({ ...qcForm, targetMean: e.target.value })} />
                <Input placeholder="Target SD" value={qcForm.targetSd} onChange={(e) => setQcForm({ ...qcForm, targetSd: e.target.value })} />
                <Button
                  variant="primary"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await recordLabQcAction({
                        ...qcForm,
                        measuredValue: Number(qcForm.measuredValue),
                        targetMean: Number(qcForm.targetMean),
                        targetSd: Number(qcForm.targetSd),
                      });
                      if (toastR(r)) router.refresh();
                    })
                  }
                >
                  <ClipboardCheck size={14} /> Log QC
                </Button>
              </div>
            ) : null}
            <div className="space-y-1.5">
              {qcRuns.map((q) => (
                <div key={q.id} className="border border-line rounded px-3 py-1.5 flex items-center justify-between text-[12.5px]">
                  <span>{q.analyzerName} · {q.testCode} ({q.level}) · z={q.zScore}</span>
                  <Badge tone={q.passed ? "green" : "red"}>{q.passed ? "PASS" : "FAIL"}</Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}

      {orderOpen ? (
        <Modal
          open
          width={520}
          onClose={() => setOrderOpen(false)}
          title="Register Laboratory Order"
          footer={
            <>
              <Button onClick={() => setOrderOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await registerLabOrderAction(newOrder);
                    if (toastR(r)) {
                      setOrderOpen(false);
                      router.refresh();
                    }
                  })
                }
              >
                Register Order
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <Field label="Hospital *">
              <Select value={newOrder.hospitalId} onChange={(e) => setNewOrder({ ...newOrder, hospitalId: e.target.value })}>
                {hospitals.map((h) => <option key={h.id} value={h.id}>{h.code} · {h.name}</option>)}
              </Select>
            </Field>
            <Field label="Patient *">
              <Select value={newOrder.patientId} onChange={(e) => setNewOrder({ ...newOrder, patientId: e.target.value })}>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.uhid} · {p.fullName}</option>)}
              </Select>
            </Field>
            <Field label="Test Code *">
              <Input value={newOrder.testCode} onChange={(e) => setNewOrder({ ...newOrder, testCode: e.target.value.toUpperCase() })} />
            </Field>
            <Field label="Test Name">
              <Input value={newOrder.testName} onChange={(e) => setNewOrder({ ...newOrder, testName: e.target.value })} />
            </Field>
          </div>
        </Modal>
      ) : null}

      {collectOrder ? (
        <Modal
          open
          width={480}
          onClose={() => setCollectOrder(null)}
          title={`Collect Specimen · ${collectOrder.orderNo}`}
          footer={
            <>
              <Button onClick={() => setCollectOrder(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await collectLabSampleAction({
                      ...collectForm,
                      hospitalId: collectOrder.hospitalId,
                      patientId: collectOrder.patientId,
                      orderIds: [collectOrder.id],
                    });
                    if (toastR(r)) {
                      setCollectOrder(null);
                      router.refresh();
                    }
                  })
                }
              >
                Collect & Generate Barcode
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Sample Type">
              <Select value={collectForm.sampleType} onChange={(e) => setCollectForm({ ...collectForm, sampleType: e.target.value })}>
                {SAMPLE_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
              </Select>
            </Field>
            <Field label="Container">
              <Select value={collectForm.containerType} onChange={(e) => setCollectForm({ ...collectForm, containerType: e.target.value })}>
                {CONTAINER_TYPES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Lab Section" className="col-span-2">
              <Select value={collectForm.labSection} onChange={(e) => setCollectForm({ ...collectForm, labSection: e.target.value })}>
                {LAB_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
          </div>
        </Modal>
      ) : null}

      {resultOrder ? (
        <Modal
          open
          width={520}
          onClose={() => setResultOrder(null)}
          title={`Enter Lab Results · ${resultOrder.orderNo}`}
          footer={
            <>
              <Button onClick={() => setResultOrder(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await enterLabResultsAction({
                      labOrderId: resultOrder.id,
                      hospitalId: resultOrder.hospitalId,
                      qcPassed: resultForm.qcPassed,
                      amendmentReason: resultForm.amendmentReason,
                      items: [
                        {
                          parameterCode: resultForm.parameterCode,
                          parameterName: resultForm.parameterName,
                          valueNumeric: resultForm.valueNumeric ? Number(resultForm.valueNumeric) : null,
                          valueText: resultForm.valueNumeric,
                          unit: resultForm.unit,
                        },
                      ],
                    });
                    if (toastR(r)) {
                      setResultOrder(null);
                      router.refresh();
                    }
                  })
                }
              >
                Save Results for Verification
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Parameter Code *"><Input value={resultForm.parameterCode} onChange={(e) => setResultForm({ ...resultForm, parameterCode: e.target.value })} /></Field>
            <Field label="Parameter Name *"><Input value={resultForm.parameterName} onChange={(e) => setResultForm({ ...resultForm, parameterName: e.target.value })} /></Field>
            <Field label="Observed Numeric Value *"><Input type="number" step="0.01" value={resultForm.valueNumeric} onChange={(e) => setResultForm({ ...resultForm, valueNumeric: e.target.value })} /></Field>
            <Field label="Unit"><Input value={resultForm.unit} onChange={(e) => setResultForm({ ...resultForm, unit: e.target.value })} /></Field>
            <Checkbox className="col-span-2" label="Analyzer QC passed for this run" checked={resultForm.qcPassed} onChange={(e) => setResultForm({ ...resultForm, qcPassed: e.target.checked })} />
            {resultOrder.results[0]?.status === "verified" ? (
              <Field className="col-span-2" label="Amendment Reason *">
                <Input value={resultForm.amendmentReason} onChange={(e) => setResultForm({ ...resultForm, amendmentReason: e.target.value })} placeholder="Repeat dilution verified" />
              </Field>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {analyzerOpen ? (
        <Modal
          open
          width={600}
          onClose={() => setAnalyzerOpen(false)}
          title="Ingest Analyzer HL7 v2 / ASTM E1394 Output"
          sub="Stages machine observations as pending verification (never auto-releases without pathologist review)."
          footer={
            <>
              <Button onClick={() => setAnalyzerOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await ingestAnalyzerAction(hospitals[0]?.id ?? "", analyzerText);
                    if (toastR(r)) {
                      setAnalyzerOpen(false);
                      router.refresh();
                    }
                  })
                }
              >
                Parse & Stage Results
              </Button>
            </>
          }
        >
          <Textarea rows={6} className="font-mono text-[12px]" value={analyzerText} onChange={(e) => setAnalyzerText(e.target.value)} />
        </Modal>
      ) : null}
    </div>
  );
}
