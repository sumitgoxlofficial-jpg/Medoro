import { confirmPatientPayment, createPatientPaymentOrder } from "@/domain/pharmaflow/billing";
import { publicApi, readJson } from "../../../../_lib";

export const dynamic = "force-dynamic";

/** Creates a Razorpay order for the patient's outstanding bill. */
export async function POST(req: Request, { params }: { params: Promise<{ secureId: string }> }) {
  const { secureId } = await params;
  return publicApi(req, "pfBook", () => createPatientPaymentOrder(secureId), { mutate: true, status: 201 });
}
/** Verifies the checkout result server-side: { orderId, paymentId, signature }. */
export async function PUT(req: Request, { params }: { params: Promise<{ secureId: string }> }) {
  const { secureId } = await params;
  const body = await readJson(req);
  return publicApi(req, "pfBook", () => confirmPatientPayment(secureId, body), { mutate: true });
}
