import { acknowledgeCriticalAlert, enterLabResults, verifyAndReleaseLabResult } from "@/domain/hms/lis/service";
import { hmsApi } from "../../_lib";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => enterLabResults(ctx, body), { mutate: true, created: true });
}

export async function PATCH(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.kind === "ack_alert") {
    return hmsApi(req, (ctx) => acknowledgeCriticalAlert(ctx, body), { mutate: true });
  }
  return hmsApi(req, (ctx) => verifyAndReleaseLabResult(ctx, body), { mutate: true });
}
