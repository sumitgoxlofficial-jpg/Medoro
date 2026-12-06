"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Plus, Printer, RotateCcw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { useActionToast } from "@/components/ui/toast";
import { loadCheckout } from "@/components/razorpay";
import { SERVICE_CATEGORIES } from "@/domain/hms/billing/contracts";
import {
  confirmHospitalRzpOrderAction,
  createBeneficiaryRuleAction,
  createHospitalInvoiceAction,
  createHospitalRzpOrderAction,
  createInsuranceClaimAction,
  createServiceItemAction,
  createTariffPlanAction,
  issueReferralAuthAction,
  recordHospitalPaymentAction,
  registerBeneficiaryAction,
  updateClaimStatusAction,
} from "../actions";

function inr(p: bigint | number) {
  return `₹${(Number(p) / 100).toFixed(2)}`;
}

export function BillingAndBeneficiariesView({
  hospitals,
  activeHospitalId,
  plans,
  services,
  rules,
  beneficiaries,
  referrals,
  invoices,
  claims,
  providers,
  patients,
  canBill,
  canRefund,
  canBeneficiary,
  canInsurance,
  rzpEnabled,
}: {
  hospitals: { id: string; code: string; name: string }[];
  activeHospitalId: string | null;
  plans: { id: string; code: string; name: string; planType: string; discountPct: number }[];
  services: { id: string; code: string; name: string; category: string; baseRatePaise: bigint }[];
  rules: { id: string; code: string; name: string; annualLimitPaise: bigint; coPayPct: number; roomEntitlement: string }[];
  beneficiaries: {
    id: string;
    employeeHealthId: string;
    employeeNumber: string;
    fullName: string;
    employmentStatus: string;
    relationship: string;
    annualUsedPaise: bigint;
    eligibilityStatus: string;
    categoryRule: { code: string; name: string; coPayPct: number; roomEntitlement: string };
  }[];
  referrals: {
    id: string;
    authNo: string;
    referredHospitalName: string;
    reason: string;
    approvedLimitPaise: bigint;
    validUntil: Date | string;
    approvedBy: string;
    patient: { uhid: string; fullName: string };
    beneficiary: { employeeHealthId: string };
  }[];
  invoices: {
    id: string;
    invoiceNo: string;
    billingType: string;
    netPaise: bigint;
    corporateSharePaise: bigint;
    patientSharePaise: bigint;
    paidPaise: bigint;
    duePaise: bigint;
    status: string;
    patient: { uhid: string; fullName: string };
  }[];
  claims: {
    id: string;
    claimNo: string;
    policyNumber: string;
    claimedAmountPaise: bigint;
    settledAmountPaise: bigint;
    status: string;
    patient: { uhid: string; fullName: string };
    provider: { name: string };
  }[];
  providers: { id: string; code: string; name: string }[];
  patients: { id: string; uhid: string; fullName: string }[];
  canBill: boolean;
  canRefund: boolean;
  canBeneficiary: boolean;
  canInsurance: boolean;
  rzpEnabled: boolean;
}) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<"invoices" | "beneficiaries" | "claims" | "tariffs">("invoices");

  const [invModal, setInvModal] = useState(false);
  const [invForm, setInvForm] = useState({
    patientId: patients[0]?.id ?? "",
    billingType: "opd",
    tariffPlanId: "",
    beneficiaryId: "",
    description: "OPD Specialist Consultation",
    category: "opd_consult",
    qty: 1,
    unitRateRupees: 500,
  });

  const [payModal, setPayModal] = useState<{ id: string; kind: "payment" | "refund"; maxRupees: number; invoiceNo: string } | null>(null);
  const [payForm, setPayForm] = useState({ mode: "upi", amountRupees: 500, referenceNo: "" });

  const [ruleModal, setRuleModal] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    code: "",
    name: "",
    coPayPct: 10,
    annualLimitRupees: 500000,
    retiredEligible: true,
    spouseEligible: true,
    roomEntitlement: "semi_private",
  });

  const [benModal, setBenModal] = useState(false);
  const [benForm, setBenForm] = useState({
    categoryRuleId: rules[0]?.id ?? "",
    patientId: patients[0]?.id ?? "",
    employeeHealthId: "",
    employeeNumber: "",
    fullName: "",
    employmentStatus: "active_employee",
    relationship: "self",
  });

  const [refModal, setRefModal] = useState(false);
  const [refForm, setRefForm] = useState({
    beneficiaryId: beneficiaries[0]?.id ?? "",
    patientId: patients[0]?.id ?? "",
    referredHospitalName: "",
    reason: "",
    approvedLimitRupees: 50000,
    validUntil: "",
  });

  const [claimModal, setClaimModal] = useState(false);
  const [claimForm, setClaimForm] = useState({
    patientId: patients[0]?.id ?? "",
    providerId: providers[0]?.id ?? "",
    providerCode: "CGHS",
    providerName: "National Health Authority / TPA",
    policyNumber: "",
    claimedAmountRupees: 25000,
  });

  const [planForm, setPlanForm] = useState({ code: "", name: "", planType: "corporate", discountPct: 10 });
  const [svcForm, setSvcForm] = useState({ code: "", name: "", category: "procedure", baseRateRupees: 1000 });

  async function startRazorpayPayment(invoiceId: string) {
    if (!activeHospitalId) return;
    let loaded = false;
    try {
      await loadCheckout();
      loaded = Boolean(window.Razorpay);
    } catch {
      loaded = false;
    }
    const res = await createHospitalRzpOrderAction(activeHospitalId, invoiceId);
    if (!toastR(res) || !res.ok) return;
    const order = res.data as {
      keyId: string;
      orderId: string;
      amountPaise: number;
      currency: string;
      invoiceNo: string;
      hospitalName: string;
      patientName: string;
      patientContact: string;
      patientEmail: string;
    };
    if (!loaded || !window.Razorpay) {
      toastR({ ok: false, error: "Razorpay Checkout script failed to load. Record payment manually using reference ID." });
      return;
    }
    const rzp = new window.Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amountPaise,
      currency: order.currency,
      name: order.hospitalName,
      description: `Hospital Invoice ${order.invoiceNo}`,
      prefill: { name: order.patientName, email: order.patientEmail, contact: order.patientContact },
      handler: (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        start(async () => {
          const confirmed = await confirmHospitalRzpOrderAction({
            hospitalId: activeHospitalId,
            invoiceId,
            orderId: resp.razorpay_order_id,
            paymentId: resp.razorpay_payment_id,
            signature: resp.razorpay_signature,
          });
          if (toastR(confirmed) && confirmed.ok) {
            setPayModal(null);
            router.refresh();
          }
        });
      },
    });
    rzp.open();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {hospitals.length > 0 && (
          <Select value={activeHospitalId ?? ""} onChange={(e) => router.push(`/hms/billing?hospitalId=${encodeURIComponent(e.target.value)}`)} className="w-64">
            {hospitals.map((h) => <option key={h.id} value={h.id}>{h.code} · {h.name}</option>)}
          </Select>
        )}
        <div className="flex flex-wrap gap-2">
          {canBill && <Button size="sm" variant="primary" onClick={() => setInvModal(true)}><Plus size={14} /> New Invoice</Button>}
          {canBeneficiary && (
            <>
              <Button size="sm" variant="outline" onClick={() => setRuleModal(true)}><ShieldCheck size={14} /> Add Eligibility Rule</Button>
              <Button size="sm" variant="outline" onClick={() => setBenModal(true)}><Plus size={14} /> Register Beneficiary</Button>
              {beneficiaries.length > 0 && patients.length > 0 && (
                <Button size="sm" variant="outline" onClick={() => setRefModal(true)}>Issue Referral Auth</Button>
              )}
            </>
          )}
          {canInsurance && <Button size="sm" variant="outline" onClick={() => setClaimModal(true)}>New TPA Claim</Button>}
        </div>
      </div>

      <Segmented
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        options={[
          { value: "invoices", label: `Invoices & Receipts (${invoices.length})` },
          { value: "beneficiaries", label: `Beneficiaries & Rules (${beneficiaries.length})` },
          { value: "claims", label: `Insurance & TPA (${claims.length})` },
          { value: "tariffs", label: `Tariffs & Plans (${services.length})` },
        ]}
      />

      {tab === "invoices" && (
        <Card className="p-4">
          <CardHead title="Hospital Invoices & Cashier Receipts" />
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-2 pr-3">Invoice #</th>
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Net / Corp / Patient</th>
                  <th className="py-2 pr-3">Paid / Due</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-line/60">
                    <td className="py-2 pr-3 font-mono font-medium">{inv.invoiceNo}</td>
                    <td className="py-2 pr-3">{inv.patient.fullName} ({inv.patient.uhid})</td>
                    <td className="py-2 pr-3 uppercase">{inv.billingType}</td>
                    <td className="py-2 pr-3 font-mono">{inr(inv.netPaise)} · {inr(inv.corporateSharePaise)} · {inr(inv.patientSharePaise)}</td>
                    <td className="py-2 pr-3 font-mono">{inr(inv.paidPaise)} / {inr(inv.duePaise)}</td>
                    <td className="py-2 pr-3">
                      <Badge tone={inv.status === "paid" || inv.status === "settled" ? "green" : inv.status === "refunded" ? "gray" : "amber"}>
                        {inv.status}
                      </Badge>
                    </td>
                    <td className="py-2 flex items-center gap-1.5 flex-wrap">
                      {canBill && inv.duePaise > 0n && inv.status !== "cancelled" && (
                        <Button
                          size="sm"
                          variant="soft"
                          onClick={() => {
                            setPayForm({ mode: "upi", amountRupees: Number(inv.duePaise) / 100, referenceNo: "" });
                            setPayModal({ id: inv.id, kind: "payment", maxRupees: Number(inv.duePaise) / 100, invoiceNo: inv.invoiceNo });
                          }}
                        >
                          <CreditCard size={13} /> Collect
                        </Button>
                      )}
                      {canRefund && inv.paidPaise > 0n && inv.status !== "cancelled" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setPayForm({ mode: "bank_transfer", amountRupees: Number(inv.paidPaise) / 100, referenceNo: "" });
                            setPayModal({ id: inv.id, kind: "refund", maxRupees: Number(inv.paidPaise) / 100, invoiceNo: inv.invoiceNo });
                          }}
                        >
                          <RotateCcw size={13} /> Refund
                        </Button>
                      )}
                      <Link
                        href={`/hms/billing/print/${inv.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-line text-[12px] font-medium hover:bg-subtle"
                      >
                        <Printer size={13} /> Print
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "beneficiaries" && (
        <div className="flex flex-col gap-4">
          <Card className="p-4">
            <CardHead title="Configurable Eligibility Category Rules" sub="Rule parameters are configured per organization — never hardcoded" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
              {rules.map((r) => (
                <div key={r.id} className="p-3 rounded-lg border border-line bg-page text-[13px]">
                  <div className="font-mono font-bold">{r.code} · {r.name}</div>
                  <div className="text-mute mt-1">Co-pay: {r.coPayPct}% · Limit: {r.annualLimitPaise > 0n ? inr(r.annualLimitPaise) : "Unlimited"} · Room: {r.roomEntitlement}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4">
            <CardHead title="Registered Employees, Retirees & Dependents" />
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-line text-left text-mute">
                    <th className="py-2 pr-3">Health ID</th>
                    <th className="py-2 pr-3">Emp #</th>
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Status / Rel</th>
                    <th className="py-2 pr-3">Policy Rule</th>
                    <th className="py-2">Annual Used</th>
                  </tr>
                </thead>
                <tbody>
                  {beneficiaries.map((b) => (
                    <tr key={b.id} className="border-b border-line/60">
                      <td className="py-2 pr-3 font-mono font-medium">{b.employeeHealthId}</td>
                      <td className="py-2 pr-3 font-mono">{b.employeeNumber}</td>
                      <td className="py-2 pr-3">{b.fullName}</td>
                      <td className="py-2 pr-3">{b.employmentStatus} ({b.relationship})</td>
                      <td className="py-2 pr-3"><Badge tone="teal">{b.categoryRule.code}</Badge></td>
                      <td className="py-2 font-mono">{inr(b.annualUsedPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-4">
            <CardHead title="Issued Referral Authorizations" />
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-line text-left text-mute">
                    <th className="py-2 pr-3">Auth #</th>
                    <th className="py-2 pr-3">Patient</th>
                    <th className="py-2 pr-3">Health ID</th>
                    <th className="py-2 pr-3">Referred Facility</th>
                    <th className="py-2 pr-3">Limit</th>
                    <th className="py-2">Valid Until</th>
                  </tr>
                </thead>
                <tbody>
                  {referrals.length === 0 ? (
                    <tr><td colSpan={6} className="py-4 text-center text-mute">No referral authorizations issued for this hospital.</td></tr>
                  ) : (
                    referrals.map((r) => (
                      <tr key={r.id} className="border-b border-line/60">
                        <td className="py-2 pr-3 font-mono font-medium">{r.authNo}</td>
                        <td className="py-2 pr-3">{r.patient.fullName} ({r.patient.uhid})</td>
                        <td className="py-2 pr-3 font-mono">{r.beneficiary.employeeHealthId}</td>
                        <td className="py-2 pr-3">{r.referredHospitalName}</td>
                        <td className="py-2 pr-3 font-mono">{inr(r.approvedLimitPaise)}</td>
                        <td className="py-2">{new Date(r.validUntil).toLocaleDateString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === "claims" && (
        <Card className="p-4">
          <CardHead title="Insurance & TPA Claims" />
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-2 pr-3">Claim #</th>
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Insurer / TPA</th>
                  <th className="py-2 pr-3">Claimed</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Workflow Action</th>
                </tr>
              </thead>
              <tbody>
                {claims.map((c) => (
                  <tr key={c.id} className="border-b border-line/60">
                    <td className="py-2 pr-3 font-mono">{c.claimNo}</td>
                    <td className="py-2 pr-3">{c.patient.fullName} ({c.patient.uhid})</td>
                    <td className="py-2 pr-3">{c.provider.name}</td>
                    <td className="py-2 pr-3 font-mono">{inr(c.claimedAmountPaise)}</td>
                    <td className="py-2 pr-3"><Badge tone={c.status === "settled" ? "green" : c.status === "rejected" ? "red" : "amber"}>{c.status}</Badge></td>
                    <td className="py-2 flex items-center gap-1.5 flex-wrap">
                      {canInsurance && activeHospitalId && c.status !== "settled" && c.status !== "rejected" && (
                        <>
                          {c.status !== "preauth_approved" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={pending}
                              onClick={() =>
                                start(async () => {
                                  const r = await updateClaimStatusAction({
                                    hospitalId: activeHospitalId,
                                    claimId: c.id,
                                    status: "preauth_approved",
                                    approvedAmountRupees: Number(c.claimedAmountPaise) / 100,
                                  });
                                  if (toastR(r) && r.ok) router.refresh();
                                })
                              }
                            >
                              Approve Preauth
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="soft"
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                const r = await updateClaimStatusAction({
                                  hospitalId: activeHospitalId,
                                  claimId: c.id,
                                  status: "settled",
                                  settledAmountRupees: Number(c.claimedAmountPaise) / 100,
                                });
                                if (toastR(r) && r.ok) router.refresh();
                              })
                            }
                          >
                            Settle
                          </Button>
                          <Button
                            size="sm"
                            variant="danger-outline"
                            disabled={pending}
                            onClick={() =>
                              start(async () => {
                                const r = await updateClaimStatusAction({
                                  hospitalId: activeHospitalId,
                                  claimId: c.id,
                                  status: "rejected",
                                  rejectionReason: "Rejected by TPA reviewer",
                                });
                                if (toastR(r) && r.ok) router.refresh();
                              })
                            }
                          >
                            Reject
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "tariffs" && (
        <div className="flex flex-col gap-4">
          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Tariff Discount Plans" sub="Standard, corporate, insurance, and employee benefit rate plans" />
            {canBill && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  start(async () => {
                    const r = await createTariffPlanAction({ ...planForm, discountPct: Number(planForm.discountPct) });
                    if (toastR(r) && r.ok) {
                      setPlanForm({ code: "", name: "", planType: "corporate", discountPct: 10 });
                      router.refresh();
                    }
                  });
                }}
                className="grid grid-cols-1 md:grid-cols-5 gap-2"
              >
                <Input required placeholder="Code (e.g. CORP-10)" value={planForm.code} onChange={(e) => setPlanForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))} />
                <Input required placeholder="Plan Name" value={planForm.name} onChange={(e) => setPlanForm((p) => ({ ...p, name: e.target.value }))} />
                <Select value={planForm.planType} onChange={(e) => setPlanForm((p) => ({ ...p, planType: e.target.value }))}>
                  <option value="standard">Standard</option>
                  <option value="cash">Cash</option>
                  <option value="corporate">Corporate</option>
                  <option value="insurance">Insurance</option>
                  <option value="employee_benefit">Employee Benefit</option>
                </Select>
                <Input type="number" min={0} max={100} placeholder="Discount %" value={planForm.discountPct} onChange={(e) => setPlanForm((p) => ({ ...p, discountPct: Number(e.target.value) }))} />
                <Button type="submit" variant="primary" disabled={pending}>Add Tariff Plan</Button>
              </form>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {plans.map((pl) => (
                <div key={pl.id} className="p-2.5 border border-line rounded-lg flex items-center justify-between text-[13px]">
                  <span><strong>{pl.code}</strong> · {pl.name} <span className="text-mute">({pl.planType})</span></span>
                  <Badge tone="teal">{pl.discountPct}% off</Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4 flex flex-col gap-3">
            <CardHead title="Hospital Service Catalogue & Packages" />
            {canBill && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  start(async () => {
                    const r = await createServiceItemAction(svcForm);
                    if (toastR(r) && r.ok) {
                      setSvcForm({ code: "", name: "", category: "procedure", baseRateRupees: 1000 });
                      router.refresh();
                    }
                  });
                }}
                className="grid grid-cols-1 md:grid-cols-5 gap-2"
              >
                <Input required placeholder="Code (e.g. CONS-GEN)" value={svcForm.code} onChange={(e) => setSvcForm((p) => ({ ...p, code: e.target.value }))} />
                <Input required placeholder="Service Name" value={svcForm.name} onChange={(e) => setSvcForm((p) => ({ ...p, name: e.target.value }))} />
                <Select value={svcForm.category} onChange={(e) => setSvcForm((p) => ({ ...p, category: e.target.value }))}>
                  {SERVICE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
                <Input type="number" placeholder="Rate ₹" value={svcForm.baseRateRupees} onChange={(e) => setSvcForm((p) => ({ ...p, baseRateRupees: Number(e.target.value) }))} />
                <Button type="submit" variant="primary" disabled={pending}>Add Service</Button>
              </form>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {services.map((s) => (
                <div key={s.id} className="p-2.5 border border-line rounded-lg flex items-center justify-between text-[13px]">
                  <span><strong>{s.code}</strong> · {s.name}</span>
                  <span className="font-mono font-semibold">{inr(s.baseRatePaise)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      <Modal open={invModal} onClose={() => setInvModal(false)} title="Create Hospital Invoice">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await createHospitalInvoiceAction({
                hospitalId: activeHospitalId,
                patientId: invForm.patientId,
                billingType: invForm.billingType,
                tariffPlanId: invForm.tariffPlanId || null,
                beneficiaryId: invForm.beneficiaryId || null,
                lines: [
                  {
                    description: invForm.description,
                    category: invForm.category,
                    qty: Number(invForm.qty),
                    unitRateRupees: Number(invForm.unitRateRupees),
                  },
                ],
              });
              if (toastR(r) && r.ok) {
                setInvModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Patient">
            <Select value={invForm.patientId} onChange={(e) => setInvForm((p) => ({ ...p, patientId: e.target.value }))}>
              {patients.map((pt) => <option key={pt.id} value={pt.id}>{pt.uhid} · {pt.fullName}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Billing Type">
              <Select value={invForm.billingType} onChange={(e) => setInvForm((p) => ({ ...p, billingType: e.target.value }))}>
                <option value="opd">OPD</option><option value="ipd">IPD</option><option value="er">ER</option><option value="corporate">Corporate</option><option value="insurance">Insurance</option>
              </Select>
            </Field>
            <Field label="Employee Beneficiary (Optional)">
              <Select value={invForm.beneficiaryId} onChange={(e) => setInvForm((p) => ({ ...p, beneficiaryId: e.target.value }))}>
                <option value="">None (Self Pay)</option>
                {beneficiaries.map((b) => <option key={b.id} value={b.id}>{b.employeeHealthId} · {b.fullName}</option>)}
              </Select>
            </Field>
          </div>
          {plans.length > 0 && (
            <Field label="Tariff Plan">
              <Select value={invForm.tariffPlanId} onChange={(e) => setInvForm((p) => ({ ...p, tariffPlanId: e.target.value }))}>
                <option value="">Standard Rack Rate</option>
                {plans.map((pl) => <option key={pl.id} value={pl.id}>{pl.code} · {pl.name} ({pl.discountPct}% off)</option>)}
              </Select>
            </Field>
          )}
          <Field label="Service Description"><Input required value={invForm.description} onChange={(e) => setInvForm((p) => ({ ...p, description: e.target.value }))} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Qty"><Input type="number" min={1} value={invForm.qty} onChange={(e) => setInvForm((p) => ({ ...p, qty: Number(e.target.value) }))} /></Field>
            <Field label="Unit Rate ₹"><Input type="number" min={0} value={invForm.unitRateRupees} onChange={(e) => setInvForm((p) => ({ ...p, unitRateRupees: Number(e.target.value) }))} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setInvModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Finalize Invoice</Button></div>
        </form>
      </Modal>

      <Modal open={Boolean(payModal)} onClose={() => setPayModal(null)} title={payModal?.kind === "refund" ? `Issue Refund — ${payModal.invoiceNo}` : `Collect Payment — ${payModal?.invoiceNo ?? ""}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId || !payModal) return;
            start(async () => {
              const r = await recordHospitalPaymentAction({
                hospitalId: activeHospitalId,
                invoiceId: payModal.id,
                kind: payModal.kind,
                mode: payForm.mode,
                amountRupees: Number(payForm.amountRupees),
                referenceNo: payForm.referenceNo,
              });
              if (toastR(r) && r.ok) {
                setPayModal(null);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Payment Mode">
            <Select value={payForm.mode} onChange={(e) => setPayForm((p) => ({ ...p, mode: e.target.value }))}>
              <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank_transfer">Bank Transfer</option><option value="corporate_credit">Corporate Credit</option>
            </Select>
          </Field>
          <Field label="Amount ₹"><Input type="number" step="0.01" max={payModal?.maxRupees} required value={payForm.amountRupees} onChange={(e) => setPayForm((p) => ({ ...p, amountRupees: Number(e.target.value) }))} /></Field>
          <Field label="Ref / Transaction ID"><Input value={payForm.referenceNo} onChange={(e) => setPayForm((p) => ({ ...p, referenceNo: e.target.value }))} /></Field>
          <div className="flex justify-between gap-2 flex-wrap">
            {payModal?.kind === "payment" && rzpEnabled ? (
              <Button type="button" variant="outline" disabled={pending} onClick={() => void startRazorpayPayment(payModal.id)}>
                Pay Online (Razorpay)
              </Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setPayModal(null)}>Cancel</Button>
              <Button type="submit" variant={payModal?.kind === "refund" ? "danger-outline" : "primary"} disabled={pending}>
                {payModal?.kind === "refund" ? "Post Refund" : "Post Receipt"}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <Modal open={ruleModal} onClose={() => setRuleModal(false)} title="Configure Beneficiary Eligibility Rule">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await createBeneficiaryRuleAction({
                ...ruleForm,
                employmentTypes: ["active_employee", "retired", "dependent"],
              });
              if (toastR(r) && r.ok) {
                setRuleModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <Field label="Rule Code"><Input required value={ruleForm.code} onChange={(e) => setRuleForm((p) => ({ ...p, code: e.target.value }))} placeholder="EMP-GRADE-A" /></Field>
            <Field label="Co-pay %"><Input type="number" value={ruleForm.coPayPct} onChange={(e) => setRuleForm((p) => ({ ...p, coPayPct: Number(e.target.value) }))} /></Field>
          </div>
          <Field label="Rule Name"><Input required value={ruleForm.name} onChange={(e) => setRuleForm((p) => ({ ...p, name: e.target.value }))} placeholder="Regular Staff & Retiree Policy" /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Annual Limit ₹ (0 = unlimited)"><Input type="number" value={ruleForm.annualLimitRupees} onChange={(e) => setRuleForm((p) => ({ ...p, annualLimitRupees: Number(e.target.value) }))} /></Field>
            <Field label="Room Entitlement">
              <Select value={ruleForm.roomEntitlement} onChange={(e) => setRuleForm((p) => ({ ...p, roomEntitlement: e.target.value }))}>
                <option value="general">General</option><option value="semi_private">Semi-Private</option><option value="private">Private</option><option value="icu">ICU</option>
              </Select>
            </Field>
          </div>
          <Checkbox label="Retired employees eligible" checked={ruleForm.retiredEligible} onChange={(e) => setRuleForm((p) => ({ ...p, retiredEligible: e.target.checked }))} />
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRuleModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Save Rule</Button></div>
        </form>
      </Modal>

      <Modal open={benModal} onClose={() => setBenModal(false)} title="Register Employee / Dependent Beneficiary">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await registerBeneficiaryAction(benForm);
              if (toastR(r) && r.ok) {
                setBenModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Eligibility Category Rule">
            <Select value={benForm.categoryRuleId} onChange={(e) => setBenForm((p) => ({ ...p, categoryRuleId: e.target.value }))}>
              {rules.map((r) => <option key={r.id} value={r.id}>{r.code} · {r.name}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Health ID"><Input required value={benForm.employeeHealthId} onChange={(e) => setBenForm((p) => ({ ...p, employeeHealthId: e.target.value }))} placeholder="EHI-10023" /></Field>
            <Field label="Employee Number"><Input required value={benForm.employeeNumber} onChange={(e) => setBenForm((p) => ({ ...p, employeeNumber: e.target.value }))} /></Field>
          </div>
          <Field label="Beneficiary Full Name"><Input required value={benForm.fullName} onChange={(e) => setBenForm((p) => ({ ...p, fullName: e.target.value }))} /></Field>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setBenModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Register Beneficiary</Button></div>
        </form>
      </Modal>

      <Modal open={refModal} onClose={() => setRefModal(false)} title="Issue External Referral Authorization">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await issueReferralAuthAction({
                hospitalId: activeHospitalId,
                beneficiaryId: refForm.beneficiaryId,
                patientId: refForm.patientId,
                referredHospitalName: refForm.referredHospitalName,
                reason: refForm.reason,
                approvedLimitRupees: Number(refForm.approvedLimitRupees),
                validUntil: refForm.validUntil,
              });
              if (toastR(r) && r.ok) {
                setRefModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Beneficiary">
            <Select value={refForm.beneficiaryId} onChange={(e) => setRefForm((p) => ({ ...p, beneficiaryId: e.target.value }))}>
              {beneficiaries.map((b) => <option key={b.id} value={b.id}>{b.employeeHealthId} · {b.fullName}</option>)}
            </Select>
          </Field>
          <Field label="Patient">
            <Select value={refForm.patientId} onChange={(e) => setRefForm((p) => ({ ...p, patientId: e.target.value }))}>
              {patients.map((pt) => <option key={pt.id} value={pt.id}>{pt.uhid} · {pt.fullName}</option>)}
            </Select>
          </Field>
          <Field label="Referred Empanelled Hospital *"><Input required value={refForm.referredHospitalName} onChange={(e) => setRefForm((p) => ({ ...p, referredHospitalName: e.target.value }))} placeholder="AIIMS Bhubaneswar / Apex Heart Institute" /></Field>
          <Field label="Clinical Reason *"><Input required value={refForm.reason} onChange={(e) => setRefForm((p) => ({ ...p, reason: e.target.value }))} placeholder="Tertiary cardiac intervention not available on campus" /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Approved Limit ₹"><Input type="number" min={1} required value={refForm.approvedLimitRupees} onChange={(e) => setRefForm((p) => ({ ...p, approvedLimitRupees: Number(e.target.value) }))} /></Field>
            <Field label="Valid Until"><Input type="date" required value={refForm.validUntil} onChange={(e) => setRefForm((p) => ({ ...p, validUntil: e.target.value }))} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRefModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Approve Referral</Button></div>
        </form>
      </Modal>

      <Modal open={claimModal} onClose={() => setClaimModal(false)} title="Submit Insurance / TPA Claim">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeHospitalId) return;
            start(async () => {
              const r = await createInsuranceClaimAction({
                hospitalId: activeHospitalId,
                patientId: claimForm.patientId,
                providerId: claimForm.providerId || undefined,
                providerCode: claimForm.providerId ? undefined : claimForm.providerCode,
                providerName: claimForm.providerId ? undefined : claimForm.providerName,
                policyNumber: claimForm.policyNumber,
                claimedAmountRupees: Number(claimForm.claimedAmountRupees),
              });
              if (toastR(r) && r.ok) {
                setClaimModal(false);
                router.refresh();
              }
            });
          }}
          className="flex flex-col gap-3"
        >
          <Field label="Patient">
            <Select value={claimForm.patientId} onChange={(e) => setClaimForm((p) => ({ ...p, patientId: e.target.value }))}>
              {patients.map((pt) => <option key={pt.id} value={pt.id}>{pt.uhid} · {pt.fullName}</option>)}
            </Select>
          </Field>
          <Field label="Policy Number"><Input required value={claimForm.policyNumber} onChange={(e) => setClaimForm((p) => ({ ...p, policyNumber: e.target.value }))} /></Field>
          <Field label="Claimed Amount ₹"><Input type="number" required value={claimForm.claimedAmountRupees} onChange={(e) => setClaimForm((p) => ({ ...p, claimedAmountRupees: Number(e.target.value) }))} /></Field>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setClaimModal(false)}>Cancel</Button><Button type="submit" variant="primary" disabled={pending}>Submit Claim</Button></div>
        </form>
      </Modal>
    </div>
  );
}
