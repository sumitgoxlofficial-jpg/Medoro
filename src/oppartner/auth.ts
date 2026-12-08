import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z, ZodError } from "zod";
import { db } from "@/server/db";
import { checkLock, clearFailures, clientInfo, hashPassword, lockKeys, recordFailure, verifyPassword } from "@/server/auth";
import { UserError, type ActionResult } from "@/server/action";
import { defer } from "@/server/defer";
import { log } from "@/server/log";
import { createStaffSession, destroyStaffSession, readStaffSession, staffAudit } from "@/staff/auth";
import { syncPartnerStaff } from "./identity";

// Operating partners (an outside organisation that manages Medoro sales employees) have their own sign-in, cookie
// and session table. They never use a staff session, so they can reach nothing in the staff console or the HRMS.
export const OP_COOKIE = "medoro_op";
export const OP_BASE = "/operating-partner";
const SESSION_HOURS = 10;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export const opPassword = z.string().min(12, "Password must be at least 12 characters.").max(200);

export type OpPartnerMe = {
  id: string; code: string; orgName: string; repName: string; designation: string; email: string; phone: string; address: string;
  agreementRef: string; effectiveDate: string | null; endDate: string | null; noticeDays: number; incentivePct: number; tdsPct: number;
  mustChangePassword: boolean; sessionId: string;
};

export async function createOpSession(partnerId: string, tokenVersion: number) {
  const token = randomBytes(32).toString("base64url");
  const { ip, userAgent } = await clientInfo();
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600_000);
  await db.opPartnerSession.create({ data: { id: sha(token), partnerId, tokenVersion, ip, userAgent: userAgent ?? "", expiresAt } });
  (await cookies()).set(OP_COOKIE, token, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: OP_BASE, expires: expiresAt });
}

/** Start the partner's HR workspace session (the HRMS), mirroring the partner's password and status first. */
async function openHrWorkspace(partnerId: string) {
  const hr = await syncPartnerStaff(partnerId);
  await createStaffSession(hr.staffId, hr.tokenVersion, { mfaPassed: true, kind: "hrms" });
}

export async function destroyOpSession() {
  const c = await cookies();
  // Signing out of the portal also ends the partner's HR workspace session, but never a Medoro employee's own session.
  const hr = await readStaffSession(false, true).catch(() => null);
  if (hr?.staff.kind === "oppartner") await destroyStaffSession();
  const token = c.get(OP_COOKIE)?.value;
  if (token) await db.opPartnerSession.updateMany({ where: { id: sha(token) }, data: { revokedAt: new Date() } });
  c.delete({ name: OP_COOKIE, path: OP_BASE });
}

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** The signed-in partner, or null (no cookie, expired, signed out, password changed elsewhere, or suspended). */
export async function getOpPartner(): Promise<OpPartnerMe | null> {
  const token = (await cookies()).get(OP_COOKIE)?.value;
  if (!token) return null;
  const s = await db.opPartnerSession.findUnique({ where: { id: sha(token) }, include: { partner: true } });
  if (!s || s.revokedAt || s.expiresAt < new Date() || s.tokenVersion !== s.partner.tokenVersion || s.partner.status !== "active") return null;
  if (Date.now() - s.lastSeenAt.getTime() > 60_000) await defer(() => db.opPartnerSession.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } }));
  const p = s.partner;
  return {
    id: p.id, code: p.code, orgName: p.orgName, repName: p.repName, designation: p.designation, email: p.email, phone: p.phone, address: p.address,
    agreementRef: p.agreementRef, effectiveDate: iso(p.effectiveDate), endDate: iso(p.endDate), noticeDays: p.noticeDays,
    incentivePct: Number(p.incentivePct), tdsPct: Number(p.tdsPct), mustChangePassword: p.mustChangePassword, sessionId: s.id,
  };
}

/** For pages: signed in and past the forced password change. */
export async function requireOpPartner(opts: { allowPasswordChange?: boolean } = {}): Promise<OpPartnerMe> {
  const me = await getOpPartner();
  if (!me) redirect(`${OP_BASE}/login`);
  if (me.mustChangePassword && !opts.allowPasswordChange) redirect(`${OP_BASE}/account`);
  return me;
}

