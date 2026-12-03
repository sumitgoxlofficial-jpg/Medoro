import { upsertDoctorSchedule } from "@/domain/hms/doctor/service";
import { hmsApi } from "../../_lib";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => upsertDoctorSchedule(ctx, body), { mutate: true });
}
