import { db } from "@/server/db";
import { bookingOptions, slotsFor } from "@/domain/pharmaflow/booking";
import { requirePharmacy } from "@/domain/pharmaflow/context";
import { slotQuerySchema } from "@/domain/pharmaflow/contracts";
import { pfApi } from "../../_lib";

export const dynamic = "force-dynamic";

/** Available collection slots: ?pharmacyId&date=YYYY-MM-DD, or ?pharmacyId alone for every option (now / today / tomorrow …). */
export async function GET(req: Request) {
  const u = new URL(req.url);
  return pfApi(req, async (ctx) => {
    const pharmacyId = u.searchParams.get("pharmacyId") ?? "";
    const p = await requirePharmacy(db, ctx, pharmacyId, "hms.pharmaflow.view");
    const date = u.searchParams.get("date");
    if (!date) return bookingOptions(db, p);
    const q = slotQuerySchema.parse({ pharmacyId, date });
    return slotsFor(db, p, q.date);
  });
}
