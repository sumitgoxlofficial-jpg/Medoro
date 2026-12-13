import { authorizeHms, authorizeHospitalScope, type HmsCtx } from "@/domain/hms/context";
import type { HmsPerm } from "@/domain/hms/permissions";
import { UserError } from "@/server/action";
import type { DbOrTx } from "@/server/db";
import { parseSettings, type PfSettings } from "./settings";

export type PharmacyRecord = {
  id: string;
  tenantId: string;
  hospitalId: string;
  branchId: string;
  code: string;
  name: string;
  timezone: string;
  active: boolean;
  settings: PfSettings;
  displayTokenHash: string | null;
};

/**
 * Loads a pharmacy of the caller's tenant and checks both the PharmaFlow permission and the hospital ABAC scope.
 * Every PharmaFlow service goes through here, so a user can never reach another hospital's pharmacy by id.
 */
export async function requirePharmacy(client: DbOrTx, ctx: HmsCtx, pharmacyId: string, perm: HmsPerm, opts: { write?: boolean; patientId?: string | null } = {}): Promise<PharmacyRecord> {
  authorizeHms(ctx, perm, { write: opts.write });
  const p = await client.pfPharmacy.findFirst({ where: { id: pharmacyId, tenantId: ctx.tenantId } });
  if (!p) throw new UserError("Pharmacy not found.");
  await authorizeHospitalScope(client, ctx, { perm, hospitalId: p.hospitalId, patientId: opts.patientId ?? null, write: opts.write });
  return toRecord(p);
}

export function toRecord(p: { id: string; tenantId: string; hospitalId: string; branchId: string; code: string; name: string; timezone: string; active: boolean; settings: unknown; displayTokenHash: string | null }): PharmacyRecord {
  return { id: p.id, tenantId: p.tenantId, hospitalId: p.hospitalId, branchId: p.branchId, code: p.code, name: p.name, timezone: p.timezone, active: p.active, settings: parseSettings(p.settings), displayTokenHash: p.displayTokenHash };
}

/** The pharmacies this user may see (all of the tenant's for org admins, else those of hospitals in scope). */
export async function visiblePharmacies(client: DbOrTx, ctx: HmsCtx): Promise<PharmacyRecord[]> {
  authorizeHms(ctx, "hms.pharmaflow.view");
  const isOrgAdmin = ctx.hmsPerms.has("hms.org.manage") || (ctx.realRole === "Owner" && ctx.role === "Owner");
  const scoped = isOrgAdmin
    ? null
    : (await client.userHospitalAccess.findMany({ where: { tenantId: ctx.tenantId, userId: ctx.userId, active: true }, select: { hospitalId: true } })).map((a) => a.hospitalId);
  const rows = await client.pfPharmacy.findMany({
    where: { tenantId: ctx.tenantId, ...(scoped ? { hospitalId: { in: scoped } } : {}) },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
  return rows.map(toRecord);
}

/** Loads a pharmacy by id without a user (background jobs, public endpoints that already proved a token). */
export async function loadPharmacy(client: DbOrTx, pharmacyId: string): Promise<PharmacyRecord> {
  const p = await client.pfPharmacy.findUnique({ where: { id: pharmacyId } });
  if (!p) throw new UserError("Pharmacy not found.");
  return toRecord(p);
}
