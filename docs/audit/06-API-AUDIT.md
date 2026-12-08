# 06 — API Audit

## Surface

34 route files under `src/app/api/hms/v1/**` (+1 public: `/api/public/hospital/preregistration`). Methods per route were enumerated mechanically; all 34 delegate to `hmsApi()` in `src/app/api/hms/v1/_lib.ts`.

## Verified controls (code review + tests)

| Control | Where | Result |
|---|---|---|
| Authentication → 401 | `hmsApi` → `getHmsCtx()` | present on all 34 |
| CSRF / origin check on mutations | `hmsApi(..., {mutate:true})` → `rejectCrossSite` | present when `mutate` flag set; **flag is set per route by hand** — a mutating handler without it would silently skip CSRF |
| Support/read-only block | `ctx.readOnly` | present |
| Authorization | each service fn calls `authorizeHms` / `authorizeHospitalScope`. Heuristic scan of 142 exported ctx-taking functions: **139 call an authorizer; 3 are the context resolvers themselves** | Pass (heuristic) |
| Error mapping | Zod→400, `UserError`→400, forbidden→403, other→500 w/o detail | good (no stack leakage) |
| `Cache-Control: no-store` on PHI responses | `NO_STORE` | present |
| Rate limiting | public route only (`enforce("preReg"…)`); authenticated HMS routes **not** rate limited | Gap (see S-07) |

## Findings

| ID | Sev | Finding | Status |
|---|---|---|---|
| API-1 | P0 | Four id-addressed mutations accepted foreign-tenant ids (see `01`) | **Fixed**, regression-tested |
| API-2 | Med | `emergency` route exposes only `POST`; no list/board `GET` | Open |
| API-3 | Med | `lis/analyzer/ingest` is an authenticated session API. Real analyzers/agents need a machine credential with scoped permission, replay protection and idempotency key | Open; hardware NOT RUN |
| API-4 | Low | `mutate: true` must be remembered per handler | Open: make mutation default for non-GET |
| API-5 | Med | No OpenAPI document; contracts live only in Zod schemas (`*/contracts.ts`) | Open (generate from Zod) |
| API-6 | Info | `GET /fhir/r4/patient/:id` is read-only, writes an access log via `logPatientAccess` | Pass |
