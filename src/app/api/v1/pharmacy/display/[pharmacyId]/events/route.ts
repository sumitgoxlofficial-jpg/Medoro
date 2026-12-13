import { createHash } from "node:crypto";
import { db } from "@/server/db";
import { getHmsCtx, sseResponse } from "../../../../_lib";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(req: Request, { params }: { params: Promise<{ pharmacyId: string }> }) {
  const { pharmacyId } = await params;
  const key = new URL(req.url).searchParams.get("key");
  const p = await db.pfPharmacy.findUnique({ where: { id: pharmacyId }, select: { tenantId: true, displayTokenHash: true } });
  if (!p) return new Response("Not found", { status: 404 });
  const keyOk = !!key && !!p.displayTokenHash && createHash("sha256").update(key).digest("hex") === p.displayTokenHash;
  const ctx = keyOk ? null : await getHmsCtx();
  if (!keyOk && (!ctx || ctx.tenantId !== p.tenantId)) return new Response("Forbidden", { status: 403 });
  return sseResponse(req, p.tenantId, new Set(["PfQueueToken", "PfOrder", "PfCounter"]));
}
