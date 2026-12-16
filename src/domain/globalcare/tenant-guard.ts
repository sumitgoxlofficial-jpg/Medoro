import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { GcRole } from "@prisma/client";
import { GC_ROLE_PERMS, type GcPermission } from "./types";

export class GcCrossTenantError extends Error {
  readonly status = 403;
  constructor(message = "Cross-tenant resource access denied") {
    super(message);
    this.name = "GcCrossTenantError";
  }
}

export class GcForbiddenError extends Error {
  readonly status = 403;
  constructor(message = "Insufficient role permissions for GlobalCare action") {
    super(message);
    this.name = "GcForbiddenError";
  }
}

export class GcValidationError extends Error {
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = "GcValidationError";
  }
}

export interface GcSessionContext {
  userId: string;
  tenantId: string;
  tenantSlug: string;
  role: GcRole;
  name: string;
  email: string;
  hospitalId?: string;
  agentId?: string;
  patientId?: string;
}

export function hasGcPermission(role: GcRole, permission: GcPermission): boolean {
  return GC_ROLE_PERMS[role]?.includes(permission) ?? false;
}

export function assertGcPermission(ctx: GcSessionContext, permission: GcPermission): void {
  if (!hasGcPermission(ctx.role, permission)) {
    throw new GcForbiddenError(`Role ${ctx.role} lacks required permission '${permission}'`);
  }
}

export function assertGcTenant(ctx: Pick<GcSessionContext, "tenantId">, recordTenantId: string, entity = "record"): void {
  if (ctx.tenantId !== recordTenantId) {
    throw new GcCrossTenantError(`Tenant mismatch on ${entity}: denied`);
  }
}

export function assertHospitalScope(
  ctx: GcSessionContext,
  targetHospitalId: string,
): void {
  if (ctx.role === "HOSPITAL_ADMIN" || ctx.role === "CLINICAL_REVIEWER") {
    if (!ctx.hospitalId || ctx.hospitalId !== targetHospitalId) {
      throw new GcForbiddenError("Hospital portal users may only access cases/quotes assigned to their hospital");
    }
  }
}

export function assertAgentScope(ctx: GcSessionContext, targetAgentId: string): void {
  if (ctx.role === "AGENT_PARTNER") {
    if (!ctx.agentId || ctx.agentId !== targetAgentId) {
      throw new GcForbiddenError("Agent partners may only access their own referrals and commission statements");
    }
  }
}

export function assertConsentGranted(granted: boolean, contextLabel = "hospital medical record distribution"): void {
  if (!granted) {
    throw new GcForbiddenError(`Explicit patient consent is required prior to ${contextLabel}`);
  }
}

export const GC_SESSION_COOKIE = "medoro_gc_session";

function sessionSecret(): string {
  return process.env.SESSION_SECRET ?? "medoro-dev-globalcare-secret-change-in-prod";
}

export function signGcSession(payload: GcSessionContext, ttlSeconds = 43200): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const data = Buffer.from(JSON.stringify({ ...payload, exp }), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", sessionSecret()).update(data).digest("base64url");
  return `${data}.${sig}`;
}

export function verifyGcSession(token: string | undefined | null): GcSessionContext | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac("sha256", sessionSecret()).update(data).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as GcSessionContext & { exp: number };
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!parsed.tenantId || !parsed.userId || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function readGcCookieSession(): Promise<GcSessionContext | null> {
  try {
    const store = await cookies();
    return verifyGcSession(store.get(GC_SESSION_COOKIE)?.value);
  } catch {
    return null;
  }
}

/** Generate short-lived HMAC-signed URL token for secure medical document download */
export function signDocumentAccess(tenantId: string, docId: string, ttlSeconds = 300): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${tenantId}:${docId}:${exp}`;
  const sig = crypto.createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
  return `${exp}.${sig}`;
}

export function verifyDocumentAccess(tenantId: string, docId: string, expStr: string, sig: string): boolean {
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = crypto.createHmac("sha256", sessionSecret()).update(`${tenantId}:${docId}:${exp}`).digest("base64url");
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
