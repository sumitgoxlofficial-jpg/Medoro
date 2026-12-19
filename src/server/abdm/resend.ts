import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { methodSchema, mobileLogin } from "./gateway";
import type { Scope } from "./config";
import { fingerprint, open, seal } from "./vault";

const cooldown = 60_000;
const reset = 30 * cooldown;

export async function resendLocked(key: Buffer, kind: string, identifier: string) {
  const limit = await db.rateLimit.findUnique({ where: { key: fingerprint(key, "abdm-resend", kind, identifier) } });
  return !!limit && limit.count >= 2 && limit.windowStart.getTime() + reset > Date.now();
}

export async function resendOtp(scope: Scope, key: Buffer, mobile: string,
  where: Scope & { id: string; actorId: string; binding: string; status: string; expiresAt: { gt: Date } },
  context: (id: string) => string, test: { aadhaar: string; verifyMobile: boolean } | null) {
  const row = await db.abdmSession.findFirstOrThrow({ where });
  const saved = JSON.parse(open(key, context(row.id), row.sealed!));
  const login = Array.isArray(saved)
    ? z.tuple([z.string(), z.string(), methodSchema, z.string()]).parse(saved) : null;
  const enrol = !login && test ? z.object({
    marker: z.literal(fingerprint(key, "enrol-1.4", where.binding, test.aadhaar, String(test.verifyMobile))),
    txnId: z.string().min(1), mobileTxn: z.string().min(1).optional(),
    account: z.object({ number: z.string(), isNew: z.boolean() }).optional(),
  }).parse(saved) : null;
  if (!login && !enrol) throw Error("Unavailable");
  const step = login ? "login" : enrol?.account ? "communication" : "aadhaar";
  if (enrol?.account && !enrol.mobileTxn) throw Error("Missing mobile transaction");
  const identifier = login ? (login[2] === "mobile" ? mobile : login[3] || login[1])
    : enrol?.account ? mobile : test!.aadhaar;
  const bucket = fingerprint(key, "abdm-resend", step, identifier);
  const challenge = randomUUID();
  // Serialize attempts across sessions. Never hold a database lock during the network call.
  const result = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${bucket}))`;
    const last = await tx.rateLimit.findUnique({ where: { key: bucket } });
    const now = Date.now();
    const elapsed = now - (last?.windowStart.getTime() ?? 0);
    const count = last && elapsed < reset ? last.count : 0;
    if (count >= 2) return { stopped: true } as const;
    const wait = cooldown - Math.min(elapsed, now - row.updatedAt.getTime());
    if (wait > 0) return { retrySeconds: Math.ceil(wait / 1000) } as const;
    await tx.abdmSession.update({ where: { ...where, expiresAt: { gt: new Date(now) } },
      data: { id: challenge, status: "sending", sealed: null, expiresAt: new Date(now + 300000) } });
    const counter = { count: count + 1, windowStart: new Date(now) };
    await tx.rateLimit.upsert({ where: { key: bucket }, create: { key: bucket, ...counter }, update: counter });
    return { remaining: 1 - count } as const;
  });
  if (!("remaining" in result)) return result;
  const claimed = { ...scope, id: challenge, status: "sending" };
  try {
    const api = await mobileLogin(scope, challenge, login?.[2]);
    const next = login ? [await api.send(identifier), ...login.slice(1)]
      : { ...enrol, txnId: await api.enrolOtp(identifier, enrol?.mobileTxn) };
    await db.abdmSession.update({ where: claimed, data: { status: "pending",
      sealed: seal(key, context(challenge), JSON.stringify(next)) } });
    return { challenge, step, remaining: result.remaining };
  } catch {
    await db.abdmSession.updateMany({ where: claimed, data: { status: "failed", binding: null } });
    throw Error("Resend unavailable");
  }
}
