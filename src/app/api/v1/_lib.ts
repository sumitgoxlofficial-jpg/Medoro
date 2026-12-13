import "server-only";
import { ZodError } from "zod";
import { hmsApi, jsonOk } from "@/app/api/hms/v1/_lib";
import { getHmsCtx } from "@/domain/hms/next-context";
import { HmsForbiddenError } from "@/domain/hms/permissions";
import { connectionForApiKey } from "@/domain/pharmaflow/intake";
import { UserError } from "@/server/action";
import { clientIp as trustedClientIp } from "@/server/auth";
import { rejectCrossSite } from "@/server/csrf";
import { subscribe, type Change } from "@/server/live";
import { log } from "@/server/log";
import { enforce, RateLimitError, type Bucket } from "@/server/ratelimit";

export { hmsApi as pfApi, jsonOk, getHmsCtx };

const NO_STORE = { "Cache-Control": "no-store" } as const;

export const clientIp = (req: Request) => trustedClientIp(req.headers) ?? "unknown";

export function errorResponse(e: unknown, fallback = "Request failed.") {
  if (e instanceof RateLimitError) return Response.json({ error: e.message }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(e.retryAfterSec) } });
  if (e instanceof ZodError) return Response.json({ error: e.issues[0]?.message ?? "Invalid input.", issues: e.issues }, { status: 400, headers: NO_STORE });
  if (e instanceof HmsForbiddenError) return Response.json({ error: e.message, code: e.code }, { status: 403, headers: NO_STORE });
  if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400, headers: NO_STORE });
  if (e instanceof Error && "status" in e && typeof (e as { status?: unknown }).status === "number") return Response.json({ error: e.message }, { status: (e as { status: number }).status, headers: NO_STORE });
  log.error("PharmaFlow API error", { err: e });
  return Response.json({ error: fallback }, { status: 500, headers: NO_STORE });
}

export async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (text.length > 2_000_000) throw new UserError("Request body too large.");
  if (!text.trim()) return null;
  try { return JSON.parse(text); } catch { throw new UserError("Body must be JSON."); }
}

/** Public endpoint (patient tracking / booking): rate limited per client, CSRF-checked on writes, no session. */
export async function publicApi(req: Request, bucket: Bucket, fn: () => Promise<unknown>, opts: { mutate?: boolean; status?: number } = {}) {
  if (opts.mutate) { const blocked = rejectCrossSite(req); if (blocked) return blocked; }
  try {
    await enforce(bucket, clientIp(req));
    return jsonOk(await fn(), opts.status ?? 200);
  } catch (e) { return errorResponse(e); }
}

/** HMIS connector endpoint: authenticated with the connector's API key (x-api-key or Bearer pfk_…). */
export async function connectorApi(req: Request, fn: (connection: NonNullable<Awaited<ReturnType<typeof connectionForApiKey>>>) => Promise<unknown>, status = 200) {
  try {
    await enforce("pfSync", clientIp(req));
    const auth = req.headers.get("authorization");
    const key = req.headers.get("x-api-key") ?? (auth?.startsWith("Bearer ") ? auth.slice(7).trim() : null);
    const connection = await connectionForApiKey(key);
    if (!connection) return Response.json({ error: "Invalid or paused connector API key." }, { status: 401, headers: NO_STORE });
    return jsonOk(await fn(connection), status);
  } catch (e) { return errorResponse(e); }
}

/**
 * Server-sent events scoped to one tenant and a table filter, for screens without a staff session (patient tracking,
 * TV display). Only "something changed" is sent, never data: the client re-fetches its own authorised endpoint.
 */
export function sseResponse(req: Request, tenantId: string, tables: Set<string>, keepAlive = 25_000) {
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (s: string) => { try { controller.enqueue(enc.encode(s)); } catch { cleanup(); } };
      let unsub: () => void = () => {};
      try {
        unsub = await subscribe(tenantId, (c: Change) => { if (tables.has(c.t)) send(`event: change\ndata: ${JSON.stringify({ t: c.t, at: Date.now() })}\n\n`); });
      } catch { send("retry: 60000\nevent: down\ndata: {}\n\n"); controller.close(); return; }
      send("retry: 3000\nevent: ready\ndata: {}\n\n");
      const ping = setInterval(() => send(": ping\n\n"), keepAlive);
      cleanup = () => { clearInterval(ping); unsub(); try { controller.close(); } catch { /* closed */ } };
      req.signal.addEventListener("abort", () => cleanup());
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
}
