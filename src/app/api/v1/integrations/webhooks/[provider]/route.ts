import { ingestExternalPrescription } from "@/domain/pharmaflow/intake";
import { fhirBundleToPrescription, hl7ToPrescription } from "@/domain/pharmaflow/fhir";
import { UserError } from "@/server/action";
import { connectorApi, readJson } from "../../../_lib";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Inbound HMIS webhooks by provider format: "fhir" (R4 Bundle), "hl7" (v2 ER7 text), "rest" (PharmaFlow JSON).
 * Authenticated with the connector API key; idempotent on the message id.
 */
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  return connectorApi(req, async (connection) => {
    switch (provider) {
      case "hl7": return ingestExternalPrescription(connection, hl7ToPrescription(await req.text()));
      case "fhir": return ingestExternalPrescription(connection, fhirBundleToPrescription(await readJson(req)));
      case "rest": return ingestExternalPrescription(connection, await readJson(req));
      default: throw new UserError(`Unknown provider "${provider}". Use fhir, hl7 or rest.`);
    }
  }, 201);
}
