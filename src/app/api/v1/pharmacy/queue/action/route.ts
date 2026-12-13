import { queueAction } from "@/domain/pharmaflow/queue";
import { pfApi, readJson } from "../../../_lib";

export const dynamic = "force-dynamic";

/** Counter-level actions without a token: call_next / call_collection for a counter. */
export async function POST(req: Request) {
  const body = await readJson(req);
  return pfApi(req, (ctx) => queueAction(ctx, body), { mutate: true });
}
