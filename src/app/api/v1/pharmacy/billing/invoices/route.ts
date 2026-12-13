import { createInvoice } from "@/domain/pharmaflow/billing";
import { pfApi, readJson } from "../../../_lib";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await readJson(req);
  return pfApi(req, (ctx) => createInvoice(ctx, body), { mutate: true, created: true });
}
