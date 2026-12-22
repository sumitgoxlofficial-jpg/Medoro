import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { sandbox, type Scope } from "./config";
import { authenticate, callbackHip, gatewayPost, gatewaySession, readLimited, settings } from "./link-token";
import { fingerprint, open } from "./vault";

const ttl = 300000;
const address = z.string().toLowerCase().regex(/^[a-z0-9._-]{1,64}@sbx$/);
const result = z.object({
  abhaAddress: address, response: z.object({ requestId: z.uuid() }),
  status: z.enum(["Successfully Linked care context", "Failed to link care context"]),
  error: z.object({ code: z.string().min(1), message: z.string() }).nullish(),
}).refine(v => (v.status === "Failed to link care context") === !!v.error);

export function careEnabled(scope: Scope, id: string) {
  return process.env.ABDM_CARE_FIXTURES?.split(",").map(v => v.trim())
    .includes([scope.product, scope.tenantId, scope.facilityId, id].join(":")) === true;
}

// One synthetic prescription reference per fixture. No clinical payload or caller-supplied references.
export async function requestCare(scope: Scope, id: string, sessionId: string, binding: string) {
  const config = sandbox(scope);
  const hip = callbackHip(scope);
  if (!config || !hip || !careEnabled(scope, id)) throw Error("Disabled");
  const where = { ...scope, id: sessionId, binding, status: "linked", linkResult: "ready",
    ...(scope.product === "hospital" ? { patientId: id } : { customerId: id }) };
  const row = await db.abdmSession.findFirstOrThrow({ where });
  if (!row.linkSecret || !row.linkRequest || !row.sealed || !row.linkExpires || row.linkExpires <= new Date())
    throw Error("Verify again");
  const prefix = [scope.product, scope.tenantId, scope.facilityId, id];
  const aad = JSON.stringify([...prefix, sessionId]);
  const key = config.key;
  const saved = z.object({ number: z.string().regex(/^\d{14}$/), address })
    .parse(JSON.parse(open(key, aad, row.sealed)));
  const token = open(key, aad + ":" + row.linkRequest, row.linkSecret);
  if (row.linkReceipt !== fingerprint(key, "callback", row.linkRequest, saved.address, hip, "ok", token))
    throw Error("Facility changed");
  const access = await gatewaySession(config);
  const requestId = randomUUID();
  const now = new Date();
  const claim = await db.abdmSession.updateMany({ where: { ...where, linkRequest: row.linkRequest,
    linkExpires: { gt: now }, OR: [{ careStatus: null }, { careStatus: "failed" },
      { careStatus: { in: ["pending","wallet"] }, careUntil: { lte: now } }] },
    data: { careRequest: requestId, careReceipt: fingerprint(key, "care", requestId, hip, saved.address),
      careStatus: "pending", careUntil: new Date(now.getTime() + ttl) } });
  if (!claim.count) throw Error("Already requested");
  const ref = (kind: string) => fingerprint(key, kind, hip, ...prefix, saved.number).slice(0, 32);
  const response = await gatewayPost("hip/v3/link/carecontext", {
    abhaNumber: Number(saved.number), abhaAddress: saved.address,
    patient: [{ referenceNumber: ref("test-patient"), display: "Synthetic patient",
      careContexts: [{ referenceNumber: ref("test-rx"), display: "Synthetic prescription" }],
      hiType: "Prescription", count: 1 }],
  }, { Authorization: "Bearer " + access(), "X-HIP-ID": hip, "X-LINK-TOKEN": token }, requestId);
  if (response.status !== 202) throw Error("Unconfirmed");
  return { careStatus: "pending", linked: true, linkStatus: "ready" };
}

export async function receiveCare(req: Request) {
  const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const cfg = settings();
    if (!cfg || !process.env.ABDM_CARE_FIXTURES) return reply(503);
    const h = req.headers;
    if (!authenticate(h.get("authorization") ?? "", cfg)) return reply(401);
    const timestamp = z.iso.datetime({ offset: true }).safeParse(h.get("timestamp"));
    if (!timestamp.success || Math.abs(Date.now() - Date.parse(timestamp.data)) > ttl ||
        !z.uuid().safeParse(h.get("request-id")).success ||
        h.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(400);
    const parsed = result.safeParse(await readLimited(req).catch(() => null));
    if (!parsed.success) return reply(400);
    const { response, abhaAddress, error } = parsed.data;
    const where = { careRequest: response.requestId, status: "linked", careUntil: { gt: new Date() } };
    const row = await db.abdmSession.findFirst({ where });
    if (!row || (row.product !== "hospital" && row.product !== "pharmacy")) return reply(400);
    const scope: Scope = { product: row.product, tenantId: row.tenantId, facilityId: row.facilityId };
    const config = sandbox(scope);
    const hip = callbackHip(scope);
    const id = row.patientId ?? row.customerId;
    if (!config || !id || !careEnabled(scope, id) || !hip || hip !== h.get("x-hip-id")) return reply(400);
    const pending = fingerprint(config.key, "care", response.requestId, hip, abhaAddress);
    const careReceipt = fingerprint(config.key, pending, error ? "failed" : "linked", error?.code ?? "");
    const updated = await db.abdmSession.updateMany({ where: { ...where, ...scope, id: row.id,
      careStatus: "pending", careReceipt: pending }, data: { careStatus: error ? "failed" : "linked", careReceipt } });
    if (updated.count) return reply(200);
    return reply(await db.abdmSession.count({ where: { ...where, ...scope, id: row.id, careReceipt } }) ? 200 : 400);
  } catch { return reply(503); }
}
