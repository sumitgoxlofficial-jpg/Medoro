import { listDoctorDeskEncounters, openEncounter } from "@/domain/hms/encounter/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  return hmsApi(req, (ctx) =>
    listDoctorDeskEncounters(ctx, {
      hospitalId: url.searchParams.get("hospitalId") ?? undefined,
      doctorId: url.searchParams.get("doctorId") ?? undefined,
    }),
  );
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => openEncounter(ctx, body), { mutate: true, created: true });
}
