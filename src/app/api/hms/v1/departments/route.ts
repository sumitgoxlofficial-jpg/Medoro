import { createBuilding, createDepartment, listDepartments } from "@/domain/hms/org/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const hospitalId = url.searchParams.get("hospitalId") ?? undefined;
  return hmsApi(req, (ctx) => listDepartments(ctx, hospitalId));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { kind?: string } | null;
  if (body?.kind === "building") {
    return hmsApi(req, (ctx) => createBuilding(ctx, body), { mutate: true, created: true });
  }
  return hmsApi(req, (ctx) => createDepartment(ctx, body), { mutate: true, created: true });
}
