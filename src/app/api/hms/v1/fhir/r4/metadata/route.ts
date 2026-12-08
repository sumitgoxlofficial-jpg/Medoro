export const dynamic = "force-static";

/**
 * FHIR R4 CapabilityStatement. Public by FHIR convention and contains no patient data.
 * It declares only what exists today: a consent-gated, authenticated patient bundle export — no resource-level
 * read/search interactions are claimed.
 */
export function GET() {
  const body = {
    resourceType: "CapabilityStatement",
    status: "active",
    date: "2026-12-08",
    kind: "instance",
    software: { name: "Medoro HMS" },
    fhirVersion: "4.0.1",
    format: ["json"],
    rest: [
      {
        mode: "server",
        documentation:
          "Authenticated (session) patient bundle export only. Requires an active data-sharing consent or an emergency break-glass grant; every export is written to the patient access log.",
        security: { cors: false, description: "Session cookie authentication; hospital-scoped RBAC + ABAC; rate limited per user." },
        resource: [],
        operation: [
          {
            name: "patient-bundle-export",
            definition: "https://medoro.in/fhir/OperationDefinition/patient-bundle-export",
          },
        ],
      },
    ],
    extension: [
      {
        url: "https://medoro.in/fhir/StructureDefinition/export-endpoint",
        valueString: "/api/hms/v1/fhir/r4/patient/{id}",
      },
      {
        url: "https://medoro.in/fhir/StructureDefinition/bundle-contents",
        valueString: "Patient, Encounter, Condition, MedicationRequest, DiagnosticReport, Observation (verified lab results)",
      },
    ],
  };
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/fhir+json; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
