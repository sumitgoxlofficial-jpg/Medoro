import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { rejectCrossSite } from "@/server/csrf";
import {
  GcCrossTenantError,
  GcForbiddenError,
  GcValidationError,
  readGcCookieSession,
  type GcSessionContext,
} from "@/domain/globalcare/tenant-guard";

export function jsonGc(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function withGcApi(
  req: Request,
  handler: (ctx: GcSessionContext | null) => Promise<Response>,
  opts: { mutate?: boolean; requireAuth?: boolean } = {},
): Promise<Response> {
  if (opts.mutate) {
    const blocked = rejectCrossSite(req);
    if (blocked) return blocked;
  }

  try {
    const ctx = await readGcCookieSession();
    if (opts.requireAuth && !ctx) {
      return jsonGc({ error: "Authentication required for this GlobalCare portal action" }, 401);
    }
    return await handler(ctx);
  } catch (err) {
    if (err instanceof GcCrossTenantError || err instanceof GcForbiddenError) {
      return jsonGc({ error: err.message }, 403);
    }
    if (err instanceof GcValidationError) {
      return jsonGc({ error: err.message }, 400);
    }
    if (err instanceof ZodError) {
      return jsonGc({ error: err.issues[0]?.message ?? "Invalid request payload" }, 400);
    }
    const msg = err instanceof Error ? err.message : "Unexpected GlobalCare server error";
    return jsonGc({ error: msg }, 500);
  }
}
