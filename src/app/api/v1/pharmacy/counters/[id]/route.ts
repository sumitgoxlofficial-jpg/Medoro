import { counterConsole } from "@/domain/pharmaflow/dashboard";
import { pfApi } from "../../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pfApi(req, (ctx) => counterConsole(ctx, id));
}
