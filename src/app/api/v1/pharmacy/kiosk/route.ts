import { kioskSearch } from "@/domain/pharmaflow/dashboard";
import { pfApi } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  return pfApi(req, (ctx) => kioskSearch(ctx, u.searchParams.get("pharmacyId") ?? "", u.searchParams.get("q") ?? ""));
}
