# Medoro HMIS — Multi-tenant architecture

## Model
`Tenant` (security boundary) → `HospitalOrganization` (1:1) → `Hospital` facilities → buildings, departments, wards, beds.
All HMS tables carry `tenantId`. A hospital group with several facilities is one tenant; two unrelated hospitals are two tenants.

## Deployment shapes
| Shape | Isolation |
|---|---|
| Shared database (Medoro cloud) | `tenantId` on every row; app-layer scoping; RLS (staged) |
| Dedicated database per hospital (cloud or on-prem) | separate PostgreSQL + storage; one tenant per database |

## Enforcement points (current)
| Layer | Mechanism | Status |
|---|---|---|
| Session → tenant | `requireHmsCtx` / `hmsApi` derive `tenantId` from the signed session only | Working |
| Services | queries filter by `ctx.tenantId`; `tenant-guard.ts` helpers (`assertSameTenant`, `scopedWhere`) | Partial adoption |
| Hostname | proxy strips client `x-medoro-hospital`; resolved hospital is a hint; `hostMatchesSession` for cross-check | Working (unit) |
| Database RLS | `ENABLE ROW LEVEL SECURITY` on HMS tables, **no policies, not forced**; owner connection bypasses | Missing (staged kit `src/server/rls.ts`) |
| Storage | `STORAGE_DIR` per deployment; object keys must be prefixed with tenantId | Partial |
| Cache | keys must include tenantId (`src/server/cache.ts` callers) | Needs validation |
| Exports | `assertExportIsolated` | Working (unit); adopt in export service |
| Logs/telemetry | `scrubTelemetry` before anything leaves | Working (unit) |

## Rules
1. Never take a tenant or hospital id from the client for scoping.
2. Cross-tenant reads return *not found*, not *forbidden*.
3. Every new HMS table: `tenantId`, index on (`tenantId`, …), RLS enabled, test proving tenant B cannot read tenant A.

## Tests
`src/domain/hms/platform/platform.test.ts` ("tenant isolation guards"); service-level cross-tenant tests in
`hms-enterprise-hardening.test.ts`. Per-route integration tests are a roadmap item.
