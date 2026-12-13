import { analytics } from "@/domain/pharmaflow/analytics";
import { pfApi } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const today = new Date().toISOString().slice(0, 10);
  const from = u.searchParams.get("from") ?? new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  return pfApi(req, (ctx) => analytics(ctx, u.searchParams.get("pharmacyId") ?? "", { from, to: u.searchParams.get("to") ?? today }));
}
