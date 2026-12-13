import { queueAction } from "@/domain/pharmaflow/queue";
import { pfApi, readJson } from "../../../../_lib";

export const dynamic = "force-dynamic";

/** Token actions: { pharmacyId, action: recall|arrived|skip|requeue|cancel|reassign, targetCounterId?, note?, expectedVersion? }. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await readJson(req)) as Record<string, unknown> | null;
  return pfApi(req, (ctx) => queueAction(ctx, { ...body, tokenId: id }), { mutate: true });
}
