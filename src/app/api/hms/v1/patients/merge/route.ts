import { listPatientMergeRequests, requestPatientMerge, reviewPatientMerge } from "@/domain/hms/patient/service";
import { hmsApi } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const status = new URL(req.url).searchParams.get("status") ?? undefined;
  return hmsApi(req, (ctx) => listPatientMergeRequests(ctx, status));
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => requestPatientMerge(ctx, body), { mutate: true, created: true });
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => reviewPatientMerge(ctx, body), { mutate: true });
}
