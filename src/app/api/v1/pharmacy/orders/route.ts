import { dashboard } from "@/domain/pharmaflow/dashboard";
import { pfApi } from "../../_lib";

export const dynamic = "force-dynamic";

/** Pharmacy orders grouped by queue section with counts. Query: pharmacyId, q, departmentId, doctorId, priority, counterId, bookingType, from, to. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const g = (k: string) => u.searchParams.get(k) ?? undefined;
  return pfApi(req, (ctx) => dashboard(ctx, g("pharmacyId") ?? "", { q: g("q"), departmentId: g("departmentId"), doctorId: g("doctorId"), priority: g("priority") ? Number(g("priority")) : undefined, counterId: g("counterId"), bookingType: g("bookingType"), from: g("from"), to: g("to") }));
}
