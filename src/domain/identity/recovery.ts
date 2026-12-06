import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db, type Tx } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { checkLock, clearFailures, clientInfo, hashPassword, lockKeys, recordFailure } from "@/server/auth";
import { hashCode, newCode, sameHash, throttleSend } from "@/server/otp";
import { mailEnabled, sendMail } from "@/server/mail";
import { compose } from "@/server/mail-template";
import { UserError } from "@/server/action";
import { inviteContact, passwordSchema } from "./contracts";

const CODE_MIN = 15;
const MFA_RESET_HOLD_H = 24;
type CodeUser = { id: string; tenantId: string; name: string; email: string | null };
type Purpose = "reset" | "mfa-reset";

export const maskEmail = (e: string) => e.replace(/^(.)[^@]*(@.*)$/, "$1***$2");

// ───────────── Recovery codes ─────────────
// 16 characters from a 32-letter alphabet = 80 bits each, so a plain SHA-256 at rest is enough.
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz0";
const normRecovery = (s: string) => s.toLowerCase().replace(/[^0-9a-z]/g, "");
export const looksLikeRecoveryCode = (s: string) => normRecovery(s).length === 16;
const recoveryHash = (userId: string, code: string) => createHash("sha256").update(`recovery:${userId}:${normRecovery(code)}`).digest("hex");

export function newRecoveryCodes(n = 10) {
  return Array.from({ length: n }, () => {
    const s = [...randomBytes(16)].map((b) => ALPHABET[b & 31]).join("");
    return s.match(/.{4}/g)!.join("-");
  });
}

/** Replaces the user's recovery codes. Returns the plain codes, which are shown once. */
export async function issueRecoveryCodes(tx: Tx, userId: string) {
  const codes = newRecoveryCodes();
  await tx.recoveryCode.deleteMany({ where: { userId } });
  await tx.recoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: recoveryHash(userId, c) })) });
  return codes;
}

/** Marks a matching unused code as used. Returns how many remain, or null when it doesn't match. */
export async function redeemRecoveryCode(userId: string, code: string) {
  const want = recoveryHash(userId, code);
  const rows = await db.recoveryCode.findMany({ where: { userId, usedAt: null } });
  const hit = rows.find((r) => sameHash(r.codeHash, want));
  if (!hit) return null;
  const used = await db.recoveryCode.updateMany({ where: { id: hit.id, usedAt: null }, data: { usedAt: new Date() } });
  return used.count ? rows.length - 1 : null;
}

export const recoveryCodesLeft = (userId: string) => db.recoveryCode.count({ where: { userId, usedAt: null } });

// ───────────── Emailed OTP codes ─────────────

const scope = (purpose: Purpose, userId: string) => `${purpose}:${userId}`;

async function issueCode(u: CodeUser, purpose: Purpose) {
  if (!u.email) throw new UserError("No email address is on this account.");
  const code = newCode();
  await db.$transaction([
    db.authCode.deleteMany({ where: { userId: u.id, purpose, usedAt: null } }),
    db.authCode.create({ data: { userId: u.id, purpose, channel: "email", codeHash: hashCode(scope(purpose, u.id), code), expiresAt: new Date(Date.now() + CODE_MIN * 60_000) } }),
  ]);
  try {
    const what = purpose === "reset" ? "reset your Medoro password" : "reset two-step verification on your Medoro account";
    const subject = purpose === "reset" ? "Your Medoro password reset code" : "Your Medoro verification code";
    await sendMail({
      to: u.email, subject,
      ...compose({
        greeting: `Dear ${u.name.trim().split(/\s+/)[0]},`,
        blocks: [
          { p: `We received a request to ${what}. Please enter the code below to continue.` },
          { code, note: `Valid for ${CODE_MIN} minutes and can be used once.` },
          { note: "If you did not make this request, please ignore this email and let the account owner know, as someone may have your password or email address." },
        ],
      }, subject),
    });
  } catch (e) {
    await db.authCode.deleteMany({ where: { userId: u.id, purpose, usedAt: null } });
    throw e;
  }
  const { ip } = await clientInfo();
  await writeAudit(db, { tenantId: u.tenantId, userId: u.id, userName: u.name, action: purpose === "reset" ? "Password reset code sent" : "Two-step reset code sent", entity: "user", entityId: u.id, detail: "by email", ip });
}

