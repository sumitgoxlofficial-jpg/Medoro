import { z } from "zod";
import type { GcFinanceModel } from "@prisma/client";

export const CommissionEvalSchema = z.object({
  agentId: z.string().min(1),
  agentVerified: z.boolean(),
  agreementSigned: z.boolean(),
  invoiceCurrency: z.string().min(3).max(4).default("USD"),
  coordinationFeeMinor: z.number().int().min(0),
  hospitalTreatmentMinor: z.number().int().min(0),
  collectedMinor: z.number().int().min(0),
  refundedMinor: z.number().int().min(0).default(0),
  totalInvoiceMinor: z.number().int().min(1),
  financeModel: z.enum(["hospital_direct", "coordinated_authorized"]),
  rateBps: z.number().int().min(0).max(5000).default(1500), // 15.00%
  categorySlug: z.string().default("cardiac"),
  excludedCategories: z.array(z.string()).default(["organ_transplant_restricted"]),
  requiresSignedAgreement: z.boolean().default(true),
  requiresCollectedFunds: z.boolean().default(true),
});

export type CommissionEvalInput = z.infer<typeof CommissionEvalSchema>;

export interface CommissionEvalResult {
  eligible: boolean;
  payoutStatus: "eligible" | "pending_verification" | "reversed_refund";
  ineligibleReason: string | null;
  eligibleBaseMinor: number;
  commissionMinor: number;
  netCollectedMinor: number;
  currency: string;
}

/**
 * Configurable Agent Commission Eligibility Engine:
 * - Never assumes every referral qualifies for commission.
 * - Requires verified partner + active agreement + net non-refunded collections + allowed category.
 * - Under Model A (`hospital_direct`), commission computes strictly on MEDORO/operator net coordination fees unless separate hospital agreement applies.
 */
export function evaluateAgentCommission(raw: unknown): CommissionEvalResult {
  const inData = CommissionEvalSchema.parse(raw);
  const netCollectedMinor = Math.max(0, inData.collectedMinor - inData.refundedMinor);

  if (inData.excludedCategories.includes(inData.categorySlug)) {
    return {
      eligible: false,
      payoutStatus: "pending_verification",
      ineligibleReason: `Category '${inData.categorySlug}' excluded under tenant commission rules or statutory law`,
      eligibleBaseMinor: 0,
      commissionMinor: 0,
      netCollectedMinor,
      currency: inData.invoiceCurrency,
    };
  }

  if (!inData.agentVerified) {
    return {
      eligible: false,
      payoutStatus: "pending_verification",
      ineligibleReason: "Agent KYC / partner verification has not been approved yet",
      eligibleBaseMinor: 0,
      commissionMinor: 0,
      netCollectedMinor,
      currency: inData.invoiceCurrency,
    };
  }

  if (inData.requiresSignedAgreement && !inData.agreementSigned) {
    return {
      eligible: false,
      payoutStatus: "pending_verification",
      ineligibleReason: "Signed commercial referral agreement is required before commission eligibility",
      eligibleBaseMinor: 0,
      commissionMinor: 0,
      netCollectedMinor,
      currency: inData.invoiceCurrency,
    };
  }

  if (inData.refundedMinor > 0 && inData.refundedMinor >= inData.collectedMinor) {
    return {
      eligible: false,
      payoutStatus: "reversed_refund",
      ineligibleReason: "Full invoice refund voided referral commission eligibility",
      eligibleBaseMinor: 0,
      commissionMinor: 0,
      netCollectedMinor,
      currency: inData.invoiceCurrency,
    };
  }

  if (inData.requiresCollectedFunds && netCollectedMinor <= 0) {
    return {
      eligible: false,
      payoutStatus: "pending_verification",
      ineligibleReason: "No verified collected net funds received against invoice yet",
      eligibleBaseMinor: 0,
      commissionMinor: 0,
      netCollectedMinor,
      currency: inData.invoiceCurrency,
    };
  }

  // Compute collected proportion applied to eligible fee base (all integer arithmetic)
  const collectionRatioBps = Math.min(
    10000,
    Math.round((netCollectedMinor * 10000) / Math.max(1, inData.totalInvoiceMinor)),
  );
  const rawBaseMinor =
    inData.financeModel === "hospital_direct"
      ? inData.coordinationFeeMinor
      : inData.coordinationFeeMinor + Math.round(inData.hospitalTreatmentMinor * 0.12);

  const eligibleBaseMinor = Math.round((rawBaseMinor * collectionRatioBps) / 10000);
  const commissionMinor = Math.round((eligibleBaseMinor * inData.rateBps) / 10000);

  return {
    eligible: commissionMinor > 0,
    payoutStatus: commissionMinor > 0 ? "eligible" : "pending_verification",
    ineligibleReason: commissionMinor > 0 ? null : "Eligible net fee base is zero",
    eligibleBaseMinor,
    commissionMinor,
    netCollectedMinor,
    currency: inData.invoiceCurrency,
  };
}

