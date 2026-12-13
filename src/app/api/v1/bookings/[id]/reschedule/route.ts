import { staffReschedule } from "@/domain/pharmaflow/booking";
import { pfApi, readJson } from "../../../_lib";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await readJson(req)) as Record<string, unknown> | null;
  return pfApi(req, (ctx) => staffReschedule(ctx, { ...body, bookingId: id }), { mutate: true });
}
