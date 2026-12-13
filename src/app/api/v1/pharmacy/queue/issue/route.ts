import { walkIn } from "@/domain/pharmaflow/booking";
import { pfApi, readJson } from "../../../_lib";

export const dynamic = "force-dynamic";

/** Walk-in token for a finalised prescription (helpdesk / kiosk): { pharmacyId, prescriptionId, categoryId?, note? }. */
export async function POST(req: Request) {
  const body = await readJson(req);
  return pfApi(req, (ctx) => walkIn(ctx, body), { mutate: true, created: true });
}
