import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { sandbox, type Scope } from "./config";
import { careEnabled } from "./care";
import { authenticate, callbackHip, gatewayPost, gatewaySession, readLimited, settings } from "./link-token";
import { fingerprint, open } from "./vault";

const ttl = 300000;
const result = z.object({
  response: z.object({ requestId: z.uuid() }),
  acknowledgement: z.object({ status: z.enum(["SUCCESS", "ERRORED"]) }),
  error: z.object({ code: z.string().min(1), message: z.string() }).nullish(),
}).refine(v => (v.acknowledgement.status === "ERRORED") === !!v.error);
export const resetContext = { contextRequest: null, contextReceipt: null, contextStatus: null, contextUntil: null };

export function updateEnabled(scope: Scope, subject: string) {
  return process.env.ABDM_CONTEXT_UPDATE_ENABLED === "true" && careEnabled(scope, subject);
}

// One simulated change per confirmed test prescription. No browser-supplied references or URLs.
export async function notifyContext(scope: Scope, subject: string, session: string, binding: string) {
  const config = sandbox(scope);
  const hip = callbackHip(scope);
  if (!config || !hip || !updateEnabled(scope, subject)) throw Error("Disabled");
  const where = { ...scope, id: session, binding, status: "linked", careStatus: "linked",
    ...(scope.product === "hospital" ? { patientId: subject } : { customerId: subject }) };
  const row = await db.abdmSession.findFirstOrThrow({ where });
  if (!row.sealed || !row.careRequest || row.contextStatus === "confirmed" ||
      (row.contextStatus === "pending" && (!row.contextUntil || row.contextUntil > new Date()))) throw Error("Unavailable");
  const prefix = [scope.product, scope.tenantId, scope.facilityId, subject];
  const saved = z.object({ address: z.string().regex(/^[a-z0-9._-]{1,64}@sbx$/), number: z.string().regex(/^\d{14}$/) })
    .parse(JSON.parse(open(config.key, JSON.stringify([...prefix, session]), row.sealed)));
  const linked = fingerprint(config.key, "care", row.careRequest, hip, saved.address);
  if (row.careReceipt !== fingerprint(config.key, linked, "linked", "")) throw Error("Wrong provider");
  const ref = (name: string) => fingerprint(config.key, name, hip, ...prefix, saved.number).slice(0, 32);
  const token = await gatewaySession(config);
  const requestId = randomUUID();
  const now = new Date();
  const claim = await db.abdmSession.updateMany({ where: { ...where, careReceipt: row.careReceipt,
    contextRequest: row.contextRequest, contextStatus: row.contextStatus, contextReceipt: row.contextReceipt },
    data: { contextRequest: requestId, contextStatus: "pending", contextUntil: new Date(now.getTime() + ttl),
      contextReceipt: fingerprint(config.key, "context", requestId, hip, row.careReceipt) } });
  if (!claim.count) throw Error("State changed");
  const response = await gatewayPost("hip/v3/link/context/notify", { notification: {
    patient: { id: saved.address }, hip: { id: hip }, date: now.toISOString(), hiTypes: ["Prescription"],
    careContext: { patientReference: ref("test-patient"), careContextReference: ref("test-rx") },
  } }, { Authorization: "Bearer " + token(), "X-HIP-ID": hip }, requestId);
  if (response.status !== 202) throw Error("Unconfirmed");
  return { contextPending: true };
}

export async function receiveContextUpdate(req: Request) {
  const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const cfg = settings();
    if (!cfg || process.env.ABDM_CONTEXT_UPDATE_ENABLED !== "true") return reply(503);
    const h = req.headers;
    if (!authenticate(h.get("authorization") ?? "", cfg)) return reply(401);
    const time = z.iso.datetime({ offset: true }).parse(h.get("timestamp"));
    if (Math.abs(Date.now() - Date.parse(time)) > ttl || !z.uuid().safeParse(h.get("request-id")).success ||
        h.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(400);
    const raw = await readLimited(req).catch(() => null);
    const { response, error } = result.parse(raw);
    const where = { contextRequest: response.requestId, status: "linked", careStatus: "linked", contextUntil: { gt: new Date() } };
    const row = await db.abdmSession.findFirst({ where });
    if (!row?.careReceipt || (row.product !== "hospital" && row.product !== "pharmacy")) return reply(400);
    const scope: Scope = { tenantId: row.tenantId, facilityId: row.facilityId, product: row.product };
    const subject = row.product === "hospital" ? row.patientId : row.customerId;
    const config = sandbox(scope);
    const hip = callbackHip(scope);
    if (!subject || !updateEnabled(scope, subject) || !config || !hip || h.get("x-hip-id") !== hip) return reply(400);
    const pending = fingerprint(config.key, "context", response.requestId, hip, row.careReceipt);
    const receipt = fingerprint(config.key, pending, JSON.stringify(raw));
    const match = { ...where, ...scope, id: row.id, careReceipt: row.careReceipt };
    const changed = await db.abdmSession.updateMany({ where: { ...match, contextStatus: "pending", contextReceipt: pending },
      data: { contextReceipt: receipt, contextStatus: error ? "failed" : "confirmed" } });
    return reply(changed.count || await db.abdmSession.count({ where: { ...match, contextReceipt: receipt } }) ? 200 : 400);
  } catch (error) { return reply(error instanceof z.ZodError ? 400 : 503); }
}
