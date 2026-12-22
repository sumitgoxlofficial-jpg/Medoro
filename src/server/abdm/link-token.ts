import { sessionToken } from "./session";
import "server-only";
import { createPublicKey, randomUUID, verify } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { gateway, sandbox, type Scope } from "./config";
import { fingerprint, open, seal } from "./vault";

const windowMs = 5 * 60_000;
const address = z.string().toLowerCase().regex(/^[a-z0-9._-]{1,64}@sbx$/);
const claims = z.object({
  iss: z.string().min(1), sub: z.string().min(1), aud: z.union([z.string(), z.array(z.string())]),
  exp: z.number(), nbf: z.number().optional(), iat: z.number().optional(),
});

// Pin the gateway identity independently of the token and facility supplied by the caller.
export function settings(scan = false) {
  const e = process.env;
  if (e.ABDM_SANDBOX_SERVICE !== "true" || e.ABDM_ENVIRONMENT !== "sandbox" ||
      e.ABDM_ENABLED !== "true" || (scan ? e.ABDM_SCAN_ENABLED : e.ABDM_LINK_CALLBACK_ENABLED) !== "true" ||
      !e.ABDM_CALLBACK_ISSUER || !e.ABDM_CALLBACK_SUBJECT || !e.ABDM_CALLBACK_AUDIENCE ||
      !e.ABDM_CALLBACK_PUBLIC_KEY || !e.ABDM_HIP_MAP) return null;
  const key = createPublicKey(e.ABDM_CALLBACK_PUBLIC_KEY.replace(/\\n/g, "\n"));
  if (key.asymmetricKeyType !== "rsa" || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) return null;
  const hips = z.record(z.string(), z.string().trim().regex(/^[\w.-]{1,128}$/)).parse(JSON.parse(e.ABDM_HIP_MAP));
  return { key, hips, issuer: e.ABDM_CALLBACK_ISSUER, subject: e.ABDM_CALLBACK_SUBJECT, audience: e.ABDM_CALLBACK_AUDIENCE };
}

export function authenticate(auth: string, cfg: NonNullable<ReturnType<typeof settings>>) {
  const parts = /^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/i.exec(auth);
  if (!parts || auth.length > 8192) return false;
  try {
    const [, header, body, signature] = parts;
    if (!verify("RSA-SHA256", Buffer.from(header + "." + body), cfg.key, Buffer.from(signature, "base64url"))) return false;
    const meta = JSON.parse(Buffer.from(header, "base64url").toString());
    if (meta.alg !== "RS256" || meta.crit || meta.b64 !== undefined) return false;
    const c = claims.parse(JSON.parse(Buffer.from(body, "base64url").toString()));
    const now = Date.now() / 1000;
    return c.iss === cfg.issuer && c.sub === cfg.subject && [c.aud].flat().includes(cfg.audience)
      && c.exp > now && (c.nbf ?? 0) <= now && (c.iat ?? 0) <= now + 30;
  } catch { return false; }
}

function hipId(scope: Scope, hips: Record<string, string>) {
  return hips[[scope.product, scope.tenantId, scope.facilityId].join(":")];
}

export async function gatewayPost(path: string, body: object, headers: Record<string, string>, id: string) {
    return fetch(gateway + "/api/hiecm/" + path, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json", "X-CM-ID": "sbx", "REQUEST-ID": id,
        TIMESTAMP: new Date().toISOString(), ...headers }, body: JSON.stringify(body),
    });
  }

export async function gatewaySession(config: { clientId: string; clientSecret: string }) {
  const started = Date.now();
  const session = await gatewayPost("gateway/v3/sessions", { clientId: config.clientId,
    clientSecret: config.clientSecret, grantType: "client_credentials" }, {}, randomUUID());
  if (!session.ok) throw new Error("Session failed");
  const accessToken = sessionToken(await session.json(), started);
  return accessToken;
}

