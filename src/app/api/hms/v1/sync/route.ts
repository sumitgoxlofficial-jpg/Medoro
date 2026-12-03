import { getSyncOverview, pushSyncBatch, registerSyncNode } from "@/domain/hms/sync/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return hmsApi(req, (ctx) => getSyncOverview(ctx));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.kind === "push") return hmsApi(req, (ctx) => pushSyncBatch(ctx, body), { mutate: true, created: true });
  return hmsApi(req, (ctx) => registerSyncNode(ctx, body), { mutate: true, created: true });
}
