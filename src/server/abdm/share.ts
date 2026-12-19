import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { gateway, sandbox } from "./config";
import { settings, authenticate, readLimited } from "./link-token";
import { profile, planScan } from "./scan";
import { fingerprint } from "./vault";

const counter = z.string().regex(/^[\w.-]{1,64}$/);
const fixture = profile.extend({ hip: counter, counter, patient: counter });
const share = z.object({
  intent: z.literal("PROFILE_SHARE"),
  metaData: z.object({ hipId: counter, context: counter }),
  profile: z.object({ patient: z.object({
    name: z.string(), gender: z.string(), abhaNumber: z.string(),
    abhaAddress: z.string(), phoneNumber: z.string(),
  }) }),
});
const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

async function post(path: string, body: object, id: string, token?: string) {
  return fetch(gateway + "/api/hiecm/" + path, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { "Content-Type": "application/json", "X-CM-ID": "sbx", "REQUEST-ID": id,
      TIMESTAMP: new Date().toISOString(), ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: JSON.stringify(body),
  });
}

// Only pre-registered synthetic fixtures. Never create a clinical patient from a scan.
export async function receiveScan(req: Request, defer: (fn: () => Promise<void>) => void) {
  try {
    const cfg = settings(true);
    if (!cfg || process.env.ABDM_SCAN_EXPIRY_UNIT !== "minutes") return reply(503);
    const h = req.headers;
    if (!authenticate(h.get("authorization") ?? "", cfg)) return reply(401);
    const requestId = z.uuid().parse(h.get("request-id")).toLowerCase();
    const time = z.iso.datetime({ offset: true }).parse(h.get("timestamp"));
    if (Math.abs(Date.now() - Date.parse(time)) > 300000 ||
        h.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(400);
    const hip = h.get("x-hip-id");
    const matches = Object.keys(cfg.hips).filter(k => cfg.hips[k] === hip);
    if (matches.length !== 1) return reply(403);
    const [product, tenantId, facilityId] = z.tuple([z.enum(["hospital","pharmacy"]), counter, counter])
      .parse(matches[0].split(":"));
    const config = sandbox({ product, tenantId, facilityId });
    if (!config) return reply(403);
    const { metaData, profile: { patient: p } } = share.parse(await readLimited(req).catch(() => null));
    if (metaData.hipId !== hip) return reply(403);
    const incoming = profile.parse({ name: p.name, gender: p.gender, mobile: p.phoneNumber,
      number: p.abhaNumber, address: p.abhaAddress });
    const site = { tenant: tenantId, facility: facilityId };
    const context = metaData.context;
    const candidates = z.array(fixture).max(100).parse(JSON.parse(process.env.ABDM_SCAN_FIXTURES || "[]"))
      .filter(f => f.hip === hip && f.counter === context).map(f => ({ ...f, ...site, verified: true }));
    const plan = planScan({ ...site, counter: context, incoming, candidates, entries: [] }, Date.now());
    if (plan.action !== "queue" || plan.updateAddress) return reply(403);
    const queueKey = fingerprint(config.key, "scan", matches[0], hip, context, plan.patient, incoming.number);
    const digest = fingerprint(config.key, queueKey, JSON.stringify(incoming));
    const row = await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${queueKey}))`;
      const old = await tx.abdmScan.findUnique({ where: { requestId } });
      if (old) return old.digest === digest && old.expiresAt.getTime() > Date.now() ? old : null;
      const now = Date.now();
      const active = await tx.abdmScan.findFirst({ where: { tenantId, queueKey,
        expiresAt: { gt: new Date(now) } } });
      const created = await tx.abdmScan.create({ data: { tenantId, requestId, queueKey, digest,
        expiresAt: active?.expiresAt ?? new Date(now + 3600000) } });
      return tx.abdmScan.update({ where: { id: created.id }, data: { token: active?.token ?? created.id } });
    });
    if (!row) return reply(409);
    if (!row.delivered) defer(async () => {
      // Keep the same outbound request ID on retry. Never log the profile or session.
      try {
        const session = await post("gateway/v3/sessions", { clientId: config.clientId,
          clientSecret: config.clientSecret, grantType: "client_credentials" }, randomUUID());
        if (!session.ok) return;
        const { accessToken } = z.object({ accessToken: z.string().min(1) }).parse(await session.json());
        const expiry = Math.ceil((row.expiresAt.getTime() - Date.now()) / 60000);
        if (expiry < 1) return;
        const result = await post("patient-share/v3/on-share", {
          acknowledgement: { status: "SUCCESS", abhaAddress: incoming.address,
            profile: { context, tokenNumber: String(row.token), expiry } }, response: { requestId },
        }, row.outboundId, accessToken);
        if (result.status === 202) await db.abdmScan.updateMany({ where: { requestId, digest }, data: { delivered: true } });
      } catch { /* Remain undelivered until replay. */ }
    });
    return reply(200);
  } catch (error) { return reply(error instanceof z.ZodError ? 400 : 503); }
}
