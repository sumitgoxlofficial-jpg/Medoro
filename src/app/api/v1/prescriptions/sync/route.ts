import { ingestExternalPrescription } from "@/domain/pharmaflow/intake";
import { fhirBundleToPrescription, hl7ToPrescription } from "@/domain/pharmaflow/fhir";
import { connectorApi, readJson } from "../../_lib";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * External HMIS → PharmaFlow prescription sync. Accepts the REST prescription shape, a FHIR R4 Bundle
 * (resourceType "Bundle") or an HL7 v2 message (Content-Type text/plain or x-application/hl7-v2+er7). Idempotent on
 * externalId (+ version); the connector's API key goes in x-api-key or Authorization: Bearer.
 */
export async function POST(req: Request) {
  const ct = req.headers.get("content-type") ?? "";
  return connectorApi(req, async (connection) => {
    if (ct.includes("hl7") || ct.startsWith("text/plain")) return ingestExternalPrescription(connection, hl7ToPrescription(await req.text()));
    const body = await readJson(req);
    const payload = body && typeof body === "object" && (body as { resourceType?: string }).resourceType === "Bundle" ? fhirBundleToPrescription(body) : body;
    return ingestExternalPrescription(connection, payload);
  }, 201);
}
