# Medoro HMIS — API specification

Base: `/api/hms/v1`. JSON over HTTPS. Implementation wrapper: `src/app/api/hms/v1/_lib.ts` (`hmsApi`).

## Conventions
| Concern | Behaviour |
|---|---|
| Auth | Session cookie (HttpOnly). No session → `401 {"error":"Authentication required."}` |
| Tenant | Always the session's tenant. No tenant/hospital id in requests is trusted for scoping |
| Authorisation | `authorizeHms(ctx, "<perm>")` per handler → `403` on failure ([RBAC](MEDORO_RBAC_PERMISSION_MATRIX.md)) |
| CSRF | Mutations (`mutate: true`) reject cross-site requests (`src/server/csrf.ts`) |
| Support access | Read-only sessions get `403` on mutations |
| Rate limit | Per-user `hmsApi` bucket (+ route bucket) → `429` |
| Success | `200/201 {"data": …}`, `Cache-Control: no-store`, bigint serialised as string |
| Errors | `400` validation (Zod issues), `404` not found / other tenant, `409` conflict |
| Idempotency | Booking, payment and dispense commits use idempotency keys or row locks in their services |
| FHIR | `GET /fhir/r4/patient/{id}` returns a FHIR R4 `Bundle` (read-only export) |

## Platform diagnostics (new)
`GET /api/hms/v1/platform` — permission `hms.org.manage`.
```json
{ "data": {
  "licence": { "status": "valid|grace|expired|missing|invalid", "hospitalCode": "EXH", "validUntil": "2027-12-31",
               "daysLeft": 386, "notice": null,
               "capabilities": { "clinicalOperations": true, "staffLogin": true, "dataExport": true,
                                 "softwareUpdates": true, "adminBanner": false } },
  "domains": [{ "hospital": "EXH", "host": "hmis.examplehospital.in", "portal": "hmis", "basePath": null }],
  "domainError": null,
  "flows": [{ "flow": "telemetry.health", "allowed": false, "reason": "Flow telemetry.health is not enabled for this deployment." }],
  "flowError": null, "basePath": null } }
```

## Route handlers

| Path | Methods |
|---|---|
| `/api/hms/v1/ai` | GET POST |
| `/api/hms/v1/billing` | GET POST |
| `/api/hms/v1/break-glass` | GET POST PATCH |
| `/api/hms/v1/clinical-ops` | GET POST |
| `/api/hms/v1/command-centre` | GET |
| `/api/hms/v1/departments` | GET POST |
| `/api/hms/v1/doctors` | GET POST PATCH |
| `/api/hms/v1/doctors/schedules` | POST |
| `/api/hms/v1/emergency` | GET POST |
| `/api/hms/v1/encounters/[id]` | GET POST |
| `/api/hms/v1/encounters` | GET POST |
| `/api/hms/v1/fhir/r4/metadata` | GET |
| `/api/hms/v1/fhir/r4/patient/[id]` | GET |
| `/api/hms/v1/hospitals` | GET POST PATCH |
| `/api/hms/v1/ipd` | GET POST |
| `/api/hms/v1/lis/analyzer/ingest` | POST |
| `/api/hms/v1/lis/qc` | POST |
| `/api/hms/v1/lis/results` | POST PATCH |
| `/api/hms/v1/lis` | GET POST |
| `/api/hms/v1/lis/samples` | POST PATCH |
| `/api/hms/v1/nursing` | POST |
| `/api/hms/v1/opd/appointments` | GET POST PATCH |
| `/api/hms/v1/opd/tokens` | PATCH |
| `/api/hms/v1/operations` | GET POST |
| `/api/hms/v1/org` | GET POST |
| `/api/hms/v1/patients/[id]/access-history` | GET |
| `/api/hms/v1/patients/[id]/documents` | GET POST |
| `/api/hms/v1/patients/[id]` | GET PATCH POST |
| `/api/hms/v1/patients/merge` | GET POST PATCH |
| `/api/hms/v1/patients` | GET POST |
| `/api/hms/v1/pharmacy/dispense` | POST |
| `/api/hms/v1/pharmacy` | GET POST |
| `/api/hms/v1/platform` | GET |
| `/api/hms/v1/sync` | GET POST |
| `/api/hms/v1/terminology` | GET |
| `/api/public/hospital/preregistration` (public, rate-limited) | GET POST |

Request/response schemas for each route are the Zod contracts in `src/domain/hms/*/contracts.ts`; they are the source of truth.
