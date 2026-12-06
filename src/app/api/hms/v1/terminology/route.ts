import { searchClinicalTerminology, type TerminologySystem } from "@/domain/hms/terminology";
import { authorizeHms } from "@/domain/hms/context";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const q = sp.get("q") ?? "";
  const sys = sp.get("system") as TerminologySystem | "all" | null;
  const limit = sp.get("limit") ? Number(sp.get("limit")) : 25;

  return hmsApi(req, async (ctx) => {
    authorizeHms(ctx, "hms.patient.view");
    return {
      system: sys ?? "all",
      query: q,
      terms: searchClinicalTerminology(q, sys ?? "all", limit),
    };
  });
}
