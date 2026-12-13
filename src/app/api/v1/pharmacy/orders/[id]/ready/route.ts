import { completePreparation } from "@/domain/pharmaflow/workflow";
import { pfApi, readJson } from "../../../../_lib";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await readJson(req)) as Record<string, unknown> | null;
  return pfApi(req, (ctx) => completePreparation(ctx, { ...body, orderId: id }), { mutate: true });
}
