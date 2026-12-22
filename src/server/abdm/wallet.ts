import "server-only";
import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { hit } from "@/server/ratelimit";
import { sendSms, smsEnabled, smsProvider } from "@/server/sms";
import { careEnabled } from "./care";
import { sandbox } from "./config";
import { authenticate, gatewayPost, gatewaySession, readLimited, settings } from "./link-token";
import { fingerprint, open } from "./vault";

const id = z.string().regex(/^[\w.-]{1,128}$/);
const gender = z.enum(["M", "F", "O", "D", "T", "U"]);
const year = z.number().int().min(1900).max(new Date().getUTCFullYear());
const fixture = z.strictObject({
  product: z.enum(["hospital", "pharmacy"]), tenantId: id, facilityId: id, subjectId: id,
  hip: id, hiu: id, mobile: z.string().regex(/^[6-9]\d{9}$/), gender, yearOfBirth: year,
});
const identifier = z.object({ type: z.string(), value: z.string().min(1) });
const discovery = z.object({ transactionId: z.uuid(), patient: z.object({
  id: z.string(), name: z.string().trim().min(1), gender, yearOfBirth: year,
  verifiedIdentifiers: z.array(identifier).max(12),
}) });
const initiation = z.object({ transactionId: z.uuid(), abhaAddress: z.string(),
  patient: z.tuple([z.object({ referenceNumber: id, display: z.string(), hiType: z.literal("Prescription"),
    count: z.literal(1).optional(), careContexts: z.tuple([z.object({ referenceNumber: id, display: z.string() })]) })]),
  error: z.null().optional(),
});
const confirmation = z.object({ confirmation: z.object({ linkRefNumber: z.uuid(), token: z.number().int().min(100000).max(999999) }) });
const ttl = 300000;
const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

// Single-instance sandbox. A restart drops pending challenges. No OTP, even encrypted,
// is written to the database. Share only a keyed verifier between server route modules.
const runtime = globalThis as typeof globalThis & { abdmChallenges?: Map<string, Buffer> };
const challenges = runtime.abdmChallenges ??= new Map<string, Buffer>();

async function participant(f: z.infer<typeof fixture>) {
  const { product, tenantId, facilityId, subjectId } = f;
  const scope = { product, tenantId, facilityId };
  const config = sandbox(scope);
  if (!config || !careEnabled(scope, subjectId)) return;
  const person = product === "hospital"
    ? await db.patient.findFirst({ where: { id: subjectId, tenantId, registeredHospitalId: facilityId, status: "active" },
      select: { fullName: true, phone: true, abhaNumber: true } })
    : await db.customer.findFirst({ where: { id: subjectId, tenantId, erasedAt: null }, select: { name: true, phone: true } });
  if (!person || person.phone?.replace(/[ -]/g,"").replace(/^\+91/,"") !== f.mobile) return;
  const name = "fullName" in person ? person.fullName : person.name;
  const prefix = [product, tenantId, facilityId, subjectId];
  const { key } = config;
  const binding = fingerprint(key, "subject", ...prefix, name, f.mobile, "abhaNumber" in person ? person.abhaNumber ?? "" : "");
  const rows = await db.abdmSession.findMany({ where: { ...scope, binding, status: "linked",
    ...(product === "hospital" ? { patientId: subjectId } : { customerId: subjectId }) }, take: 2 });
  const [row] = rows;
  if (rows.length !== 1 || !row.sealed) return;
  const saved = z.object({ address: z.string().regex(/^[a-z0-9._-]{1,64}@sbx$/), number: z.string().regex(/^\d{14}$/) })
    .parse(JSON.parse(open(key, JSON.stringify([...prefix, row.id]), row.sealed)));
  const ref = (kind: string) => fingerprint(key, kind, f.hip, ...prefix, saved.number).slice(0,32);
  const patient = [{ referenceNumber: ref("test-patient"), display: "Synthetic patient", hiType: "Prescription", count: 1,
    careContexts: [{ referenceNumber: ref("test-rx"), display: "Synthetic prescription" }] }];
  return { row, config, saved, patient, name, binding };
}

