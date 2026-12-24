import { z } from "zod";
import { zId } from "@/lib/id";
import { getCtx } from "@/server/context";
import { rejectCrossSite } from "@/server/csrf";
import { checkConnection } from "@/server/abdm/connection";

const input = z.union([
  z.strictObject({ facilityId: zId(), action: z.enum(["check", "inspect"]).optional() }),
  z.strictObject({ facilityId: zId(), action: z.enum(["activate", "retry-scan"]), confirmed: z.literal(true) }),
]);
const statuses = { delivered: 200, idle: 200, mismatch: 409, registered: 200, empty: 200, unconfirmed: 202, conflict: 409, ineligible: 409, unconfigured: 409, connected: 200, disabled: 409, failed: 502, blocked: 502, limited: 429 };

function reply(result: string, status: number) {
  return Response.json({ result }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const blocked = rejectCrossSite(req);
  if (blocked) return blocked;
  const ctx = await getCtx();
  if (!ctx) return reply("denied", 401);
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply("invalid", 400);
  try {
    const result = await checkConnection(ctx, parsed.data.facilityId, parsed.data.action);
    return reply(result, statuses[result]);
  } catch {
    return reply("denied", 403);
  }
}
