import { staffBook } from "@/domain/pharmaflow/booking";
import { pfApi, readJson } from "../_lib";

export const dynamic = "force-dynamic";

/** Staff booking on a patient's behalf: { orderId, bookingType: now|scheduled|walk_in, slotId?, categoryId?, source? }. */
export async function POST(req: Request) {
  const body = await readJson(req);
  return pfApi(req, (ctx) => staffBook(ctx, body), { mutate: true, created: true });
}
