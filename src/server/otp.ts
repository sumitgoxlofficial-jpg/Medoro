import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { UserError } from "./action";
import { clientInfo, rateLimit } from "./auth";
import { sendMail, type Mail } from "./mail";

export type OtpPurpose = "invite" | "signup";

const emailKey = (email: string) => "email:" + email.trim().toLowerCase();

export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const hashCode = (scope: string, code: string) =>
  createHash("sha256").update(scope + ":" + code + ":" + (process.env.SESSION_SECRET ?? "")).digest("hex");
export const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Caps how many codes go to one email (5 per 15 minutes) and how many one client IP can request
 * (20 per 15 minutes). Call before looking the contact up, so the limit says nothing about whether it exists.
 */
export async function throttleSend(target: string) {
  const { ip } = await clientInfo();
  const wait = await rateLimit([{ key: "send:" + target, max: 5 }, ...(ip ? [{ key: "sendip:" + ip, max: 20 }] : [])]);
  if (wait) throw new UserError(`Too many codes requested. Try again in ${wait} minute${wait > 1 ? "s" : ""}.`);
}

/** Email OTP codes: stores hashed single-use 6-digit code and delivers via email (rolling back DB row on send error). */
export async function sendEmailOtp(
  email: string,
  purpose: OtpPurpose,
  minutes: number,
  renderMail: (code: string) => Omit<Mail, "to">,
): Promise<void> {
  const key = emailKey(email);
  await throttleSend(key);
  const code = newCode();
  const data = { codeHash: hashCode(key, code), purpose, attempts: 0, expiresAt: new Date(Date.now() + minutes * 60_000) };
  await db.otpCode.upsert({ where: { phone: key }, create: { phone: key, ...data }, update: data });
  try {
    await sendMail({ to: email.trim().toLowerCase(), ...renderMail(code) });
  } catch (e) {
    await db.otpCode.deleteMany({ where: { phone: key } });
    throw e;
  }
}

export async function verifyEmailOtp(email: string, code: string, purpose: OtpPurpose): Promise<{ ok: true } | { ok: false; left: number }> {
  return verifyOtp(emailKey(email), String(code ?? "").replace(/\D/g, ""), purpose);
}

export async function verifyOtp(target: string, code: string, purpose: OtpPurpose): Promise<{ ok: true } | { ok: false; left: number }> {
  // Take the attempt before comparing, in one statement, so parallel guesses can't get past the limit of 5.
  const slot = await db.otpCode.updateMany({ where: { phone: target, purpose, expiresAt: { gt: new Date() }, attempts: { lt: 5 } }, data: { attempts: { increment: 1 } } });
  if (!slot.count) return { ok: false, left: 0 };
  const r = await db.otpCode.findUnique({ where: { phone: target } });
  if (!r) return { ok: false, left: 0 };
  if (/^\d{6}$/.test(code) && sameHash(r.codeHash, hashCode(target, code))) {
    const used = await db.otpCode.deleteMany({ where: { phone: target, codeHash: r.codeHash } });
    return used.count ? { ok: true } : { ok: false, left: 0 };
  }
  return { ok: false, left: Math.max(0, 5 - r.attempts) };
}