/** Single use, 15-minute expiry, 5 attempts per code. */
async function consumeCode(userId: string, purpose: Purpose, code: string) {
  const r = await db.authCode.findFirst({ where: { userId, purpose, usedAt: null }, orderBy: { createdAt: "desc" } });
  if (!r || r.expiresAt < new Date() || r.attempts >= 5) return null;
  // Take the attempt before comparing, in one statement, so parallel guesses can't get past the limit of 5.
  const slot = await db.authCode.updateMany({ where: { id: r.id, usedAt: null, attempts: { lt: 5 } }, data: { attempts: { increment: 1 } } });
  if (!slot.count) return null;
  if (!/^\d{6}$/.test(code) || !sameHash(r.codeHash, hashCode(scope(purpose, userId), code))) return null;
  const used = await db.authCode.updateMany({ where: { id: r.id, usedAt: null }, data: { usedAt: new Date() } });
  return used.count ? r : null;
}

// ───────────── Forgot password ─────────────

export const recoveryChannels = () => ({ email: mailEnabled() });

function parseContact(contact: string) {
  const c = inviteContact(String(contact ?? "").trim());
  if (!c || !c.email) throw new UserError("Enter the email address on your account.");
  if (!mailEnabled()) throw new UserError("Email OTP isn’t set up on this server.");
  return { email: c.email, target: c.email };
}

// The account a password sign-in with this email would reach (same order as passwordSignIn).
const findAccountByEmail = (email: string): Promise<CodeUser | null> =>
  db.user.findFirst({
    where: { active: true, isSupport: false, passwordHash: { not: null }, email },
    select: { id: true, tenantId: true, name: true, email: true },
    orderBy: { createdAt: "asc" },
  });

/** Sends a reset code when an owner/manager account uses this email. Says nothing about whether one does. */
export async function requestPasswordReset(contact: string) {
  const c = parseContact(contact);
  await throttleSend(c.target);
  const u = await findAccountByEmail(c.email);
  if (u) await issueCode(u, "reset");
}

export async function completePasswordReset(input: { contact: string; code: string; password: string }) {
  const c = parseContact(input.contact);
  const password = passwordSchema.parse(input.password ?? "");
  const { ip } = await clientInfo();
  const keys = lockKeys("reset:" + c.target, ip);
  const mins = await checkLock(keys);
  if (mins) throw new UserError(`Too many attempts. Try again in ${mins} minute${mins > 1 ? "s" : ""}.`);
  const u = await findAccountByEmail(c.email);
  const ok = u ? await consumeCode(u.id, "reset", String(input.code ?? "").trim()) : null;
  if (!u || !ok) {
    await recordFailure(keys);
    throw new UserError("That code is wrong or has expired. Request a new one.");
  }
  const hash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: u.id }, data: { passwordHash: hash, tokenVersion: { increment: 1 }, passwordResetAt: new Date(), failedLogins: 0, lockedUntil: null } });
    await tx.session.updateMany({ where: { userId: u.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await writeAudit(tx, { tenantId: u.tenantId, userId: u.id, userName: u.name, action: "Password reset", entity: "user", entityId: u.id, detail: "with a code sent by email · signed out everywhere", ip });
  });
  await clearFailures([...keys, ...(u.email ? ["acct:" + u.email] : [])]);
}

// ───────────── Lost authenticator (at the MFA step, after the password) ─────────────

type ResetUser = { id: string; email: string | null; passwordResetAt: Date | null };
export type ResetOption = { ok: true; channel: "email"; to: string } | { ok: false; reason: string };

const holdFmt = (d: Date) => d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
const USE_CODES = "Use a recovery code, or ask the owner (or a manager who manages users) to reset your two-step verification.";

