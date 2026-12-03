import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { nextSeq, pad } from "@/server/sequence";
import { UserError } from "@/server/action";
import { dateOnly, todayISO } from "@/lib/dates";
import { authorizeHms, authorizeHospitalScope, requireOrgForTenant, type HmsCtx } from "../context";
import {
  createBeneficiaryRuleSchema,
  createHospitalInvoiceSchema,
  createServiceItemSchema,
  createTariffPlanSchema,
  createTpaClaimSchema,
  issueReferralAuthSchema,
  recordHospitalPaymentSchema,
  registerBeneficiarySchema,
  updateClaimStatusSchema,
} from "./contracts";

export type ConfigurableRuleShape = {
  employmentTypes: readonly string[];
  retiredEligible: boolean;
  spouseEligible: boolean;
  childMaxAgeYears: number;
  annualLimitPaise: bigint;
  coPayPct: number;
  opdCovered: boolean;
  ipdCovered: boolean;
  active: boolean;
};

export type BeneficiaryMemberShape = {
  employmentStatus: string;
  relationship: string;
  dob: Date | null;
  annualUsedPaise: bigint;
  eligibilityStatus: string;
  validUntil: Date | null;
};

/**
 * Pure configurable eligibility evaluator for Employee Health & Corporate Beneficiary coverage.
 * Reads all thresholds dynamically from DB-backed BeneficiaryCategoryRule (zero hardcoded employer rules).
 */
export function evaluateBeneficiaryEligibility(params: {
  rule: ConfigurableRuleShape;
  member: BeneficiaryMemberShape;
  billingType: "opd" | "ipd" | "er" | "corporate" | "insurance";
  netAmountPaise: bigint;
  asOfDate?: Date;
}) {
  const { rule, member, billingType, netAmountPaise } = params;
  const now = params.asOfDate ?? new Date();

  if (!rule.active) return { eligible: false, reason: "Beneficiary rule is inactive.", corporateSharePaise: 0n, patientSharePaise: netAmountPaise };
  if (member.eligibilityStatus !== "eligible") return { eligible: false, reason: `Member status is ${member.eligibilityStatus}.`, corporateSharePaise: 0n, patientSharePaise: netAmountPaise };
  if (member.validUntil && member.validUntil < now) return { eligible: false, reason: "Beneficiary validity has expired.", corporateSharePaise: 0n, patientSharePaise: netAmountPaise };
  if (member.employmentStatus === "retired" && !rule.retiredEligible) return { eligible: false, reason: "Rule does not cover retired personnel.", corporateSharePaise: 0n, patientSharePaise: netAmountPaise };
  if (member.relationship === "spouse" && !rule.spouseEligible) return { eligible: false, reason: "Rule excludes spouse dependents.", corporateSharePaise: 0n, patientSharePaise: netAmountPaise };
  if (member.relationship === "child" && member.dob) {
    const ageYears = (now.getTime() - member.dob.getTime()) / (365.25 * 86_400_000);
    if (ageYears > rule.childMaxAgeYears) {
      return { eligible: false, reason: `Child age exceeds configured limit (${rule.childMaxAgeYears} yrs).`, corporateSharePaise: 0n, patientSharePaise: netAmountPaise };
    }
  }
  if (billingType === "opd" && !rule.opdCovered) return { eligible: false, reason: "OPD billing is not covered by this category rule.", corporateSharePaise: 0n, patientSharePaise: netAmountPaise };
  if (billingType === "ipd" && !rule.ipdCovered) return { eligible: false, reason: "IPD billing is not covered by this category rule.", corporateSharePaise: 0n, patientSharePaise: netAmountPaise };

  let covered = (netAmountPaise * BigInt(100 - rule.coPayPct)) / 100n;
  if (rule.annualLimitPaise > 0n) {
    const remaining = rule.annualLimitPaise > member.annualUsedPaise ? rule.annualLimitPaise - member.annualUsedPaise : 0n;
    if (covered > remaining) covered = remaining;
  }

  return {
    eligible: true,
    reason: null as string | null,
    corporateSharePaise: covered,
    patientSharePaise: netAmountPaise - covered,
  };
}

export async function createTariffPlan(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.billing.manage", { write: true });
  const i = createTariffPlanSchema.parse(raw);
  return db.hospitalTariffPlan.create({
    data: { tenantId: ctx.tenantId, code: i.code, name: i.name, planType: i.planType, discountPct: i.discountPct },
  });
}

