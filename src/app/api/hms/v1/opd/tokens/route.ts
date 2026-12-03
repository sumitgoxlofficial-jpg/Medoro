import { updateQueueTokenStatus } from "@/domain/hms/opd/service";
import { hmsApi } from "../../_lib";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => updateQueueTokenStatus(ctx, body), { mutate: true });
}
