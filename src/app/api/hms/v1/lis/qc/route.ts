import { recordLabQcRun } from "@/domain/hms/lis/service";
import { hmsApi } from "../../_lib";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => recordLabQcRun(ctx, body), { mutate: true, created: true });
}
