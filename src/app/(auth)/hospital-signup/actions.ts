"use server";

import { ZodError } from "zod";
import { randomBytes } from "node:crypto";
import { createPharmacy } from "@/domain/identity/service";
import { signupDeployment } from "@/domain/identity/deployment";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { bootstrapOrgSchema } from "@/domain/hms/org/contracts";
import { HMS_PERMS } from "@/domain/hms/permissions";
import { UserError } from "@/server/action";
import { setupUnlocked, signupOpen } from "@/server/setup-gate";
import { rateLimit } from "@/server/rate-limit";
import { clientInfo, createSession } from "@/server/auth";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { mailEnabled } from "@/server/mail";
import { clearPendingSignup, clearVerifiedEmail, readPendingSignup, readVerifiedEmail } from "@/server/google-oidc";
import { log } from "@/server/log";

type R<T = null> = { ok: true; data: T } | { ok: false; error: string };

export type HospitalSignupInput = {
  hospital: {
    name: string;
    code: string;
    orgType: string;
    registrationNo: string;
    gstin: string;
    campusName: string;
    campusCode: string;
    city: string;
    state: string;
    address: string;
    bedCapacity: number;
  };
  owner: { name: string; email: string; phone: string; password: string };
  backupKey: string;
  kitAck: boolean;
  agree: boolean;
};

/**
 * Self-service Medoro HMS sign-up: creates the hospital tenant + owner account, then bootstraps
 * the HospitalOrganization, first Hospital campus, and default clinical departments in one flow.
 */
export async function createHospitalAction(
  input: HospitalSignupInput,
): Promise<R<{ code: string; hospitalCode: string; google: boolean }>> {
  const open = signupOpen();
  if (!open && !(await setupUnlocked())) {
    return { ok: false, error: "Sign-up is closed on this server." };
  }
  if (open && input.agree !== true) {
    return { ok: false, error: "Accept the Terms and Privacy Policy to continue." };
  }
  try {
    const { ip } = await clientInfo();
    if (!(await rateLimit("hospital-signup:" + (ip ?? "unknown"), 5, 3600_000))) {
      return { ok: false, error: "Too many sign-ups from this network. Try again in an hour." };
    }
    const email = input.owner.email.trim().toLowerCase();
    const g = await readPendingSignup();
    const viaGoogle = !!g && g.email === email;
    const verified = await readVerifiedEmail();
    if (!viaGoogle && mailEnabled() && verified !== email) {
      return { ok: false, error: "Confirm your email with the code we send first. Go back and choose “Sign up with email”." };
    }

    const h = input.hospital;
    const orgCode = h.code.trim().toUpperCase();
    const orgName = h.name.trim();
    const campusCode = (h.campusCode || "MAIN").trim().toUpperCase();
    const campusName = (h.campusName || orgName).trim();
    const regNo = h.registrationNo.trim();

    // Validate HMS organization & campus contract before creating any tenant rows.
    const orgPayload = bootstrapOrgSchema.parse({
      orgCode,
      orgName,
      legalName: orgName,
      orgType: h.orgType || "general",
      registrationNo: regNo || undefined,
      firstHospital: {
        code: campusCode,
        name: campusName,
        city: h.city.trim() || undefined,
        state: h.state.trim() || undefined,
        bedCapacity: Number.isFinite(h.bedCapacity) ? Math.max(0, Math.round(h.bedCapacity)) : 100,
      },
    });

    const ownerIn =
      viaGoogle && !input.owner.password
        ? { ...input.owner, email, password: randomBytes(24).toString("base64url") }
        : { ...input.owner, email };

    const fullAddress = [h.address.trim(), h.city.trim(), h.state.trim()].filter(Boolean).join(", ");
    const r = await createPharmacy(
      {
        pharmacy: {
          name: orgName,
          code: orgCode,
          gstin: h.gstin.trim().toUpperCase(),
          dl: regNo,
          pharmacist: "",
          address: fullAddress,
          lang: "en",
        },
        owner: ownerIn,
        deployment: signupDeployment(process.env.DEPLOYMENT_MODE, process.env.DATABASE_URL),
        branches: [{ name: campusName, counters: 1 }],
        invites: [],
        backupKey: input.backupKey,
        kitAck: input.kitAck,
      } as never,
      { signup: true, product: "hospital" },
    );

    const [ownerUser, firstBranch] = await Promise.all([
      db.user.findUniqueOrThrow({ where: { id: r.ownerId } }),
      db.branch.findFirst({ where: { tenant: { code: r.tenantCode } }, orderBy: { createdAt: "asc" } }),
    ]);

    await bootstrapHospitalOrg(
      {
        tenantId: ownerUser.tenantId,
        tenantName: orgName,
        userId: ownerUser.id,
        userName: ownerUser.name,
        realRole: "Owner",
        role: "Owner",
        hmsPerms: new Set(HMS_PERMS),
        ip,
      },
      {
        ...orgPayload,
        firstHospital: {
          ...orgPayload.firstHospital,
          branchId: firstBranch?.id ?? null,
        },
      },
    );

    if (viaGoogle) {
      const linked = await db.user.update({
        where: { id: r.ownerId },
        data: { googleSub: g.sub, googleEmail: g.email },
      });
      await writeAudit(db, {
        tenantId: linked.tenantId,
        userId: linked.id,
        userName: linked.name,
        action: "Google sign-in connected",
        entity: "user",
        entityId: linked.id,
        detail: `${g.email} · signed up for Medoro HMS with Google`,
      });
      await clearPendingSignup();
    }
    if (verified) await clearVerifiedEmail();

    await createSession(
      ownerUser.id,
      ownerUser.tokenVersion,
      viaGoogle
        ? { mfaPassed: true, device: "Sign-up", firstFactor: "google" }
        : { mfaPassed: false, device: "Sign-up", firstFactor: "password" },
    );

    return { ok: true, data: { code: r.tenantCode, hospitalCode: campusCode, google: viaGoogle } };
  } catch (e) {
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the form." };
    if (e instanceof UserError) return { ok: false, error: e.message };
    log.error("Hospital HMS sign-up failed.", { err: e });
    return { ok: false, error: "Something went wrong. Nothing was saved." };
  }
}
