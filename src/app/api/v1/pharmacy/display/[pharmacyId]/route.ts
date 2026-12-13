import { displayBoard } from "@/domain/pharmaflow/dashboard";
import { getHmsCtx, publicApi } from "../../../_lib";

export const dynamic = "force-dynamic";

/** Waiting-area board data: tokens and counters only. Needs a staff session or ?key=<display key>. */
export async function GET(req: Request, { params }: { params: Promise<{ pharmacyId: string }> }) {
  const { pharmacyId } = await params;
  const key = new URL(req.url).searchParams.get("key");
  return publicApi(req, "pfDisplay", async () => displayBoard(pharmacyId, { ctx: await getHmsCtx(), key }));
}
