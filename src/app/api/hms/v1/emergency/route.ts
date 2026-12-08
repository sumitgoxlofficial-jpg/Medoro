import { listEmergencyBoard, registerEmergencyVisit } from "@/domain/hms/ipd/service";
import { UserError } from "@/server/action";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

/** GET /api/hms/v1/emergency?hospitalId=…[&includeClosed=1] — live ER board. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return hmsApi(req, (ctx) => {
    const hospitalId = q.get("hospitalId");
    if (!hospitalId) throw new UserError("hospitalId is required.");
    return listEmergencyBoard(ctx, hospitalId, { includeClosed: q.get("includeClosed") === "1" });
  });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => registerEmergencyVisit(ctx, body), { mutate: true, created: true });
}