/** Partner ID (OP-001) or email, then the password. Locks for 15 minutes after 5 wrong tries. */
export async function opSignIn(rawId: string, pw: string) {
  const id = String(rawId ?? "").trim();
  if (!id) throw new UserError("Enter your partner ID or email.");
  const { ip } = await clientInfo();
  const keys = lockKeys(`op:${id.toLowerCase()}`, ip);
  const mins = await checkLock(keys);
  if (mins) throw new UserError(`Too many attempts. Try again in ${mins} minute${mins > 1 ? "s" : ""}.`);
  const p = await db.opPartner.findFirst({ where: { OR: [{ code: { equals: id, mode: "insensitive" } }, { email: { equals: id, mode: "insensitive" } }] } });
  const fail = async (why: string) => {
    const left = await recordFailure(keys);
    await staffAudit({ id: null, name: p?.orgName ?? id }, "Operating partner · Sign-in failed", why);
    throw new UserError(left ? `Partner ID or password is incorrect. ${left} attempt${left > 1 ? "s" : ""} left.` : "Too many attempts. Try again in 15 minutes.");
  };
  if (!p) return fail("unknown partner");
  if (!(await verifyPassword(p.passwordHash, String(pw ?? "")))) return fail("wrong password");
  if (p.status !== "active") throw new UserError(p.status === "ended" ? "This partnership has ended. Contact Medoro." : "This partner account is suspended. Contact Medoro.");
  await clearFailures(keys);
  await createOpSession(p.id, p.tokenVersion);
  // The same sign-in opens the partner's scoped HR workspace (the HRMS), for their own team only.
  // (Not while a temporary password is still waiting to be replaced: that comes first, on the partner portal.)
  if (!p.mustChangePassword) await openHrWorkspace(p.id);
  await db.opPartner.update({ where: { id: p.id }, data: { lastLoginAt: new Date() } });
  await staffAudit({ id: null, name: p.orgName }, "Operating partner · Signed in", p.code);
  return { mustChange: p.mustChangePassword };
}

/** Set a new password. The first sign-in (temporary password) needs no current password; later changes do. */
export async function opChangePassword(me: OpPartnerMe, next: string, current = "") {
  const pass = opPassword.parse(next);
  const p = await db.opPartner.findUniqueOrThrow({ where: { id: me.id } });
  if (!me.mustChangePassword && !(await verifyPassword(p.passwordHash, String(current)))) throw new UserError("Your current password is incorrect.");
  if (await verifyPassword(p.passwordHash, pass)) throw new UserError("Choose a password you haven’t used here before.");
  await db.$transaction([
    db.opPartner.update({ where: { id: me.id }, data: { passwordHash: await hashPassword(pass), mustChangePassword: false } }),
    db.opPartnerSession.updateMany({ where: { partnerId: me.id, id: { not: me.sessionId }, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  if (me.mustChangePassword) await openHrWorkspace(me.id); // first password set: the HR workspace opens now
  else await syncPartnerStaff(me.id); // later changes: the HR workspace identity keeps the same password
  await staffAudit({ id: null, name: me.orgName }, "Operating partner · Password changed", me.code);
}

/** Server-action wrapper for signed-in partner actions. */
export async function opRun<T>(fn: (me: OpPartnerMe) => Promise<T>, message?: string, opts: { allowPasswordChange?: boolean } = {}): Promise<ActionResult<T>> {
  const me = await getOpPartner();
  if (!me) return { ok: false, error: "Your session has ended. Sign in again." };
  if (me.mustChangePassword && !opts.allowPasswordChange) return { ok: false, error: "Set your new password first." };
  try {
    return { ok: true, data: await fn(me), message };
  } catch (e) {
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Invalid input." };
    if (e instanceof UserError) return { ok: false, error: e.message };
    log.error("operating partner action failed", { err: e });
    return { ok: false, error: "Something went wrong. Nothing was saved." };
  }
}
