import { getOrderDetail } from "@/domain/pharmaflow/workflow";
import { staffCancelOrder } from "@/domain/pharmaflow/booking";
import { pfApi, readJson } from "../../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pfApi(req, (ctx) => getOrderDetail(ctx, id));
}

/** Cancel an order: { reason }. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await readJson(req)) as { reason?: string } | null;
  return pfApi(req, (ctx) => staffCancelOrder(ctx, id, body?.reason ?? ""), { mutate: true });
}
