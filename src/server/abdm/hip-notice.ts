import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { clearFetch, pairedFixture } from "./hiu";
import { authenticate, gatewayPost, gatewaySession, readLimited, settings } from "./link-token";
import { fingerprint, open } from "./vault";

const instant = z.iso.datetime({ offset: true });
const party = z.object({ id: z.string().min(1), name: z.string().trim().min(1) });
const detail = z.object({
  schemaVersion: z.literal("v3"), consentId: z.uuid(), createdAt: instant,
  hip: party, hiu: party, patient: z.object({ id: z.string() }), consentManager: z.object({ id: z.string() }),
  purpose: z.object({ code: z.literal("CAREMGT"), text: z.string().min(1), refUri: z.string() }),
  requester: z.object({ name: z.string(), identifier: z.object({ type: z.string(), value: z.string(), system: z.string() }) }),
  hiTypes: z.tuple([z.literal("Prescription")]),
  careContexts: z.tuple([z.object({ patientReference: z.string(), careContextReference: z.string() })]),
  permission: z.object({ accessMode: z.literal("VIEW"), dataEraseAt: instant,
    dateRange: z.object({ from: instant, to: instant }),
    frequency: z.object({ unit: z.literal("HOUR"), value: z.literal(1), repeats: z.literal(0) }) }),
});
const notice = z.strictObject({ notification: z.strictObject({
  consentId: z.uuid(), status: z.enum(["GRANTED", "REVOKED", "EXPIRED"]),
  consentDetail: detail.nullish(), signature: z.base64().min(1).nullish(), grantAcknowledgement: z.boolean().optional(),
}) });
const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

