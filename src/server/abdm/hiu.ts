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
  hip: id, hiu: id, consentManagerId: id.optional(), purposeUri: z.url({ protocol: /^https$/ }),
  requester: z.strictObject({ name: z.string().trim().min(1),
    identifier: z.strictObject({ type: id, value: id, system: z.url({ protocol: /^https$/ }) }) }),
});
const ttl = 300000;
const terminal = ["REVOKED","DENIED","EXPIRED"];
export const clearFetch = { fetchIndex: 0, fetchRequest: null, fetchReceipt: null, fetchStatus: null, fetchUntil: null };
export const clearHiu = { ...clearFetch, hiuRequest: null, hiuLookup: null, hiuReceipt: null, hiuSecret: null,
  hiuStatus: null, hiuUntil: null, hiuErase: null, hiuRequestedErase: null };

export function pairedFixture() {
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
  const f = pairedFixture()?.f;
  return !!f && f.actorId === actor && f.subjectId === subject && f.product === scope.product &&
    f.tenantId === scope.tenantId && f.facilityId === scope.facilityId;
}

// A single isolated test participant. No browser-supplied provider, requester, dates or references.
export async function requestHiu(scope: Scope, subject: string, actor: string, session: string,
  binding: string, kind: "init" | "status" | "fetch") {
  const cfg = pairedFixture();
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
  if (kind === "fetch") {
    if (row.hiuStatus !== "GRANTED" || !row.hiuSecret || !row.hiuLookup || !row.hiuErase ||
        row.hiuErase.getTime() <= now || (row.fetchUntil && row.fetchUntil.getTime() > now))
      throw Error("Unavailable");
    const aad = fingerprint(key, "hiu-grant-v1", tag, row.id, row.hiuLookup);
    const refs = z.array(z.uuid()).min(1).max(20).parse(JSON.parse(open(key, aad, row.hiuSecret)));
    const consentId = refs[row.fetchIndex];
    if (!consentId) throw Error("No more references");
    const access = await gatewaySession(config);
    const request = randomUUID();
    const claimed = await db.abdmSession.updateMany({ where: { ...target, hiuStatus: "GRANTED",
      hiuSecret: row.hiuSecret, hiuErase: { gt: new Date() }, careReceipt: row.careReceipt,
      fetchRequest: row.fetchRequest, fetchIndex: row.fetchIndex, fetchReceipt: row.fetchReceipt },
      data: { fetchRequest: request, fetchStatus: "pending", fetchUntil: new Date(Date.now() + ttl),
        fetchReceipt: fingerprint(key, tag, request, consentId) } });
    if (!claimed.count) throw Error("State changed");
    const result = await gatewayPost("consent/v3/fetch", { consentId },
      { Authorization: "Bearer " + access(), "X-HIU-ID": f.hiu }, request);
    if (result.status !== 202) throw Error("Unconfirmed");
    return { fetchPending: true };
  }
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
      hiuUntil: new Date(Date.now() + ttl), ...(kind === "init" ? { hiuStatus: "PENDING", hiuErase: erase, hiuRequestedErase: erase } : {}) } });
  if (!updated.count) throw Error("State changed");
  const res = await gatewayPost("consent/v3/request/" + kind, body,
    { Authorization: "Bearer " + token(), "X-HIU-ID": f.hiu }, request);
  if (res.status !== 202) throw Error("Unconfirmed");
  return { hiuPending: true };
}

const instant = z.iso.datetime({ offset: true });
const once = z.object({ unit: z.literal("HOUR"), value: z.literal(1), repeats: z.literal(0) });
const fetched = z.object({
  response: z.object({ requestId: z.uuid() }),
  error: z.object({ code: z.string().min(1) }).nullish(),
  consent: z.object({
    status: z.enum(["GRANTED","DENIED","EXPIRED","REVOKED"]),
    signature: z.base64().min(1),
    consentDetail: z.object({
      consentId: z.uuid(), schemaVersion: z.literal("v3"), patient: z.object({ id: z.string().min(1) }),
      hip: z.object({ id }), hiu: z.object({ id }), consentManager: z.object({ id }),
      purpose: z.object({ code: z.literal("CAREMGT"), refUri: z.string() }),
      requester: fixture.shape.requester, hiTypes: z.tuple([z.literal("Prescription")]),
      careContexts: z.tuple([z.object({ patientReference: id, careContextReference: id })]),
      permission: z.object({ accessMode: z.literal("VIEW"), dateRange: z.object({ from: instant, to: instant }),
        dataEraseAt: instant.optional(), frequency: once.optional() }),
      createdAt: instant, lastUpdated: instant, dataEraseAt: instant,
      frequency: once,
    }),
  }).nullish(),
}).refine(v => !!v.consent !== !!v.error);