export async function createServiceItem(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.billing.manage", { write: true });
  const i = createServiceItemSchema.parse(raw);
  return db.hospitalServiceItem.create({
    data: {
      tenantId: ctx.tenantId,
      code: i.code,
      name: i.name,
      category: i.category,
      baseRatePaise: BigInt(Math.round(i.baseRateRupees * 100)),
      taxPct: i.taxPct,
      isPackage: i.isPackage,
    },
  });
}

export async function createBeneficiaryCategoryRule(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.beneficiary.manage", { write: true });
  const i = createBeneficiaryRuleSchema.parse(raw);
  const org = await requireOrgForTenant(db, ctx.tenantId);

  return db.beneficiaryCategoryRule.create({
    data: {
      tenantId: ctx.tenantId,
      organizationId: org.id,
      code: i.code,
      name: i.name,
      employmentTypes: i.employmentTypes,
      maxDependents: i.maxDependents,
      childMaxAgeYears: i.childMaxAgeYears,
      spouseEligible: i.spouseEligible,
      retiredEligible: i.retiredEligible,
      annualLimitPaise: BigInt(Math.round(i.annualLimitRupees * 100)),
      coPayPct: i.coPayPct,
      requiresReferralAuth: i.requiresReferralAuth,
      opdCovered: i.opdCovered,
      ipdCovered: i.ipdCovered,
      roomEntitlement: i.roomEntitlement,
    },
  });
}

export async function registerEmployeeBeneficiary(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.beneficiary.manage", { write: true });
  const i = registerBeneficiarySchema.parse(raw);
  const org = await requireOrgForTenant(db, ctx.tenantId);

  const rule = await db.beneficiaryCategoryRule.findFirst({
    where: { id: i.categoryRuleId, tenantId: ctx.tenantId },
  });
  if (!rule) throw new UserError("Beneficiary category rule not found.");

  return db.employeeBeneficiary.create({
    data: {
      tenantId: ctx.tenantId,
      organizationId: org.id,
      patientId: i.patientId ?? null,
      categoryRuleId: rule.id,
      employeeHealthId: i.employeeHealthId,
      employeeNumber: i.employeeNumber,
      fullName: i.fullName,
      employmentStatus: i.employmentStatus,
      relationship: i.relationship,
      sponsorEmployeeNo: i.sponsorEmployeeNo || null,
      dob: i.dob ? dateOnly(i.dob) : null,
      validUntil: i.validUntil ? dateOnly(i.validUntil) : null,
    },
  });
}

export async function issueReferralAuthorization(ctx: HmsCtx, raw: unknown) {
  const i = issueReferralAuthSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.beneficiary.manage", hospitalId: i.hospitalId, patientId: i.patientId, write: true });

  const year = todayISO().slice(0, 4);
  const seq = await nextSeq(db, ctx.tenantId, `REFAUTH:${year}`);
  return db.referralAuthorization.create({
    data: {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      beneficiaryId: i.beneficiaryId,
      patientId: i.patientId,
      authNo: `REFA-${year}-${pad(seq, 5)}`,
      referredHospitalName: i.referredHospitalName,
      reason: i.reason,
      approvedLimitPaise: BigInt(Math.round(i.approvedLimitRupees * 100)),
      validUntil: dateOnly(i.validUntil),
      approvedBy: ctx.userName,
    },
  });
}

