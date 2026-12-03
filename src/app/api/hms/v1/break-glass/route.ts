import { listBreakGlassEvents, requestBreakGlassAccess, reviewBreakGlassAccess } from "@/domain/hms/org/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const onlyPending = url.searchParams.get("pending") === "1";
  return hmsApi(req, (ctx) => listBreakGlassEvents(ctx, { onlyPendingReview: onlyPending }));
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => requestBreakGlassAccess(ctx, body), { mutate: true, created: true });
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => reviewBreakGlassAccess(ctx, body), { mutate: true });
}
