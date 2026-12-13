import { prescriberFeedback } from "@/domain/pharmaflow/intake";
import { pfApi } from "../../_lib";

export const dynamic = "force-dynamic";

/** Dispensing feedback on the signed-in doctor's own prescriptions: ?hospitalId */
export async function GET(req: Request) {
  const u = new URL(req.url);
  return pfApi(req, (ctx) => prescriberFeedback(ctx, u.searchParams.get("hospitalId") ?? ""));
}
