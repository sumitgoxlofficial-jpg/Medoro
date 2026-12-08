import { exportPatientFhirR4Bundle } from "@/domain/hms/fhir/service";
import { hmsApi } from "../../../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return hmsApi(req, (ctx) => exportPatientFhirR4Bundle(ctx, id), { bucket: "hmsExport" });
}
