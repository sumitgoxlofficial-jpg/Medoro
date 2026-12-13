import { trackingView } from "@/domain/pharmaflow/tracking";
import { publicApi } from "../../../_lib";

export const dynamic = "force-dynamic";

/** Patient live tracking. The secure id is the only credential; the response holds no UHID, phone or address. */
export async function GET(req: Request, { params }: { params: Promise<{ secureId: string }> }) {
  const { secureId } = await params;
  return publicApi(req, "pfTrack", () => trackingView(secureId));
}
