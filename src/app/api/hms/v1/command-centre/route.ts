import { getCommandCentreMetrics } from "@/domain/hms/command/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  return hmsApi(req, (ctx) =>
    getCommandCentreMetrics(ctx, {
      hospitalId: sp.get("hospitalId") ?? undefined,
      departmentId: sp.get("departmentId") ?? undefined,
      fromDate: sp.get("fromDate") ?? undefined,
      toDate: sp.get("toDate") ?? undefined,
    }),
  );
}
