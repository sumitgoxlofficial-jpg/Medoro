import { bootstrapHospitalOrg, getHmsOverview } from "@/domain/hms/org/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return hmsApi(req, (ctx) => getHmsOverview(ctx));
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => bootstrapHospitalOrg(ctx, body), { mutate: true, created: true });
}
