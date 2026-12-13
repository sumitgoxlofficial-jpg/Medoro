# MEDORO PharmaFlow — documentation index

_Smart Hospital Pharmacy & Patient Flow Management. One Prescription. One Connected Journey._

PharmaFlow is the hospital-pharmacy module of Medoro HMIS. It connects the doctor's finalised e-prescription to the
pharmacy queue, lets the patient choose when to collect (now, later today, tomorrow, another day), prepares orders in
advance, bills and takes payment, dispenses with identity verification, deducts stock, and keeps the patient informed
by WhatsApp, SMS and a live tracking page. It runs inside Medoro HMIS (Mode B) or as a standalone pharmacy fed by an
external HMIS through connectors (Mode A), on Medoro cloud, a hospital's own cloud or on-premise.

| # | Document | What it covers |
| --- | --- | --- |
| 1 | [Repository audit & implementation plan](01_REPOSITORY_AUDIT_AND_PLAN.md) | What was reused, extended and built |
| 2 | [System architecture](02_ARCHITECTURE.md) | Modules, modes, request/worker flow, realtime, deployment models |
| 3 | [Database ERD & migrations](03_DATABASE_ERD.md) | Tables, relations, constraints, the migration |
| 4 | [API documentation](04_API.md) and [openapi.json](openapi.json) | Versioned REST API, auth, idempotency |
| 5 | [Event architecture](05_EVENTS.md) | Domain events, outbox, background jobs, retry rules |
| 6 | [Roles & permission matrix](06_ROLES_AND_PERMISSIONS.md) | Who can do what, enforced server-side |
| 7 | [UI/UX implementation](07_UI_UX.md) | Screens, routes, design direction, states |
| 8 | [Integration guide](08_INTEGRATION.md) | Medoro HMS, REST, FHIR R4, HL7 v2, CSV, failure handling |
| 9 | [Environment & configuration](09_ENVIRONMENT.md) | Environment variables, per-pharmacy settings |
| 10 | [Docker & production deployment](10_DEPLOYMENT.md) | Cloud, hospital-owned and on-premise deployment |
| 11 | [Hospital onboarding guide](11_HOSPITAL_ONBOARDING.md) | From tenant to first dispensed order |
| 12 | [Pharmacy staff user manual](12_STAFF_MANUAL.md) | Dashboard, counter console, kiosk, dispensing |
| 13 | [Administrator manual](13_ADMIN_MANUAL.md) | Counters, categories, slots, templates, payment policy |
| 14 | [Backup & recovery](14_BACKUP_AND_RECOVERY.md) | What to back up, restore, reconciliation |
| 15 | [Security checklist](15_SECURITY_CHECKLIST.md) | Tenant isolation, PHI, tokens, webhooks, DPDP |
| 16 | [Test report](16_TEST_REPORT.md) | Unit, integration and concurrency tests with results |
| 17 | [Troubleshooting](17_TROUBLESHOOTING.md) | Symptoms → causes → fixes |
| 18 | [Deployment readiness report](18_READINESS_REPORT.md) | Acceptance criteria: PASS / FAIL / NOT IMPLEMENTED |

Code lives in `src/domain/pharmaflow` (services), `src/app/api/v1` (API), `src/app/pharmacy` (screens),
`src/components/pharmaflow` (UI), `prisma/migrations/20270201000000_pharmaflow_core` (schema) and the tests in
`src/domain/pharmaflow/pharmaflow.test.ts` and `tests/integration/pharmaflow.test.ts`.
