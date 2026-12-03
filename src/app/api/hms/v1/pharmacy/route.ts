import { getHospitalPharmacyOverview, upsertDrugInteractionRule } from "@/domain/hms/pharmacy/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const hospitalId = new URL(req.url).searchParams.get("hospitalId") ?? undefined;
  return hmsApi(req, (ctx) => getHospitalPharmacyOverview(ctx, hospitalId));
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => upsertDrugInteractionRule(ctx, body), { mutate: true, created: true });
}