export async function createHospitalInvoice(ctx: HmsCtx, raw: unknown) {
  const i = createHospitalInvoiceSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.billing.manage", hospitalId: i.hospitalId, patientId: i.patientId, write: true });

  return db.$transaction(async (tx) => {
    const org = await requireOrgForTenant(tx, ctx.tenantId);

    const plan = i.tariffPlanId
      ? await tx.hospitalTariffPlan.findFirst({ where: { id: i.tariffPlanId, tenantId: ctx.tenantId, active: true } })
      : null;

    let subtotalPaise = 0n;
    const preparedLines = i.lines.map((l) => {
      const unitRatePaise = BigInt(Math.round(l.unitRateRupees * 100));
      const totalPaise = unitRatePaise * BigInt(l.qty);
      subtotalPaise += totalPaise;
      return {
        serviceItemId: l.serviceItemId ?? null,
        description: l.description,
        category: l.category,
        qty: l.qty,
        unitRatePaise,
        totalPaise,
      };
    });

    const discountPaise = plan ? (subtotalPaise * BigInt(plan.discountPct)) / 100n : 0n;
    const netPaise = subtotalPaise - discountPaise;

    let corporateSharePaise = 0n;
    let patientSharePaise = netPaise;

    if (i.beneficiaryId) {
      const ben = await tx.employeeBeneficiary.findFirst({
        where: { id: i.beneficiaryId, tenantId: ctx.tenantId },
        include: { categoryRule: true },
      });
      if (!ben) throw new UserError("Beneficiary record not found.");
      const evalResult = evaluateBeneficiaryEligibility({
        rule: ben.categoryRule,
        member: ben,
        billingType: i.billingType,
        netAmountPaise: netPaise,
      });
      if (!evalResult.eligible) {
        throw new UserError(`Beneficiary not eligible: ${evalResult.reason}`);
      }
      corporateSharePaise = evalResult.corporateSharePaise;
      patientSharePaise = evalResult.patientSharePaise;
      if (corporateSharePaise > 0n) {
        await tx.employeeBeneficiary.update({
          where: { id: ben.id },
          data: { annualUsedPaise: { increment: corporateSharePaise } },
        });
      }
    }

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `HINV:${org.code}:${year}`);
    const invoiceNo = `HINV-${year}-${pad(seq, 6)}`;

    const invoice = await tx.hospitalInvoice.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: org.id,
        hospitalId: i.hospitalId,
        patientId: i.patientId,
        admissionId: i.admissionId ?? null,
        tariffPlanId: plan?.id ?? null,
        beneficiaryId: i.beneficiaryId ?? null,
        invoiceNo,
        billingType: i.billingType,
        subtotalPaise,
        discountPaise,
        taxPaise: 0n,
        netPaise,
        corporateSharePaise,
        patientSharePaise,
        paidPaise: 0n,
        duePaise: patientSharePaise,
        status: patientSharePaise === 0n ? "settled" : "finalized",
        createdBy: ctx.userName,
        lines: {
          create: preparedLines.map((l) => ({
            tenantId: ctx.tenantId,
            ...l,
            coveredByPlan: corporateSharePaise > 0n,
          })),
        },
      },
      include: { lines: true },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "hms.billing.invoice_create",
      entity: "HospitalInvoice",
      entityId: invoice.id,
      ip: ctx.ip,
      after: { invoiceNo, netPaise: Number(netPaise), corporateSharePaise: Number(corporateSharePaise) },
    });

    return invoice;
  });
}

export async function recordHospitalPayment(ctx: HmsCtx, raw: unknown) {
  const i = recordHospitalPaymentSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, {
    perm: i.kind === "refund" ? "hms.billing.refund" : "hms.billing.manage",
    hospitalId: i.hospitalId,
    write: true,
  });

  return db.$transaction(async (tx) => {
    const inv = await tx.hospitalInvoice.findFirst({
      where: { id: i.invoiceId, tenantId: ctx.tenantId, hospitalId: i.hospitalId },
    });
    if (!inv) throw new UserError("Hospital invoice not found.");

    const amountPaise = BigInt(Math.round(i.amountRupees * 100));
    if (i.kind === "payment" && amountPaise > inv.duePaise) {
      throw new UserError(`Payment exceeds remaining due amount (${(Number(inv.duePaise) / 100).toFixed(2)}).`);
    }
    if (i.kind === "refund" && amountPaise > inv.paidPaise) {
      throw new UserError("Refund exceeds amount already paid.");
    }

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `HRCT:${year}`);
    const receiptNo = `${i.kind === "refund" ? "HRFD" : "HRCT"}-${year}-${pad(seq, 6)}`;

    const payment = await tx.hospitalPayment.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        invoiceId: inv.id,
        receiptNo,
        kind: i.kind,
        mode: i.mode,
        amountPaise,
        referenceNo: i.referenceNo || null,
        cashierId: ctx.userId,
        cashierName: ctx.userName,
      },
    });

    const nextPaid = i.kind === "payment" ? inv.paidPaise + amountPaise : inv.paidPaise - amountPaise;
    const nextDue = inv.patientSharePaise > nextPaid ? inv.patientSharePaise - nextPaid : 0n;
    const nextStatus = i.kind === "refund" && nextPaid === 0n ? "refunded" : nextDue === 0n ? "paid" : "partially_paid";

    await tx.hospitalInvoice.update({
      where: { id: inv.id },
      data: { paidPaise: nextPaid, duePaise: nextDue, status: nextStatus },
    });

    return payment;
  });
}

