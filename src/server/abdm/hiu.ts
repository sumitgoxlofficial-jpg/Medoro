import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { sandbox, type Scope } from "./config";
import { careEnabled } from "./care";
import { consentRequestDraft } from "./exchange";
import { authenticate, callbackHip, gatewayPost, gatewaySession, readLimited, settings } from "./link-token";
import { fingerprint, open, seal } from "./vault";

const id = z.string().regex(/^[\w.-]{1,128}$/);
const fixture = z.strictObject({
  product: z.enum(["pharmacy","hospital"]), tenantId: id, facilityId: id, actorId: id, subjectId: id,
  hip: id, hiu: id, purposeUri: z.url({ protocol: /^https$/ }),
  requester: z.strictObject({ name: z.string().trim().min(1),
    identifier: z.strictObject({ type: id, value: id, system: z.url({ protocol: /^https$/ }) }) }),
});
const ttl = 300000;
const terminal = ["REVOKED","DENIED","EXPIRED"];
export const clearHiu = { hiuRequest: null, hiuLookup: null, hiuReceipt: null, hiuSecret: null,
  hiuStatus: null, hiuUntil: null, hiuErase: null };

function configured() {
  try {
    const f = fixture.parse(JSON.parse(process.env.ABDM_HIU_FIXTURE || "null"));
    const scope = { product: f.product, tenantId: f.tenantId, facilityId: f.facilityId };
    const config = sandbox(scope);
    if (!config || !careEnabled(scope, f.subjectId) || callbackHip(scope) !== f.hip) return null;
    const subject = f.product === "hospital" ? { patientId: f.subjectId } : { customerId: f.subjectId };
    const where = { ...scope, ...subject, status: "linked", careStatus: "linked" };
    const tag = fingerprint(config.key, "hiu", JSON.stringify(f));
    return { f, scope, where, config, tag };
  } catch { return null; }
}

export function canRequestHiu(scope: Scope, subject: string, actor: string) {
  const f = configured()?.f;
  return !!f && f.actorId === actor && f.subjectId === subject && f.product === scope.product &&
    f.tenantId === scope.tenantId && f.facilityId === scope.facilityId;
}

// A single isolated test participant. No browser-supplied provider, requester, dates or references.
export async function requestHiu(scope: Scope, subject: string, actor: string, session: string,
  binding: string, kind: "init" | "status") {
  const cfg = configured();
  if (!cfg || !canRequestHiu(scope, subject, actor)) throw Error("Disabled");
  const { f, config, where, tag } = cfg;
  const { key } = config;
  const target = { ...where, id: session, binding };
  const row = await db.abdmSession.findFirstOrThrow({ where: target });
  const prefix = [f.product, f.tenantId, f.facilityId, subject];
  if (!row.sealed || !row.careRequest) throw Error("Missing link");
  const saved = z.object({ address: z.string(), number: z.string().regex(/^\d{14}$/) })
    .parse(JSON.parse(open(key, JSON.stringify([...prefix, session]), row.sealed)));
  const pending = fingerprint(key, "care", row.careRequest, f.hip, saved.address);
  if (row.careReceipt !== fingerprint(key, pending, "linked", "")) throw Error("Wrong provider");
  const ref = (name: string) => fingerprint(key, name, f.hip, ...prefix, saved.number).slice(0,32);
  const now = Date.now();
  const erase = new Date(now + 86400000);
  let body: object;
  if (kind === "init") {
    if (row.hiuStatus && row.hiuStatus !== "FAILED") throw Error("Already requested");
    body = consentRequestDraft({ ...scope, patientId: subject, hip: f.hip, hiu: f.hiu, address: saved.address,
      purposeUri: f.purposeUri, requester: f.requester, patientReference: ref("test-patient"),
      contexts: [ref("test-rx")], from: new Date(now - 86400000).toISOString(),
      to: new Date(now).toISOString(), eraseAt: erase.toISOString() }, now).body;
  } else {
    if (!row.hiuSecret || row.hiuStatus !== "REQUESTED" || !row.hiuErase || row.hiuErase.getTime() <= now ||
        (row.hiuUntil && row.hiuUntil.getTime() > now)) throw Error("Unavailable");
    body = { consentRequestId: open(key, tag + session, row.hiuSecret) };
  }
  const token = await gatewaySession(config);
  const request = randomUUID();
  const updated = await db.abdmSession.updateMany({ where: { ...target, careReceipt: row.careReceipt,
    hiuRequest: row.hiuRequest, hiuStatus: row.hiuStatus, hiuReceipt: row.hiuReceipt },
    data: { hiuRequest: request, hiuReceipt: fingerprint(key, tag, request, kind),
      hiuUntil: new Date(Date.now() + ttl), ...(kind === "init" ? { hiuStatus: "PENDING", hiuErase: erase } : {}) } });
  if (!updated.count) throw Error("State changed");
  const res = await gatewayPost("consent/v3/request/" + kind, body,
    { Authorization: "Bearer " + token, "X-HIU-ID": f.hiu }, request);
  if (res.status !== 202) throw Error("Unconfirmed");
  return { hiuPending: true };
}

