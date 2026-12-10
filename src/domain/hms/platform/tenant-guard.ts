/**
 * Tenant-isolation guards shared by HMIS services.
 *
 * The authenticated context's tenantId is the only source of truth. IDs or hospital codes that
 * arrive in a request body, query, header or hostname are checked against it and never used to
 * choose the tenant. A mismatch returns "not found" to the caller (no existence oracle) and is
 * reported to the audit trail by the caller.
 */

export class CrossTenantError extends Error {
  readonly code = "NOT_FOUND";
  constructor(readonly attemptedTenantId: string | null, readonly entity: string) {
    super(`${entity} not found`);
    this.name = "CrossTenantError";
  }
}

export type TenantScoped = { tenantId: string };

/** Throws CrossTenantError if `row` is missing or belongs to another tenant. */
export function assertSameTenant<T extends TenantScoped>(ctx: { tenantId: string }, row: T | null | undefined, entity: string): T {
  if (!row || row.tenantId !== ctx.tenantId) throw new CrossTenantError(row?.tenantId ?? null, entity);
  return row;
}

/** Filters a list to the caller's tenant (defence in depth for joins / raw SQL results). */
export function onlyOwnTenant<T extends TenantScoped>(ctx: { tenantId: string }, rows: T[]): T[] {
  return rows.filter((r) => r.tenantId === ctx.tenantId);
}

/**
 * Adds the caller's tenant to a Prisma `where`. If the client supplied a tenantId it must equal
 * the session's, otherwise the query is forced to match nothing.
 */
export function scopedWhere<W extends Record<string, unknown>>(ctx: { tenantId: string }, where: W): W & { tenantId: string } {
  const supplied = (where as { tenantId?: unknown }).tenantId;
  if (supplied !== undefined && supplied !== ctx.tenantId) {
    return { ...where, tenantId: "__cross_tenant_denied__" } as W & { tenantId: string };
  }
  return { ...where, tenantId: ctx.tenantId };
}

/** A hostname-resolved hospital code must belong to the signed-in tenant's organisation. */
export function hostMatchesSession(resolvedHospital: string | null, sessionHospitalCodes: readonly string[]): boolean {
  if (!resolvedHospital) return true; // default Medoro host; nothing to cross-check
  return sessionHospitalCodes.map((c) => c.toUpperCase()).includes(resolvedHospital.toUpperCase());
}

/** Export rows must all be from the exporting tenant; anything else aborts the export. */
export function assertExportIsolated(ctx: { tenantId: string }, rows: TenantScoped[]): void {
  const foreign = rows.find((r) => r.tenantId !== ctx.tenantId);
  if (foreign) throw new CrossTenantError(foreign.tenantId, "export row");
}
