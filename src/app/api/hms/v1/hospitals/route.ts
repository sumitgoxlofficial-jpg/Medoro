import { createHospital, listHospitals, updateHospital } from "@/domain/hms/org/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return hmsApi(req, (ctx) => listHospitals(ctx));
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => createHospital(ctx, body), { mutate: true, created: true });
}

export async function PATCH(req: Request) {
  const body = (await req.json().catch(() => null)) as { id?: string } | null;
  return hmsApi(req, (ctx) => updateHospital(ctx, String(body?.id ?? ""), body), { mutate: true });
}
