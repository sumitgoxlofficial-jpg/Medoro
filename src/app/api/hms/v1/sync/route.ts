import { getSyncOverview, pullSyncDelta, pushSyncBatch, registerSyncNode } from "@/domain/hms/sync/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  if (sp.get("mode") === "pull") {
    const nodeCode = sp.get("nodeCode") ?? "";
    const sinceIso = sp.get("sinceIso") ?? undefined;
    const limit = sp.get("limit") ? Number(sp.get("limit")) : undefined;
    return hmsApi(req, (ctx) => pullSyncDelta(ctx, { nodeCode, sinceIso, limit }));
  }
  return hmsApi(req, (ctx) => getSyncOverview(ctx));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.kind === "push") return hmsApi(req, (ctx) => pushSyncBatch(ctx, body), { mutate: true, created: true });
  return hmsApi(req, (ctx) => registerSyncNode(ctx, body), { mutate: true, created: true });
}
