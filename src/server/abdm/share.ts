import { sessionToken } from "./session";
import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import QRCode from "qrcode";
import { gateway, sandbox, type Scope } from "./config";
import { settings, authenticate, readLimited } from "./link-token";
import { profile, planScan } from "./scan";
import { fingerprint } from "./vault";

const counter = z.string().regex(/^[\w.-]{1,64}$/);
const counterId = z.string().regex(/^[a-zA-Z0-9]{1,20}$/);
const fixture = profile.extend({ hip: counter, counter: counterId, patient: counter });
function fixtures() {
  return z.array(fixture).max(100).parse(JSON.parse(process.env.ABDM_SCAN_FIXTURES || "[]"));
}

// Called only from the authorized, server-rendered facility administration panel.
export async function counterBoard(scope: Scope) {
  const cfg = settings(true);
  const config = sandbox(scope);
  const selector = [scope.product,scope.tenantId,scope.facilityId].join(":");
  const hip = cfg?.hips[selector];
  if (!cfg || !config || !hip || process.env.ABDM_SCAN_EXPIRY_UNIT !== "minutes" ||
      Object.values(cfg.hips).filter(h => h === hip).length !== 1) return [];
  const configured = fixtures().filter(f => f.hip === hip && f.counter !== hip && f.counter !== scope.facilityId);
  const queues = configured.map(f => ({ counter: f.counter,
    key: fingerprint(config.key, "scan", selector, hip, f.counter, f.patient, f.number) }));
  const active = await db.abdmScan.findMany({ where: { tenantId: scope.tenantId, queueKey: { in: queues.map(q => q.key) },
    expiresAt: { gt: new Date() }, token: { not: null } },
    select: { queueKey: true, token: true, delivered: true }, orderBy: { token: "asc" } });
  return Promise.all([...new Set(queues.map(q => q.counter))].sort().map(async id => {
    const url = new URL("https://phrsbx.abdm.gov.in/share-profile");
    url.searchParams.set("hip-id", hip);
    url.searchParams.set("counter-id", id);
    const keys = new Set(queues.filter(q => q.counter === id).map(q => q.key));
    const tokens = new Map<number, boolean>();
    for (const r of active) if (r.token && keys.has(r.queueKey))
      tokens.set(r.token, r.delivered && tokens.get(r.token) !== false);
    return { id, url: url.href, qr: await QRCode.toDataURL(url.href, { width: 300, margin: 4 }),
      tokens: [...tokens].map(([number, delivered]) => ({ number, delivered })) };
  }));
}
const share = z.object({
  intent: z.literal("PROFILE_SHARE"),
  metaData: z.object({ hipId: counter, context: counterId }),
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
    if (context === hip || context === facilityId) return reply(403);
    const candidates = fixtures()
      .filter(f => f.hip === hip && f.counter === context).map(f => ({ ...f, ...site, verified: true }));
    const plan = planScan({ ...site, counter: context, incoming, candidates, entries: [] }, Date.now());
    if (plan.action !== "queue" || plan.updateAddress) return reply(403);
    const queueKey = fingerprint(config.key, "scan", matches[0], hip, context, plan.patient, incoming.number);
    const digest = fingerprint(config.key, queueKey, JSON.stringify(incoming));
    const row = await db.$transaction(async tx => {
      // Serialize reused IDs across counters before taking the queue lock.
      // The two-int advisory namespace is disjoint from single-key queue locks.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(383, hashtext(${requestId}))`;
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
    if (!row.delivered) defer(async () => { await deliver(row, config, context, incoming.address); });

    return reply(200);
  } catch (error) { return reply(error instanceof z.ZodError ? 400 : 503); }
}

async function deliver(row: { requestId: string; digest: string; outboundId: string; token: number | null; expiresAt: Date },
  config: { clientId: string; clientSecret: string }, context: string, address: string) {
  const { requestId, digest } = row;
  if (!row.token) return false;
  // Claim delivery across workers without holding locks during network calls.
  // The lease outlives both eight-second requests and recovers after a crash.
  const deliveryUntil = new Date(Date.now() + 30000);
  let claimed = false;
  let delivered = false;
  try {
    const resultClaim = await db.abdmScan.updateMany({ where: { requestId, digest, delivered: false,
      expiresAt: { gt: new Date() }, OR: [{ deliveryUntil: null }, { deliveryUntil: { lte: new Date() } }] },
      data: { deliveryUntil } });
    claimed = resultClaim.count === 1;
    if (!claimed) return false;
    const started = Date.now();
    const session = await post("gateway/v3/sessions", { clientId: config.clientId,
      clientSecret: config.clientSecret, grantType: "client_credentials" }, randomUUID());
    if (!session.ok) return false;
    const accessToken = sessionToken(await session.json(), started);
    const expiry = Math.ceil((row.expiresAt.getTime() - Date.now()) / 60000);
    if (expiry < 1) return false;
    const result = await post("patient-share/v3/on-share", {
      acknowledgement: { status: "SUCCESS", abhaAddress: address,
        profile: { context, tokenNumber: String(row.token), expiry } }, response: { requestId },
    }, row.outboundId, accessToken());
    delivered = result.status === 202;
  } catch { /* Retry with the original outbound ID on replay. */ }
  finally {
    if (claimed) await db.abdmScan.updateMany({ where: { requestId, digest, deliveryUntil },
      data: { delivered, deliveryUntil: null } }).catch(() => undefined);
  }
  return delivered;
}

// Reconstruct only the original synthetic reply. Never accept a patient or a token from the caller.
export async function retryScan(scope: Scope) {
  const cfg = settings(true);
  const config = sandbox(scope);
  const selector = [scope.product, scope.tenantId, scope.facilityId].join(":");
  const hip = cfg?.hips[selector];
  if (!cfg || !config || !hip || process.env.ABDM_SCAN_EXPIRY_UNIT !== "minutes" ||
      Object.values(cfg.hips).filter(h => h === hip).length !== 1) return "unconfigured";
  const queues = fixtures().filter(f => f.hip === hip && f.counter !== hip && f.counter !== scope.facilityId)
    .map(f => ({ f, key: fingerprint(config.key, "scan", selector, hip, f.counter, f.patient, f.number) }));
  const now = new Date();
  const row = await db.abdmScan.findFirst({ where: { tenantId: scope.tenantId, delivered: false, token: { not: null },
    queueKey: { in: queues.map(q => q.key) }, expiresAt: { gt: now },
    OR: [{ deliveryUntil: null }, { deliveryUntil: { lte: now } }] }, orderBy: { id: "asc" } });
  if (!row) return "idle";
  const matches = queues.filter(q => q.key === row.queueKey);
  if (matches.length !== 1) return "mismatch";
  const { f } = matches[0];
  if (fingerprint(config.key, row.queueKey, JSON.stringify(profile.parse(f))) !== row.digest) return "mismatch";
  return await deliver(row, config, f.counter, f.address) ? "delivered" : "failed";
}
