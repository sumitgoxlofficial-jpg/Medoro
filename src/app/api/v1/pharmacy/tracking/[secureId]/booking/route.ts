import { patientBook, patientBookingView, patientCancel, patientReschedule } from "@/domain/pharmaflow/booking";
import { publicApi, readJson } from "../../../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ secureId: string }> }) {
  const { secureId } = await params;
  return publicApi(req, "pfTrack", () => patientBookingView(secureId));
}
/** Book: { bookingType: now|scheduled, slotId?, phoneLast4? } */
export async function POST(req: Request, { params }: { params: Promise<{ secureId: string }> }) {
  const { secureId } = await params;
  const body = await readJson(req);
  return publicApi(req, "pfBook", () => patientBook(secureId, body), { mutate: true, status: 201 });
}
/** Reschedule: { bookingId, bookingType, slotId?, phoneLast4?, reason? } */
export async function PATCH(req: Request, { params }: { params: Promise<{ secureId: string }> }) {
  const { secureId } = await params;
  const body = await readJson(req);
  return publicApi(req, "pfBook", () => patientReschedule(secureId, body), { mutate: true });
}
/** Cancel: { bookingId, phoneLast4?, reason? } */
export async function DELETE(req: Request, { params }: { params: Promise<{ secureId: string }> }) {
  const { secureId } = await params;
  const body = await readJson(req);
  return publicApi(req, "pfBook", () => patientCancel(secureId, body), { mutate: true });
}
