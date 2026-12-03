import { createClinicalDoctor, listClinicalDoctors, updateClinicalDoctor } from "@/domain/hms/doctor/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  return hmsApi(req, (ctx) =>
    listClinicalDoctors(ctx, {
      hospitalId: url.searchParams.get("hospitalId") ?? undefined,
      departmentId: url.searchParams.get("departmentId") ?? undefined,
      q: url.searchParams.get("q") ?? undefined,
    }),
  );
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => createClinicalDoctor(ctx, body), { mutate: true, created: true });
}

export async function PATCH(req: Request) {
  const body = (await req.json().catch(() => null)) as { id?: string } | null;
  return hmsApi(req, (ctx) => updateClinicalDoctor(ctx, String(body?.id ?? ""), body), { mutate: true });
}
