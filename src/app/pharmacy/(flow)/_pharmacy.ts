import "server-only";
import type { HmsCtx } from "@/domain/hms/context";
import { visiblePharmacies, type PharmacyRecord } from "@/domain/pharmaflow/context";
import { db } from "@/server/db";

/** The pharmacy a staff screen works on: the ?pharmacyId query, else the first active one visible to the user. */
export async function pickPharmacy(ctx: HmsCtx, pharmacyId?: string): Promise<{ pharmacies: PharmacyRecord[]; pharmacy: PharmacyRecord | null }> {
  const pharmacies = await visiblePharmacies(db, ctx);
  const pharmacy = (pharmacyId ? pharmacies.find((p) => p.id === pharmacyId) : undefined) ?? pharmacies.find((p) => p.active) ?? pharmacies[0] ?? null;
  return { pharmacies, pharmacy };
}