/**
 * Whether this MFA-pending session may reset two-step by an email OTP code, and where the code goes.
 * Only a session whose first factor was the account password qualifies: Google sign-ins already rest on the inbox
 * the code would go to, so allowing it there would make MFA one factor.
 * A forgot-password reset, or a Google sign-in, in the last 24 hours holds the option back, so
 * whoever took over an inbox can't remove the authenticator straight away; recovery codes still work.
 */
export async function mfaResetOption(s: { firstFactor: string | null; user: ResetUser }): Promise<ResetOption> {
  const u = s.user;
  if (s.firstFactor !== "password") return { ok: false, reason: `Resetting by email needs a sign-in with your password. ${USE_CODES}` };
  const since = new Date(Date.now() - MFA_RESET_HOLD_H * 3600_000);
  const marks = [u.passwordResetAt && u.passwordResetAt > since ? u.passwordResetAt : null];
  const other = await db.session.findFirst({ where: { userId: u.id, firstFactor: { in: ["google", "otp"] }, createdAt: { gt: since } }, orderBy: { createdAt: "desc" } });
  marks.push(other?.createdAt ?? null);
  const latest = marks.filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
  if (latest) {
    const until = new Date(latest.getTime() + MFA_RESET_HOLD_H * 3600_000);
    const why = other && latest === other.createdAt ? "someone signed in to this account with Google recently" : "your password was reset recently";
    return { ok: false, reason: `For your safety this option is paused because ${why}. It opens at ${holdFmt(until)}. ${USE_CODES}` };
  }
  // The first factor is the password, so the email inbox wasn't used to sign in.
  if (u.email && mailEnabled()) return { ok: true, channel: "email", to: maskEmail(u.email) };
  return { ok: false, reason: `${u.email ? "Email isn’t set up on this server." : "Add an email address on your account to use email reset."} ${USE_CODES}` };
}

type PendingSession = { id: string; firstFactor: string | null; user: CodeUser & ResetUser & { mfaEnabled: boolean; tokenVersion: number } };

export async function requestMfaReset(s: PendingSession) {
  const u = s.user;
  if (!u.mfaEnabled) throw new UserError("Two-step verification isn’t set up yet. Scan the QR code to set it up.");
  const opt = await mfaResetOption(s);
  if (!opt.ok) throw new UserError(opt.reason);
  await throttleSend("mfa:" + u.id);
  await issueCode(u, "mfa-reset");
  return opt.to;
}

/** Clears the authenticator so the user enrols a new one now. Ends every other session. */
export async function confirmMfaReset(s: PendingSession, code: string) {
  const u = s.user;
  const opt = await mfaResetOption(s);
  if (!opt.ok) throw new UserError(opt.reason);
  const keys = ["mfa:" + u.id];
  const mins = await checkLock(keys);
  if (mins) throw new UserError(`Too many attempts. Try again in ${mins} minutes.`);
  const r = await consumeCode(u.id, "mfa-reset", String(code ?? "").trim());
  if (!r) {
    await recordFailure(keys);
    throw new UserError("That code is wrong or has expired. Request a new one.");
  }
  await clearFailures(keys);
  const { ip } = await clientInfo();
  await db.$transaction(async (tx) => {
    const nu = await tx.user.update({ where: { id: u.id }, data: { mfaSecret: null, mfaEnabled: false, tokenVersion: { increment: 1 } } });
    await tx.recoveryCode.deleteMany({ where: { userId: u.id } });
    await tx.session.update({ where: { id: s.id }, data: { tokenVersion: nu.tokenVersion } });
    await tx.session.updateMany({ where: { userId: u.id, revokedAt: null, NOT: { id: s.id } }, data: { revokedAt: new Date() } });
    await writeAudit(tx, { tenantId: u.tenantId, userId: u.id, userName: u.name, action: "Two-step verification reset", entity: "user", entityId: u.id, detail: "lost authenticator · verified by email code · other sessions signed out", ip });
  });
}
