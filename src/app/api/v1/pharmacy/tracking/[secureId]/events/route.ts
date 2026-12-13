import { db } from "@/server/db";
import { TRACKING_TABLES } from "@/domain/pharmaflow/tracking";
import { clientIp, sseResponse } from "../../../../_lib";
import { enforce } from "@/server/ratelimit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/** Change stream for one order: tells the tracking page when to re-fetch. Carries no data. */
export async function GET(req: Request, { params }: { params: Promise<{ secureId: string }> }) {
  const { secureId } = await params;
  try { await enforce("pfTrack", clientIp(req)); } catch { return new Response("Too many requests", { status: 429 }); }
  const o = await db.pfOrder.findUnique({ where: { trackingToken: secureId }, select: { tenantId: true, trackingRevokedAt: true } });
  if (!o || o.trackingRevokedAt) return new Response("Not found", { status: 404 });
  return sseResponse(req, o.tenantId, TRACKING_TABLES);
}