type Step = "discover" | "init" | "confirm";
export async function receiveWallet(req: Request, step: Step) {
  try {
    if (process.env.ABDM_WALLET_ENABLED !== "true") return reply(503);
    const auth = settings();
    if (!auth || !smsEnabled() || !["twilio","msg91"].includes(smsProvider())) return reply(503);
    if (!authenticate(req.headers.get("authorization") ?? "", auth)) return reply(401);
    const f = fixture.parse(JSON.parse(process.env.ABDM_WALLET_FIXTURE || "null"));
    const selector = [f.product, f.tenantId, f.facilityId].join(":");
    const h = req.headers;
    if (auth.hips[selector] !== f.hip || Object.values(auth.hips).filter(v => v === f.hip).length !== 1 ||
        h.get("x-hip-id") !== f.hip || (h.has("x-hiu-id") && h.get("x-hiu-id") !== f.hiu)) return reply(400);
    const requestId = z.uuid().parse(h.get("request-id"));
    if (Math.abs(Date.now() - Date.parse(z.iso.datetime({ offset: true }).parse(h.get("timestamp")))) > ttl ||
        h.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(400);
    const raw = await readLimited(req).catch(() => null);
    const p = await participant(f);
    if (!p) return reply(400);
    const { row, config, saved, patient, binding } = p;
    const { key } = config;
    const tag = fingerprint(key, "wallet", selector, row.id, JSON.stringify(f));
    const sessionId = row.id;
    const session = { id: sessionId, status: "linked", binding };
    const now = new Date();
    const lease = new Date(now.getTime() + 60000);
    const ok = step === "discover" ? 202 : 200;
    const prior = await db.abdmWallet.findUnique({ where: { sessionId } });
    const request = fingerprint(key, tag, step, requestId.toLowerCase());
    const txKey = (tx: string) => fingerprint(key, tag, "transaction", tx.toLowerCase());
    let path: string, body: object, outbound: string, next: string;
    const extra: Record<string,string> = {};
    if (step === "discover") {
      const { transactionId, patient: input } = discovery.parse(raw);
      const valid = input.verifiedIdentifiers;
      const numbers = valid.filter(i => i.type === "ABHA_NUMBER");
      if (input.id !== saved.address || input.name.toLowerCase() !== p.name.trim().toLowerCase() ||
          input.gender !== f.gender || input.yearOfBirth !== f.yearOfBirth ||
          numbers.length !== 1 || numbers[0].value.replaceAll("-", "") !== saved.number ||
          valid.some(i => (i.type === "ABHA_ADDRESS" && i.value !== saved.address) ||
            (i.type === "MOBILE" && i.value.replace(/^\+91/, "") !== f.mobile))) return reply(400);
      const transaction = txKey(transactionId);
      const digest = fingerprint(key, request, JSON.stringify(raw));
      if (prior && prior.expiresAt > now) {
        if (prior.discovery !== digest || prior.transaction !== transaction) return reply(400);
        if (prior.stage !== "discover") return reply(ok);
        if (prior.lease && prior.lease > now) return reply(503);
      }
      const claim = await db.$transaction(async tx => {
        const locked = await tx.abdmSession.updateMany({ where: { ...session, OR: [
          { careStatus: null }, { careStatus: "failed" }, { careStatus: "wallet", careUntil: { lte: now } },
          ...(prior?.stage === "discover" ? [{ careStatus: "wallet", careUntil: prior.expiresAt }] : []),
        ] }, data: { careStatus: "wallet", careUntil: prior && prior.expiresAt > now ? prior.expiresAt : new Date(now.getTime() + ttl) } });
        if (!locked.count) return null;
        if (prior && prior.expiresAt > now) {
          return tx.abdmWallet.update({ where: { sessionId, discovery: digest, stage: "discover", lease: prior.lease }, data: { lease } });
        }
        await tx.abdmWallet.deleteMany({ where: { sessionId, expiresAt: { lte: now } } });
        return tx.abdmWallet.create({ data: { sessionId, discovery: digest, transaction, stage: "discover",
          expiresAt: new Date(now.getTime() + ttl), lease } });
      });
      if (!claim) return reply(400);
      outbound = claim.outbound;
      path = "patient/care-context/on-discover";
      body = { transactionId, patient, matchedBy: ["ABHA_NUMBER"], response: { requestId } };
      extra["X-HIU-ID"] = f.hiu;
      next = "discovered";
    } else {
      if (!prior || prior.expiresAt <= now) return reply(400);
      const active = { sessionId, transaction: prior.transaction, expiresAt: { gt: now },
        session: { ...session, careStatus: "wallet" }, OR: [{ lease: null }, { lease: { lte: now } }] };
      if (step === "init") {
        const input = initiation.parse(raw);
        const item = input.patient[0];
        if (input.abhaAddress !== saved.address || txKey(input.transactionId) !== prior.transaction ||
            item.referenceNumber !== patient[0].referenceNumber ||
            item.careContexts[0].referenceNumber !== patient[0].careContexts[0].referenceNumber) return reply(400);
        const digest = fingerprint(key, request, JSON.stringify(raw));
        if (prior.init && prior.init !== digest) return reply(400);
        if (prior.init && ["initialized","confirm","linked"].includes(prior.stage)) return reply(ok);
        if (!["discovered","init"].includes(prior.stage)) return reply(400);
        outbound = prior.init ? prior.outbound : randomUUID();
        const claim = await db.abdmWallet.updateMany({ where: { ...active, stage: prior.stage, init: prior.init },
          data: { init: digest, stage: step, lease, outbound } });
        if (!claim.count) return reply(503);
        if (!challenges.has(prior.reference)) {
          if (!(await hit({ name: "abdmWallet", limit: 3, windowSec: 900, what: "wallet challenges" }, tag)).ok)
            return reply(503);
          const code = randomInt(100000, 1000000);
          await sendSms(f.mobile, "Medoro sandbox record link code " + code + ". Do not share this code.");
          challenges.set(prior.reference, Buffer.from(fingerprint(key, tag, prior.reference, String(code))));
          setTimeout(() => challenges.delete(prior.reference), ttl).unref();
        }
        path = "link/care-context/on-init";
        body = { transactionId: input.transactionId, link: { referenceNumber: prior.reference, authenticationType: "DIRECT",
          meta: { communicationMedium: "MOBILE", communicationHint: "OTP", communicationExpiry: prior.expiresAt.toISOString() } },
          response: { requestId } };
        next = "initialized";
      } else {
        const { linkRefNumber, token } = confirmation.parse(raw).confirmation;
        if (linkRefNumber !== prior.reference || (prior.confirmation && prior.confirmation !== request)) return reply(400);
        const verifier = challenges.get(prior.reference);
        if (!verifier) return reply(400);
        const correct = timingSafeEqual(verifier, Buffer.from(fingerprint(key, tag, prior.reference, String(token))));
        if (prior.stage === "linked") return reply(correct && prior.confirmation === request ? ok : 400);
        if (!["initialized","confirm"].includes(prior.stage)) return reply(400);
        outbound = prior.confirmation ? prior.outbound : randomUUID();
        const claim = await db.abdmWallet.updateMany({ where: { ...active, stage: prior.stage, attempts: { lt: 5 } },
          data: correct ? { stage: step, confirmation: request, lease, outbound } : { attempts: { increment: 1 } } });
        if (!claim.count || !correct) return reply(400);
        path = "link/care-context/on-confirm";
        body = { patient, response: { requestId } };
        next = "linked";
      }
    }
    const match = { sessionId, outbound, stage: step, lease };
    try {
      const access = await gatewaySession(config);
      const current = await db.abdmWallet.findFirst({ where: { ...match, expiresAt: { gt: new Date() },
        session: { ...session, careStatus: "wallet" } } });
      if (!current) return reply(400);
      const res = await gatewayPost("user-initiated-linking/v3/" + path, body,
        { Authorization: "Bearer " + access(), ...extra }, outbound);
      if (res.status !== 202) return reply(503);
      await db.$transaction(async tx => {
        if (next === "linked") {
          const pending = fingerprint(key, "care", outbound, f.hip, saved.address);
          await tx.abdmSession.update({ where: { ...session, careStatus: "wallet" },
            data: { careStatus: "linked", careUntil: null, careRequest: outbound,
              careReceipt: fingerprint(key, pending, "linked", "") } });
        }
        await tx.abdmWallet.update({ where: match, data: { stage: next, lease: null } });
      });
      return reply(ok);
    } finally {
      await db.abdmWallet.updateMany({ where: match, data: { lease: null } });
    }
  } catch (e) { return reply(e instanceof z.ZodError ? 400 : 503); }
}
