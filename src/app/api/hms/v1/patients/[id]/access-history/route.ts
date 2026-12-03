import { listPatientAccessHistory } from "@/domain/hms/patient/service";
import { hmsApi } from "../../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return hmsApi(req, (ctx) => listPatientAccessHistory(ctx, id));
}
