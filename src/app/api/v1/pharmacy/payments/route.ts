import { approveCredit, paymentReconciliation, recordPayment, refundPayment } from "@/domain/pharmaflow/billing";
import { pfApi, readJson } from "../../_lib";

export const dynamic = "force-dynamic";

/** ?pharmacyId&date=YYYY-MM-DD → payments of the day for reconciliation. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  return pfApi(req, (ctx) => paymentReconciliation(ctx, u.searchParams.get("pharmacyId") ?? "", u.searchParams.get("date") ?? new Date().toISOString().slice(0, 10)));
}
/** { kind?: payment|credit|refund, orderId, ... } */
export async function POST(req: Request) {
  const body = (await readJson(req)) as Record<string, unknown> | null;
  return pfApi(req, (ctx) => (body?.kind === "credit" ? approveCredit(ctx, body) : body?.kind === "refund" ? refundPayment(ctx, body) : recordPayment(ctx, body)), { mutate: true, created: true });
}
