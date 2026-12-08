# 11 — Interoperability Report

| Standard | Present in repo (verified by code) | Live / conformance-tested? |
|---|---|---|
| FHIR R4 | `GET /api/hms/v1/fhir/r4/patient/:id` returns a Bundle with `Patient`, `Encounter`, `Condition`, `Observation`, `DiagnosticReport`, `MedicationRequest`. ABAC-authorised and access-logged | **No** conformance/validator run; no CapabilityStatement; read-only; no search params |
| Missing FHIR resources | Practitioner, Organization, ServiceRequest, Procedure, ImagingStudy, AllergyIntolerance, DocumentReference, Appointment | — |
| FHIR auth | session-cookie only; no OAuth2/SMART, no consent gate found (`07` S-10) | — |
| ICD-10 / LOINC / SNOMED | curated lookup in `terminology.ts` served by `/api/hms/v1/terminology` (E2E: 200 for ICD-10) | Curated subset only. **SNOMED CT / LOINC full-content use needs correct licensing**; not verified |
| HL7 v2 / ASTM (lab) | `lis/analyzer-adapter.ts` parser + `/lis/analyzer/ingest` | **Synthetic messages only.** Hardware not available. Not live |
| DICOM / DICOMweb / PACS | viewer link page for a study | **No DICOM server or DICOMweb client in repo.** Not live |
| ABDM / ABHA | ABHA number stored as a string, used for duplicate scoring | **Not live.** Requires NHA credentials, sandbox registration and conformance tests |
| OpenAPI | none | generate from Zod contracts |
| Outbox | `HmsOutboxEvent` + `outbox.ts` + cron drain | retry/dead-letter behaviour not load-tested |

**Statement:** no ABDM, analyzer or PACS integration is live or certified. The gateway properties requested (consent checks, mapping, retry, idempotency, monitoring) are only partly present: authorisation + access logging + outbox exist; consent check, idempotency keys and integration monitoring are not evidenced.