export async function generateLink(scope: Scope, sessionId: string, binding: string,
  person: { number: string; address: string; name: string; gender: string; yearOfBirth: number }) {
  const config = sandbox(scope);
  const cfg = settings();
  const hip = cfg && hipId(scope, cfg.hips);
  if (!config || !hip) throw new Error("Disabled");
  const data = { abhaAddress: address.parse(person.address), abhaNumber: Number(person.number),
    name: person.name, gender: person.gender, yearOfBirth: person.yearOfBirth };
  const requestId = randomUUID();
  const accessToken = await gatewaySession(config);
  const now = new Date();
  const claim = await db.abdmSession.updateMany({
    where: { ...scope, id: sessionId, binding, status: "linked",
      OR: [{ linkRequest: null }, { linkExpires: { lte: now } }, { linkResult: "failed" }] },
    data: { linkRequest: requestId, linkExpires: new Date(now.getTime() + windowMs),
      linkResult: "pending", linkSecret: null, linkReceipt: fingerprint(config.key, "hip", requestId, hip) },
  });
  if (!claim.count) throw new Error("Already requested");
  const result = await gatewayPost("v3/token/generate-token", data,
    { Authorization: "Bearer " + accessToken(), "X-HIP-ID": hip }, requestId);
  if (result.status !== 202) throw new Error("Request not accepted");
  return { requested: true };
}

const payload = z.object({
  response: z.object({ requestId: z.uuid() }), abhaAddress: address,
  linkToken: z.string().trim().min(1).max(16384).nullish(),
  error: z.object({ code: z.string().min(1), message: z.string() }).nullish(),
}).refine(v => !!v.linkToken !== !!v.error);

export async function readLimited(req: Request | Response) {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.byteLength) > 32768) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

export async function receiveLink(req: Request) {
  const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const cfg = settings();
    if (!cfg) return reply(503);
    const h = req.headers;
    if (!authenticate(h.get("authorization") ?? "", cfg)) return reply(401);
    const timestamp = z.iso.datetime({ offset: true }).safeParse(h.get("timestamp"));
    if (!timestamp.success || Math.abs(Date.parse(timestamp.data) - Date.now()) > windowMs ||
        !z.uuid().safeParse(h.get("request-id")).success || !h.get("x-hip-id") ||
        h.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(400);
    const parsed = payload.safeParse(await readLimited(req).catch(() => null));
    if (!parsed.success) return reply(400);
    const { response, abhaAddress, linkToken, error } = parsed.data;
    const where = { linkRequest: response.requestId, status: "linked", linkExpires: { gt: new Date() } };
    const row = await db.abdmSession.findFirst({ where });
    if (!row || !row.sealed || (row.product !== "hospital" && row.product !== "pharmacy")) return reply(400);
    const scope = { product: row.product, tenantId: row.tenantId, facilityId: row.facilityId } as const;
    const config = sandbox(scope);
    if (!config || h.get("x-hip-id") !== hipId(scope, cfg.hips)) return reply(400);
    const pending = fingerprint(config.key, "hip", response.requestId, h.get("x-hip-id")!);
    const context = JSON.stringify([row.product, row.tenantId, row.facilityId, row.patientId ?? row.customerId, row.id]);
    const saved = JSON.parse(open(config.key, context, row.sealed));
    if (saved.address !== abhaAddress) return reply(400);
    const linkReceipt = fingerprint(config.key, "callback", response.requestId, abhaAddress, h.get("x-hip-id")!,
      linkToken ? "ok" : "error", linkToken ?? error!.code);
    const expires = new Date();
    expires.setUTCMonth(expires.getUTCMonth() + 6);
    const updated = await db.abdmSession.updateMany({ where: { ...where, id: row.id, linkResult: "pending", linkReceipt: pending },
      data: { linkReceipt, linkResult: linkToken ? "ready" : "failed",
        linkSecret: linkToken ? seal(config.key, context + ":" + response.requestId, linkToken) : null,
        ...(linkToken ? { linkExpires: expires } : {}) } });
    if (updated.count) return reply(200);
    const duplicate = await db.abdmSession.count({ where: { ...where, id: row.id, linkReceipt } });
    return reply(duplicate ? 200 : 400);
  } catch { return reply(503); }
}

// An activation may only target a facility whose receiver is configured.
// A read-only registry lookup needs no callback signing material.
export function mappedHip(scope: Scope) {
  const hips = z.record(z.string(), z.string().trim().regex(/^[\w.-]{1,128}$/))
    .parse(JSON.parse(process.env.ABDM_HIP_MAP || "{}"));
  const selected = hipId(scope, hips);
  return selected && Object.values(hips).filter(id => id === selected).length === 1 ? selected : null;
}

export function callbackHip(scope: Scope) {
  const cfg = settings();
  return cfg && hipId(scope, cfg.hips);
}
