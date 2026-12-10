import type { DbOrTx, Tx } from "@/server/db";
import type { Ctx } from "@/server/context";
import { UserError } from "@/server/action";
import { db } from "@/server/db";
import {
  evaluateHospitalAbac,
  HmsForbiddenError,
  resolveHmsPerms,
  type AccessScopeRecord,
  type HmsPerm,
} from "./permissions";

export type HmsCtx = {
  tenantId: string;
  tenantName: string;
  userId: string;
  userName: string;
  realRole: string;
  role: string;
  hmsPerms: Set<HmsPerm>;
  readOnly?: boolean;
  ip?: string | null;
};

/** Converts an authenticated Medoro Ctx (or test context) into an HMS authorization context. */
export function toHmsCtx(
  ctx: Ctx,
  ip: string | null = null,
  extra?: { rawPerms?: readonly string[]; grants?: string[]; revokes?: string[] },
): HmsCtx {
  return {
    tenantId: ctx.tenantId,
    tenantName: ctx.tenantName,
    userId: ctx.userId,
    userName: ctx.userName,
    realRole: ctx.realRole,
    role: ctx.role,
    hmsPerms: resolveHmsPerms({
      realRole: ctx.realRole,
      role: ctx.role,
      rawPerms: extra?.rawPerms ?? ctx.perms,
      grants: extra?.grants,
      revokes: extra?.revokes,
    }),
    readOnly: ctx.readOnly,
    ip,
  };
}

export function authorizeHms(ctx: HmsCtx, perm: HmsPerm, opts: { write?: boolean } = {}) {
  if (opts.write && ctx.readOnly) {
    throw new HmsForbiddenError("read_only", "This is a read-only session (Medoro support or the live demo): changes are turned off.");
  }
  if (!ctx.hmsPerms.has(perm)) {
    throw new HmsForbiddenError(perm);
  }
}

export async function authorizeHospitalScope(
  client: DbOrTx,
  ctx: HmsCtx,
  params: { perm: HmsPerm; hospitalId: string; departmentId?: string | null; patientId?: string | null; write?: boolean },
) {
  authorizeHms(ctx, params.perm, { write: params.write });

  const isOrgAdmin = ctx.hmsPerms.has("hms.org.manage") || (ctx.realRole === "Owner" && ctx.role === "Owner");
  const accesses: AccessScopeRecord[] = isOrgAdmin
    ? []
    : await client.userHospitalAccess.findMany({
        where: { tenantId: ctx.tenantId, userId: ctx.userId, active: true },
        select: { hospitalId: true, scopeType: true, departmentIds: true, canBreakGlass: true, active: true },
      });

  // Also check active non-expired break-glass override if a patientId is given
  let activeBreakGlassId: string | null = null;
  if (!isOrgAdmin && params.patientId) {
    const bg = await client.breakGlassAccess.findFirst({
      where: {
        tenantId: ctx.tenantId,
        hospitalId: params.hospitalId,
        userId: ctx.userId,
        patientId: params.patientId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { grantedAt: "desc" },
      select: { id: true },
    });
    activeBreakGlassId = bg?.id ?? null;
  }

  const decision = evaluateHospitalAbac({
    isOrgAdmin,
    hospitalId: params.hospitalId,
    departmentId: params.departmentId,
    accesses,
    activeBreakGlassId,
  });

  if (!decision.allowed) {
    throw new HmsForbiddenError("abac_scope", decision.reason);
  }
  return decision;
}

export async function getOrgForTenant(client: DbOrTx, tenantId: string) {
  return client.hospitalOrganization.findUnique({ where: { tenantId } });
}

export async function requireOrgForTenant(client: DbOrTx, tenantId: string) {
  const org = await getOrgForTenant(client, tenantId);
  if (!org) throw new UserError("Hospital organization is not initialized for this tenant.");
  return org;
}

export type PatientAccessLogInput = {
  tenantId: string;
  hospitalId: string;
  patientId: string;
  userId: string;
  userName: string;
  accessType: "view" | "search" | "register" | "edit" | "export" | "print" | "merge" | "break_glass" | "dispense" | "ai_assist";
  resource: string;
  resourceId?: string | null;
  breakGlassId?: string | null;
  reason?: string | null;
  ip?: string | null;
};

/** Writes an immutable patient record access log row (append-only enforced by Postgres trigger). */
export async function logPatientAccess(tx: Tx | typeof db, input: PatientAccessLogInput) {
  return tx.patientRecordAccessLog.create({
    data: {
      tenantId: input.tenantId,
      hospitalId: input.hospitalId,
      patientId: input.patientId,
      userId: input.userId,
      userName: input.userName,
      accessType: input.accessType,
      resource: input.resource,
      resourceId: input.resourceId ?? null,
      breakGlassId: input.breakGlassId ?? null,
      reason: input.reason ?? null,
      ip: input.ip ?? null,
    },
  });
}
