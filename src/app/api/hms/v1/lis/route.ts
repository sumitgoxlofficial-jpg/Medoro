import { createLabTestCatalog, getLisOverview, registerDirectLabOrder } from "@/domain/hms/lis/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const hospitalId = new URL(req.url).searchParams.get("hospitalId") ?? undefined;
  return hmsApi(req, (ctx) => getLisOverview(ctx, hospitalId));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.kind === "catalog") {
    return hmsApi(req, (ctx) => createLabTestCatalog(ctx, body), { mutate: true, created: true });
  }
  return hmsApi(req, (ctx) => registerDirectLabOrder(ctx, body), { mutate: true, created: true });
}
