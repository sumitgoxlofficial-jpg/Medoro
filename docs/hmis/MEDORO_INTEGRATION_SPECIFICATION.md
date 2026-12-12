# Medoro HMIS — Integration specification

No integration below is claimed as certified or officially approved.

| Integration | Code | Status | Needs |
|---|---|---|---|
| FHIR R4 (read export: Patient, Encounter, Observation, DiagnosticReport, MedicationRequest) | `src/domain/hms/fhir`, `/api/hms/v1/fhir/r4/patient/[id]` | Partial (unit-tested mapping) | write APIs, conformance testing |
| Terminology (ICD-10, LOINC, SNOMED CT subset) | `src/domain/hms/terminology.ts` | Partial | licensed SNOMED CT India release for full use |
| HL7 v2 / ASTM analyzers | `src/domain/hms/lis` analyzer adapter, `agent/` edge | Partial — parsing tested | MLLP/serial on real analyzer (Needs validation) |
| DICOM / PACS | viewer link `/hms/clinical-ops/pacs/[studyId]`, MinIO store | Partial | hospital PACS (e.g. Orthanc) DICOMweb endpoint; no PACS server shipped |
| ABDM / ABHA (M1–M3) | fields on Patient/DoctorProfile | Missing (blocked) | NHA sandbox client id/secret, then production approval; sandbox & production configs kept separate |
| SMS / Email / WhatsApp | HMS notification outbox (`src/domain/hms/notifications.ts`); pharmacy Meta Cloud API (`src/domain/comms/`) | HMS outbox dispatches email and SMS only when providers are configured. HMS has no WhatsApp adapter, WhatsApp appointment booking, or WhatsApp report delivery. The official Meta WhatsApp Business Platform implementation is for pharmacy messaging and is not wired to HMS. No live Meta credentials have been tested. | provider accounts, DLT templates; a separately designed and validated HMS integration would be needed |
| Payments | Razorpay webhook (HMAC verified) | Partial | merchant account |
| Insurance / TPA | claim records | Partial | insurer/TPA portal APIs or NHCX |
| Accounting | Tally XML export (pharmacy) | Partial for HMS | ledger map for hospital revenue heads |
| Barcode / label printers | Code128/EAN SVG, sample labels `/hms/lis/labels/[sampleId]` | Working (print via browser) | |
| Existing HMIS | [Data migration](MEDORO_DATA_MIGRATION_GUIDE.md) | Partial | |

## Edge gateway (`agent/`)
Runs inside the hospital network, connects devices (analyzers, printers) to the local HMIS over HTTPS with a device token, and
queues locally when the server is unreachable. Never connects devices directly to Medoro cloud.

## Outbound rule
Every adapter that sends data off the hospital network must call `decideFlow(cfg, flow)` first and log the decision.