const response = z.object({ response: z.object({ requestId: z.uuid() }),
  consentRequest: z.object({ id: z.uuid(), status: z.enum(["REQUESTED","DENIED","REVOKED","EXPIRED"]).optional() }).nullish(),
  error: z.object({ code: z.string().min(1) }).nullish() });
const notification = z.object({ notification: z.object({ reason: z.string().nullable(), consentRequestId: z.uuid(),
  status: z.enum(["GRANTED","DENIED","REVOKED","EXPIRED"]),
  consentArtefacts: z.array(z.object({ id: z.uuid() })).max(20).nullish() }) });

export async function receiveHiu(req: Request, kind: "init" | "status" | "fetch" | "notify") {
  const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const cfg = pairedFixture();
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
    if (kind === "fetch") {
      // Structural rehearsal only. Gateway authentication is not a CM signature check.
      const { consent, response: r } = fetched.parse(data);
      const match = { ...active, hiuStatus: "GRANTED", fetchRequest: r.requestId };
      const row = await db.abdmSession.findFirst({ where: match });
      if (!row?.hiuLookup || !row.hiuSecret || !row.sealed || !row.hiuErase) return reply(400);
      const receipt = fingerprint(key, tag, r.requestId, JSON.stringify(data));
      if (row.fetchReceipt === receipt) return reply(200);
      if (row.fetchStatus !== "pending" || !row.fetchUntil || row.fetchUntil <= new Date()) return reply(400);
      const aad = fingerprint(key, "hiu-grant-v1", tag, row.id, row.hiuLookup);
      const refs = z.array(z.uuid()).min(1).max(20).parse(JSON.parse(open(key, aad, row.hiuSecret)));
      const expected = refs[row.fetchIndex];
      if (!expected || fingerprint(key, tag, r.requestId, expected) !== row.fetchReceipt) return reply(400);
      let state = "failed";
      let deadline = row.hiuErase;
      if (consent) {
        const d = consent.consentDetail;
        const prefix = [f.product, f.tenantId, f.facilityId, f.subjectId];
        const saved = z.object({ address: z.string(), number: z.string() })
          .parse(JSON.parse(open(key, JSON.stringify([...prefix, row.id]), row.sealed)));
        const ref = (kind: string) => fingerprint(key, kind, f.hip, ...prefix, saved.number).slice(0,32);
        const range = d.permission.dateRange;
        const erase = (row.hiuRequestedErase ?? row.hiuErase).getTime();
        // This fixture requests exactly the day preceding initiation, with erasure one day later.
        const requestedAt = erase - 86400000;
        if (d.permission.dataEraseAt && Date.parse(d.permission.dataEraseAt) !== Date.parse(d.dataEraseAt)) return reply(400);
        if (d.consentManager.id !== (f.consentManagerId ?? "sbx") ||
            Date.parse(d.createdAt) < requestedAt - ttl || Date.parse(d.lastUpdated) > Date.now() + ttl ||
            d.consentId.toLowerCase() !== expected || d.patient.id !== saved.address ||
            d.hip.id !== f.hip || d.hiu.id !== f.hiu || d.purpose.refUri !== f.purposeUri ||
            JSON.stringify(d.requester) !== JSON.stringify(f.requester) ||
            d.careContexts[0].patientReference !== ref("test-patient") ||
            d.careContexts[0].careContextReference !== ref("test-rx") ||
            Date.parse(range.from) < requestedAt - 86400000 || Date.parse(range.to) > requestedAt ||
            Date.parse(range.from) > Date.parse(range.to) || Date.parse(d.dataEraseAt) > erase ||
            Date.parse(d.createdAt) > Date.parse(d.lastUpdated)) return reply(400);
        if (consent.status !== "GRANTED" || Date.parse(d.dataEraseAt) <= Date.now()) {
          const stopped = await db.abdmSession.updateMany({ where: { ...match, fetchReceipt: row.fetchReceipt },
            data: { ...clearFetch, hiuStatus: consent.status === "GRANTED" ? "EXPIRED" : consent.status, hiuSecret: null } });
          return reply(stopped.count ? 200 : 400);
        }
        deadline = new Date(Math.min(deadline.getTime(), Date.parse(d.dataEraseAt)));
        state = row.fetchIndex + 1 < refs.length ? "more" : "unverified";
      }
      // Persist only a keyed receipt. Discard the document and never authorize data retrieval.
      const updated = await db.abdmSession.updateMany({ where: { ...match, fetchReceipt: row.fetchReceipt,
        fetchUntil: { gt: new Date() }, hiuErase: { gt: new Date() } },
        data: { hiuRequestedErase: row.hiuRequestedErase ?? row.hiuErase, hiuErase: deadline, fetchStatus: state, fetchReceipt: receipt, fetchUntil: null,
          ...(consent ? { fetchIndex: { increment: 1 } } : {}) } });
      return reply(updated.count || await db.abdmSession.count({ where: { ...match, fetchReceipt: receipt } }) ? 200 : 400);
    }
    if (kind === "notify") {
      const { notification: n } = notification.parse(data);
      const ids = n.consentArtefacts ?? [];
      const match = { ...active, hiuLookup: lookup(n.consentRequestId) };
      const receipt = fingerprint(key, "hiu-notification", tag, request.toLowerCase());
      const digest = fingerprint(key, receipt, JSON.stringify(n));
      const lease = new Date(Date.now() + 30000);
      // Commit the state transition and delivery claim together. Network calls
      // happen after releasing the locks, including on gateway retries.
      const claim = await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(387, hashtext(${receipt}))`;
        const prior = await tx.abdmNotification.findUnique({ where: { receipt } });
        if (prior && prior.digest !== digest) return 409;
        const row = await tx.abdmSession.findFirst({ where: match,
          select: { id: true, hiuErase: true } });
        if (!row?.hiuErase || (prior && prior.sessionId !== row.id)) return 400;
        if (prior?.delivered) return 200;
        if (prior?.lease && prior.lease > new Date()) return 503;
        const scope = { ...match, id: row.id, hiuErase: { gt: new Date() } };
        if (n.status === "GRANTED") {
          const refs = ids.map(a => a.id.toLowerCase()).sort();
          if (!refs.length || new Set(refs).size !== refs.length) return 400;
          const aad = fingerprint(key, "hiu-grant-v1", tag, row.id, match.hiuLookup);
          const payload = JSON.stringify(refs);
          const changed = await tx.abdmSession.updateMany({
            where: { ...scope, hiuStatus: "REQUESTED" },
            data: { hiuStatus: "GRANTED", hiuSecret: seal(key, aad, payload), hiuUntil: null },
          });
          if (!changed.count) {
            const existing = await tx.abdmSession.findFirst({
              where: { ...scope, hiuStatus: "GRANTED" }, select: { hiuSecret: true },
            });
            if (!existing?.hiuSecret || open(key, aad, existing.hiuSecret) !== payload) return 400;
          }
        } else {
          const changed = await tx.abdmSession.updateMany({ where: { ...scope,
            hiuStatus: { in: ["REQUESTED","GRANTED",n.status] } },
            data: { ...clearFetch, hiuStatus: n.status, hiuSecret: null, hiuUntil: null } });
          if (!changed.count) return 400;
        }
        return prior ? tx.abdmNotification.update({ where: { receipt }, data: { lease } }) :
          tx.abdmNotification.create({ data: { receipt, digest, sessionId: row.id, lease, expiresAt: row.hiuErase } });
      });
      if (typeof claim === "number") return reply(claim);
      let delivered = false;
      try {
        const access = await gatewaySession(config);
        if (!await db.abdmSession.count({ where: { id: claim.sessionId, hiuErase: { gt: new Date() },
          ...(n.status === "GRANTED" ? { hiuStatus: "GRANTED" } : {}) } })) return reply(400);
        const ack = await gatewayPost("consent/v3/request/hiu/on-notify", {
          acknowledgement: ids.map(a => ({ status: "OK", consentId: a.id })), response: { requestId: request },
        }, { Authorization: "Bearer " + access(), "X-HIU-ID": f.hiu }, claim.outboundId);
        delivered = ack.status === 202;
        return reply(delivered ? 200 : 503);
      } finally {
        await db.abdmNotification.updateMany({ where: { receipt, lease }, data: { delivered, lease: null } });
      }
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
