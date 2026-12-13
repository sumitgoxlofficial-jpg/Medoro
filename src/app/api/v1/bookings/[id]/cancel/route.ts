import { staffCancelBooking } from "@/domain/pharmaflow/booking";
import { pfApi, readJson } from "../../../_lib";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await readJson(req)) as { reason?: string } | null;
  return pfApi(req, (ctx) => staffCancelBooking(ctx, id, body?.reason ?? ""), { mutate: true });
}
