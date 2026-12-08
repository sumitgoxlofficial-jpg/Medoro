import "server-only";
import { db } from "@/server/db";

/**
 * An operating partner works inside Medoro's HRMS with a scoped role. That needs a staff identity for the HRMS to hang
 * sessions, notifications, tasks and audit entries on, so each partner has one hidden StaffUser of kind "oppartner".
 * It is never listed in Medoro's directories (they all read kind "team"), and it never signs in on its own: the
 * partner's own sign-in (code or email + password) is the only way in, and it mirrors the password and status here.
 */
export async function syncPartnerStaff(partnerId: string): Promise<{ staffId: string; tokenVersion: number }> {
  const p = await db.opPartner.findUniqueOrThrow({ where: { id: partnerId } });
  const active = p.status === "active"; // a pending password reset also signs the HR workspace out
  const base = { name: p.repName, email: p.email, phone: p.phone || "0000000000", passwordHash: p.passwordHash, status: active ? ("active" as const) : ("deactivated" as const) };
  if (p.staffId) {
    const u = await db.staffUser.update({ where: { id: p.staffId }, data: { ...base, ...(active && !p.mustChangePassword ? {} : { tokenVersion: { increment: 1 } }) }, select: { tokenVersion: true } });
    return { staffId: p.staffId, tokenVersion: u.tokenVersion };
  }
  const u = await db.staffUser.create({
    data: {
      empNo: p.code, kind: "oppartner", role: "employee", ...base,
      hr: { create: { role: "employee", designation: "Operating Partner", profileDone: true, docsAcceptedAt: new Date(), kycSkippedAt: new Date(), mustChangePassword: false } },
    },
    select: { id: true, tokenVersion: true },
  });
  await db.opPartner.update({ where: { id: p.id }, data: { staffId: u.id } });
  return { staffId: u.id, tokenVersion: u.tokenVersion };
}