export interface ScenarioAssumptionInput {
  monthlyQualifiedEnquiries: number;
  conversionRatePct: number;
  assumedAvgHospitalBillUsd: number;
  assumedCoordinationMarginPct: number;
  assumedAgentSharePct: number;
  assumedPaidAcquisitionCacUsd: number;
  saasTenantsActive: number;
  avgSaasMrrUsd: number;
}

export interface ScenarioProjectionOutput {
  projectedMonthlyBookings: number;
  projectedGrossMedicalVolumeUsd: number;
  projectedCoordinationRevenueUsd: number;
  projectedAgentCommissionsUsd: number;
  projectedMarketingSpendUsd: number;
  projectedSaaSMrrUsd: number;
  projectedNetOperatorContributionUsd: number;
  disclaimer: string;
}

/**
 * Parameterized unit-economics scenario modeler:
 * Explicitly accepts user-adjustable assumptions rather than claiming undisclosed competitor margins or CAC.
 */
export function calculateRevenueScenario(a: ScenarioAssumptionInput): ScenarioProjectionOutput {
  const bookings = Math.round((a.monthlyQualifiedEnquiries * a.conversionRatePct) / 100);
  const grossMedUsd = bookings * a.assumedAvgHospitalBillUsd;
  const coordRevUsd = Math.round((grossMedUsd * a.assumedCoordinationMarginPct) / 100);
  const agentCommUsd = Math.round((coordRevUsd * a.assumedAgentSharePct) / 100);
  const cacUsd = bookings * a.assumedPaidAcquisitionCacUsd;
  const saasMrrUsd = a.saasTenantsActive * a.avgSaasMrrUsd;
  const netUsd = coordRevUsd - agentCommUsd - cacUsd + saasMrrUsd;

  return {
    projectedMonthlyBookings: bookings,
    projectedGrossMedicalVolumeUsd: grossMedUsd,
    projectedCoordinationRevenueUsd: coordRevUsd,
    projectedAgentCommissionsUsd: agentCommUsd,
    projectedMarketingSpendUsd: cacUsd,
    projectedSaaSMrrUsd: saasMrrUsd,
    projectedNetOperatorContributionUsd: netUsd,
    disclaimer:
      "Projection based strictly on configurable planning assumptions; competitor gross margins, commission splits, and CAC are undisclosed publicly.",
  };
}

export function buildInvoiceTotals(input: {
  financeModel: GcFinanceModel;
  hospitalTreatmentMinor: number;
  coordinationFeeMinor: number;
  travelLodgingMinor: number;
  taxMinor: number;
}): { totalMinor: number; note: string } {
  if (input.financeModel === "hospital_direct") {
    // Model A: MEDORO collects/tracks coordination + optional logistics fees cleanly separated from direct hospital settlement
    const directTracked = input.coordinationFeeMinor + input.travelLodgingMinor + input.taxMinor;
    return {
      totalMinor: directTracked,
      note: "Model A (Hospital-Direct): Patient settles clinical bills directly with the verified hospital; MEDORO/Operator tracks coordination & travel logistics separately.",
    };
  }
  const consolidated =
    input.hospitalTreatmentMinor +
    input.coordinationFeeMinor +
    input.travelLodgingMinor +
    input.taxMinor;
  return {
    totalMinor: consolidated,
    note: "Model B (Authorized Coordinated Billing): Consolidated itemized package subject to bilateral hospital authorization & tax/payment compliance.",
  };
}
