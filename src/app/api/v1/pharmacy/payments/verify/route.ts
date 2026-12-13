import { confirmPatientPayment } from "@/domain/pharmaflow/billing";
import { publicApi, readJson } from "../../../_lib";

export const dynamic = "force-dynamic";

/** Server-side verification of a gateway checkout: { trackingToken, orderId, paymentId, signature }. */
export async function POST(req: Request) {
  const body = (await readJson(req)) as { trackingToken?: string } | null;
  return publicApi(req, "pfBook", () => confirmPatientPayment(String(body?.trackingToken ?? ""), body), { mutate: true });
}