const response = z.object({ response: z.object({ requestId: z.uuid() }),
  consentRequest: z.object({ id: z.uuid(), status: z.enum(["REQUESTED","DENIED","REVOKED","EXPIRED"]).optional() }).nullish(),
  error: z.object({ code: z.string().min(1) }).nullish() });
const notification = z.object({ notification: z.object({ consentRequestId: z.uuid(),
  status: z.enum(["GRANTED","DENIED","REVOKED","EXPIRED"]),
  consentArtefacts: z.array(z.object({ id: z.uuid() })).max(20).nullish() }) });

export async function receiveHiu(req: Request, kind: "init" | "status" | "notify") {
  const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const cfg = configured();
    const auth = settings();
    if (!cfg || !auth) return reply(503);
    const { f, config, where, tag } = cfg;
    const { key } = config;
    const h = req.headers;
    if (!authenticate(h.get("authorization") ?? "", auth)) return reply(401);
    const request = z.uuid().parse(h.get("request-id"));
    const time = z.iso.datetime({ offset: true }).parse(h.get("timestamp"));
    if (h.get("x-hiu-id") !== f.hiu || Math.abs(Date.now() - Date.parse(time)) > ttl ||
        h.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(400);
    const data = await readLimited(req).catch(() => null);
    const active = { ...where, hiuErase: { gt: new Date() } };
    const lookup = (value: string) => fingerprint(key, tag, "request", value);
    if (kind === "notify") {
      const { notification: n } = notification.parse(data);
      const ids = n.consentArtefacts ?? [];
      const match = { ...active, hiuLookup: lookup(n.consentRequestId) };
      // A receipt is not authority to view data. Bind its encrypted IDs to the exact
      // facility, subject, session and consent request, separately from polling secrets.
      if (n.status === "GRANTED") {
        const refs = ids.map(a => a.id.toLowerCase()).sort();
        if (!refs.length || new Set(refs).size !== refs.length) return reply(400);
        const row = await db.abdmSession.findFirst({ where: match, select: { id: true } });
        if (!row) return reply(400);
        const aad = fingerprint(key, "hiu-grant-v1", tag, row.id, match.hiuLookup);
        const payload = JSON.stringify(refs);
        const claimed = await db.abdmSession.updateMany({
          where: { ...match, id: row.id, hiuStatus: "REQUESTED" },
          data: { hiuStatus: "GRANTED", hiuSecret: seal(key, aad, payload), hiuUntil: null },
        });
        if (!claimed.count) {
          // Concurrent delivery or retry after a lost acknowledgement. Never replace
          // a previous set of artefacts or reinstate withdrawn consent.
          const prior = await db.abdmSession.findFirst({
            where: { ...match, id: row.id, hiuStatus: "GRANTED" }, select: { hiuSecret: true },
          });
          if (!prior?.hiuSecret || open(key, aad, prior.hiuSecret) !== payload) return reply(400);
        }
      } else {
        const changed = await db.abdmSession.updateMany({ where: { ...match,
          hiuStatus: { in: ["REQUESTED","GRANTED",n.status] } },
          data: { hiuStatus: n.status, hiuSecret: null, hiuUntil: null } });
        if (!changed.count) return reply(400);
      }
      const access = await gatewaySession(config);
      const ack = await gatewayPost("consent/v3/request/hiu/on-notify", {
        acknowledgement: ids.map(a => ({ status: "OK", consentId: a.id })), response: { requestId: request },
      }, { Authorization: "Bearer " + access, "X-HIU-ID": f.hiu }, randomUUID());
      return reply(ack.status === 202 ? 200 : 503);
    }
    const { response: r, consentRequest: c, error } = response.parse(data);
    if (!error && (!c || (kind === "status" ? !c.status : !!c.status))) return reply(400);
    const match = { ...active, hiuRequest: r.requestId };
    const row = await db.abdmSession.findFirst({ where: match });
    if (!row || (kind === "status" && c && row.hiuLookup !== lookup(c.id))) return reply(400);
    const pending = fingerprint(key, tag, r.requestId, kind);
    const receipt = fingerprint(key, pending, c?.id ?? "", c?.status ?? "", error?.code ?? "");
    if (row.hiuReceipt === receipt) return reply(200);
    const state = error ? (kind === "init" ? "FAILED" : "REQUESTED") : c?.status ?? "REQUESTED";
    const updated = await db.abdmSession.updateMany({ where: { ...match, hiuReceipt: pending,
      hiuStatus: kind === "init" ? "PENDING" : "REQUESTED", hiuUntil: { gt: new Date() } },
      data: { hiuReceipt: receipt, hiuStatus: state, hiuUntil: null,
        ...(kind === "init" && c && !error ? { hiuSecret: seal(key, tag + row.id, c.id), hiuLookup: lookup(c.id) } : {}),
        ...(terminal.includes(state) ? { hiuSecret: null } : {}) } });
    return reply(updated.count || await db.abdmSession.count({ where: { ...match, hiuReceipt: receipt } }) ? 200 : 400);
  } catch (e) { return reply(e instanceof z.ZodError ? 400 : 503); }
}