export async function createOrUpdateInsuranceClaim(ctx: HmsCtx, raw: unknown) {
  const i = createTpaClaimSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.insurance.manage", hospitalId: i.hospitalId, patientId: i.patientId, write: true });

  return db.$transaction(async (tx) => {
    let providerId = i.providerId;
    if (!providerId) {
      if (!i.providerCode || !i.providerName) throw new UserError("Provide an existing TPA/Insurer ID or code + name.");
      const prov = await tx.insuranceTpaProvider.upsert({
        where: { tenantId_code: { tenantId: ctx.tenantId, code: i.providerCode.toUpperCase() } },
        update: { name: i.providerName, tpaType: i.tpaType },
        create: { tenantId: ctx.tenantId, code: i.providerCode.toUpperCase(), name: i.providerName, tpaType: i.tpaType },
      });
      providerId = prov.id;
    }

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `CLM:${year}`);
    const claimNo = `CLM-${year}-${pad(seq, 6)}`;

    return tx.insuranceClaim.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        providerId,
        patientId: i.patientId,
        invoiceId: i.invoiceId ?? null,
        admissionId: i.admissionId ?? null,
        claimNo,
        policyNumber: i.policyNumber,
        preauthAmountPaise: BigInt(Math.round(i.preauthAmountRupees * 100)),
        claimedAmountPaise: BigInt(Math.round(i.claimedAmountRupees * 100)),
      },
    });
  });
}

export async function updateInsuranceClaimStatus(ctx: HmsCtx, raw: unknown) {
  const i = updateClaimStatusSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.insurance.manage", hospitalId: i.hospitalId, write: true });

  return db.insuranceClaim.update({
    where: { id: i.claimId },
    data: {
      status: i.status,
      approvedAmountPaise: i.approvedAmountRupees !== undefined ? BigInt(Math.round(i.approvedAmountRupees * 100)) : undefined,
      settledAmountPaise: i.settledAmountRupees !== undefined ? BigInt(Math.round(i.settledAmountRupees * 100)) : undefined,
      rejectionReason: i.rejectionReason ?? null,
      settledAt: i.status === "settled" ? new Date() : undefined,
    },
  });
}

export async function getBillingAndBeneficiariesOverview(ctx: HmsCtx, hospitalId?: string) {
  authorizeHms(ctx, "hms.billing.view");
  const hospitals = await db.hospital.findMany({
    where: { tenantId: ctx.tenantId, active: true },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true },
  });
  const activeHospitalId = hospitalId ?? hospitals[0]?.id;
  if (!activeHospitalId) {
    return {
      hospitals,
      activeHospitalId: null,
      plans: [],
      services: [],
      rules: [],
      beneficiaries: [],
      invoices: [],
      claims: [],
      providers: [],
      patients: [],
    };
  }

  const [plans, services, rules, beneficiaries, invoices, claims, providers, patients] = await Promise.all([
    db.hospitalTariffPlan.findMany({ where: { tenantId: ctx.tenantId, active: true }, orderBy: { code: "asc" } }),
    db.hospitalServiceItem.findMany({ where: { tenantId: ctx.tenantId, active: true }, orderBy: { code: "asc" } }),
    db.beneficiaryCategoryRule.findMany({ where: { tenantId: ctx.tenantId, active: true }, orderBy: { code: "asc" } }),
    db.employeeBeneficiary.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: "desc" },
      take: 60,
      include: { categoryRule: { select: { code: true, name: true, coPayPct: true, roomEntitlement: true } } },
    }),
    db.hospitalInvoice.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        patient: { select: { uhid: true, fullName: true } },
        payments: { orderBy: { paidAt: "desc" } },
      },
    }),
    db.insuranceClaim.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { submittedAt: "desc" },
      take: 40,
      include: {
        patient: { select: { uhid: true, fullName: true } },
        provider: { select: { code: true, name: true } },
      },
    }),
    db.insuranceTpaProvider.findMany({ where: { tenantId: ctx.tenantId, active: true }, orderBy: { name: "asc" } }),
    db.patient.findMany({
      where: { tenantId: ctx.tenantId, status: "active" },
      orderBy: { createdAt: "desc" },
      take: 80,
      select: { id: true, uhid: true, fullName: true },
    }),
  ]);

  return { hospitals, activeHospitalId, plans, services, rules, beneficiaries, invoices, claims, providers, patients };
}
