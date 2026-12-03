import { requireCtx } from "@/server/context";
import { dispenseHospitalPrescription } from "@/domain/hms/pharmacy/service";
import { hmsApi } from "../../_lib";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(
    req,
    async (hmsCtx) => {
      const pharmacyCtx = await requireCtx();
      return dispenseHospitalPrescription(hmsCtx, pharmacyCtx, body);
    },
    { mutate: true, created: true },
  );
}
