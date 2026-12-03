import {
  createBeneficiaryCategoryRule,
  createHospitalInvoice,
  createOrUpdateInsuranceClaim,
  createServiceItem,
  createTariffPlan,
  getBillingAndBeneficiariesOverview,
  issueReferralAuthorization,
  recordHospitalPayment,
  registerEmployeeBeneficiary,
  updateInsuranceClaimStatus,
} from "@/domain/hms/billing/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const hospitalId = new URL(req.url).searchParams.get("hospitalId") ?? undefined;
  return hmsApi(req, (ctx) => getBillingAndBeneficiariesOverview(ctx, hospitalId));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = body?.kind;
  if (kind === "tariff_plan") return hmsApi(req, (ctx) => createTariffPlan(ctx, body), { mutate: true, created: true });
  if (kind === "service_item") return hmsApi(req, (ctx) => createServiceItem(ctx, body), { mutate: true, created: true });
  if (kind === "beneficiary_rule") return hmsApi(req, (ctx) => createBeneficiaryCategoryRule(ctx, body), { mutate: true, created: true });
  if (kind === "beneficiary") return hmsApi(req, (ctx) => registerEmployeeBeneficiary(ctx, body), { mutate: true, created: true });
  if (kind === "referral_auth") return hmsApi(req, (ctx) => issueReferralAuthorization(ctx, body), { mutate: true, created: true });
  if (kind === "payment") return hmsApi(req, (ctx) => recordHospitalPayment(ctx, body), { mutate: true, created: true });
  if (kind === "claim") return hmsApi(req, (ctx) => createOrUpdateInsuranceClaim(ctx, body), { mutate: true, created: true });
  if (kind === "claim_status") return hmsApi(req, (ctx) => updateInsuranceClaimStatus(ctx, body), { mutate: true });
  return hmsApi(req, (ctx) => createHospitalInvoice(ctx, body), { mutate: true, created: true });
}
