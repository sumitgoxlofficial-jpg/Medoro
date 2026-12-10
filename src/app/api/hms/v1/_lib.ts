import "server-only";
import { ZodError } from "zod";
import { getHmsCtx } from "@/domain/hms/next-context";
import type { HmsCtx } from "@/domain/hms/context";
import { HmsForbiddenError } from "@/domain/hms/permissions";
import { UserError } from "@/server/action";
import { rejectCrossSite } from "@/server/csrf";
import { log } from "@/server/log";
import { limited, userKey, type Bucket } from "@/server/ratelimit";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function serializeJson(data: unknown): string {
  return JSON.stringify(data, (_, v) => (typeof v === "bigint" ? v.toString() : v));
}

export function jsonOk(data: unknown, status = 200) {
  return new Response(serializeJson({ data }), {
    status,
    headers: { ...NO_STORE, "Content-Type": "application/json; charset=utf-8" },
  });
}

export async function hmsApi(
  req: Request,
  fn: (ctx: HmsCtx) => Promise<unknown>,
  opts: { mutate?: boolean; created?: boolean; bucket?: Bucket } = {},
) {
  if (opts.mutate) {
    const blocked = rejectCrossSite(req);
    if (blocked) return blocked;
  }
  const ctx = await getHmsCtx();
  if (!ctx) return Response.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  if (opts.mutate && ctx.readOnly) {
    return Response.json({ error: "This is a read-only session (Medoro support or the live demo): changes are turned off." }, { status: 403, headers: NO_STORE });
  }
  // Per-user throttle: a stolen or runaway session cannot scrape PHI at machine speed.
  const throttled = (await limited("hmsApi", userKey(ctx))) ?? (opts.bucket ? await limited(opts.bucket, userKey(ctx)) : null);
  if (throttled) return throttled;
  try {
    const data = await fn(ctx);
    return jsonOk(data, opts.created ? 201 : 200);
  } catch (e) {
    if (e instanceof HmsForbiddenError) {
      return Response.json({ error: e.message, code: e.code }, { status: 403, headers: NO_STORE });
    }
    if (e instanceof ZodError) {
      return Response.json({ error: e.issues[0]?.message ?? "Invalid input.", issues: e.issues }, { status: 400, headers: NO_STORE });
    }
    if (e instanceof UserError) {
      return Response.json({ error: e.message }, { status: 400, headers: NO_STORE });
    }
    if (e instanceof Error && "status" in e && typeof (e as { status?: unknown }).status === "number") {
      return Response.json({ error: e.message }, { status: (e as { status: number }).status, headers: NO_STORE });
    }
    log.error("HMS API error", { err: e });
    return Response.json({ error: "Internal server error." }, { status: 500, headers: NO_STORE });
  }
}