// Paired synthetic HIP and HIU only. Acknowledging receipt never authorizes a transfer.
export async function receiveHipNotice(req: Request) {
  try {
    if (process.env.ABDM_HIP_NOTICE_ENABLED !== "true") return reply(503);
    const cfg = pairedFixture();
    const auth = settings();
    if (!cfg || !auth) return reply(503);
    const { f, where, config, tag } = cfg;
    const { key } = config;
    const h = req.headers;
    if (!authenticate(h.get("authorization") ?? "", auth)) return reply(401);
    const requestId = z.uuid().parse(h.get("request-id"));
    if (h.get("x-hip-id") !== f.hip || Math.abs(Date.now() - Date.parse(instant.parse(h.get("timestamp")))) > 300000 ||
        h.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(400);
    const raw = await readLimited(req).catch(() => null);
    const { notification: n } = notice.parse(raw);
    const receipt = fingerprint(key, "hip-notification", tag, requestId.toLowerCase());
    const digest = fingerprint(key, receipt, JSON.stringify(raw));
    const claim = await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(388, hashtext(${receipt}))`;
      const prior = await tx.abdmNotification.findUnique({ where: { receipt } });
      if (prior && prior.digest !== digest) return 400;
      const now = Date.now();
      const lease = new Date(now + 30000);
      if (prior) {
        if (prior.expiresAt.getTime() <= now || !await tx.abdmSession.count({ where: { id: prior.sessionId, hiuErase: { gt: new Date(now) } } })) return 400;
        if (prior.delivered) return 200;
        if (n.status === "GRANTED" && !await tx.abdmSession.count({
          where: { id: prior.sessionId, hiuStatus: "GRANTED" },
        })) return 400;
        if (prior.lease && prior.lease.getTime() > now) return 503;
        return tx.abdmNotification.update({ where: { receipt }, data: { lease } });
      }
      const active = { ...where, hiuStatus: "GRANTED", hiuErase: { gt: new Date(now) } };
      const rows = await tx.abdmSession.findMany({ where: active, take: 2 });
      const [row] = rows;
      if (rows.length !== 1 || !row.hiuLookup || !row.hiuSecret || !row.hiuErase || !row.sealed || !row.careRequest) return 400;
      const refs = z.array(z.uuid()).min(1).max(20).parse(JSON.parse(open(key,
        fingerprint(key, "hiu-grant-v1", tag, row.id, row.hiuLookup), row.hiuSecret)));
      if (!refs.includes(n.consentId.toLowerCase())) return 400;
      const prefix = [f.product, f.tenantId, f.facilityId, f.subjectId];
      const saved = z.object({ address: z.string(), number: z.string() })
        .parse(JSON.parse(open(key, JSON.stringify([...prefix, row.id]), row.sealed)));
      const pending = fingerprint(key, "care", row.careRequest, f.hip, saved.address);
      if (row.careReceipt !== fingerprint(key, pending, "linked", "")) return 400;
      let expiresAt = row.hiuErase;
      if (n.status === "GRANTED") {
        const d = n.consentDetail;
        if (!d || !n.signature || typeof n.grantAcknowledgement !== "boolean") return 400;
        const ref = (name: string) => fingerprint(key, name, f.hip, ...prefix, saved.number).slice(0,32);
        const range = d.permission.dateRange;
        const requested = (row.hiuRequestedErase ?? row.hiuErase).getTime() - 86400000;
        expiresAt = new Date(d.permission.dataEraseAt);
        if (d.consentId !== n.consentId || d.hip.id !== f.hip || d.hiu.id !== f.hiu || d.patient.id !== saved.address ||
            d.consentManager.id !== (f.consentManagerId ?? "sbx") || d.purpose.refUri !== f.purposeUri ||
            JSON.stringify(d.requester) !== JSON.stringify(f.requester) ||
            d.careContexts[0].patientReference !== ref("test-patient") ||
            d.careContexts[0].careContextReference !== ref("test-rx") ||
            Date.parse(d.createdAt) < requested - 300000 || Date.parse(d.createdAt) > now + 300000 ||
            Date.parse(range.from) < requested - 86400000 || Date.parse(range.to) > requested ||
            Date.parse(range.from) > Date.parse(range.to) || expiresAt.getTime() <= now || expiresAt > (row.hiuRequestedErase ?? row.hiuErase)) return 400;
        if (expiresAt < row.hiuErase) {
          const shortened = await tx.abdmSession.updateMany({
            where: { ...active, id: row.id, hiuErase: row.hiuErase, hiuSecret: row.hiuSecret },
            data: { hiuRequestedErase: row.hiuRequestedErase ?? row.hiuErase, hiuErase: expiresAt },
          });
          if (!shortened.count) return 503;
        } else expiresAt = row.hiuErase;
      } else {
        // An authenticated stop takes precedence over all outstanding work for this paired request.
        const stopped = await tx.abdmSession.updateMany({ where: { ...active, id: row.id, hiuSecret: row.hiuSecret },
          data: { ...clearFetch, hiuStatus: n.status, hiuSecret: null, hiuUntil: null } });
        if (!stopped.count) return 400;
      }
      return tx.abdmNotification.create({ data: { receipt, digest, sessionId: row.id, expiresAt, lease } });
    }, { isolationLevel: "Serializable" });
    if (typeof claim === "number") return reply(claim);
    let delivered = false;
    try {
      const token = await gatewaySession(config);
      if (claim.expiresAt.getTime() <= Date.now()) return reply(400);
      if (!await db.abdmSession.count({ where: { id: claim.sessionId, hiuErase: { gt: new Date() },
          ...(n.status === "GRANTED" ? { hiuStatus: "GRANTED" } : {}) } })) return reply(400);
      const ack = await gatewayPost("consent/v3/request/hip/on-notify", {
        acknowledgement: { status: "OK", consentId: n.consentId }, response: { requestId },
      }, { Authorization: "Bearer " + token() }, claim.outboundId);
      delivered = ack.status === 202;
      return reply(delivered ? 200 : 503);
    } finally {
      await db.abdmNotification.updateMany({ where: { receipt, lease: claim.lease }, data: { delivered, lease: null } });
    }
  } catch (error) { return reply(error instanceof z.ZodError ? 400 : 503); }
}
