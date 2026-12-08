# 02 — Repository Inventory

Source: `git ls-files` (2,567 tracked files at `ba8dba1`) and directory inspection. Classification labels follow the master prompt.

## Top-level components

| Path | What it is | Notes |
|---|---|---|
| `src/app` (617 files) | Next.js App Router: pharmacy app (`/app`), distribution (`/dist`), chemist portal, staff control plane (`/staff`), HMS (`/hms`), public hospital pages (`/hospital`), marketing/SEO pages, API routes | HMS is a product line inside one deployable |
| `src/domain` (269 files) | Business logic by domain; `hms/` is the hospital domain | modular monolith — appropriate, keep |
| `src/server` | Auth (Argon2id, sessions, TOTP), CSRF, rate limit, audit hash-chain, vault encryption, cache, cron, RLS tooling | shared by all products |
| `prisma/` | `schema.prisma` (332 models), 117 migrations | additive migrations for HMS |
| `tests/integration` (127 files) | Vitest against real Postgres | 5 HMS files + 1 added here |
| `e2e/` | Playwright; HMS spec is `50-hms.spec.ts` | see `09` |
| `tests/load` | `hms-1000-bed-k6.js`, `sale-commit.load.ts` | see `10` |
| `ai-service/`, `voice-engine/` | Python AI/voice services | not HMS-specific |
| `agent/` | .NET edge/device agent | lab-device bridge (hardware not available here) |
| `desktop/` | Tauri shell | not audited |
| `mobile/medoro_hms_app` | Flutter scaffold, 334 lines total | **PARTIAL (scaffold only)** |
| `infra/`, `deploy/`, `Dockerfile`, `docker-compose.yml`, `render.yaml`, `vercel.json` | deployment | see `12` |
| `.github/workflows` | ci, codeql, agent, desktop, uptime, ai deploys | CI runs Postgres 16 + migrate + vitest + playwright |

## HMS domain submodules (`src/domain/hms`, non-test LOC)

org 983 · patient 1,247 · lis 978 · ipd 837 · billing 792 · pharmacy 797 · encounter 706 · clinical-ops 652 · opd 622 · operations 511 · preregistration 389 · doctor 296 · sync 277 · command 258 · ai 242 · fhir 180 · plus `permissions.ts`, `outbox.ts`, `notifications.ts`, `terminology.ts`.

## HMS pages (`src/app/hms`)

admin, patients(+[id]), doctors, doctor-desk(+[encounterId]), opd(+display, print), ipd, lis(+report, labels), pharmacy, billing(+print), clinical-ops(+pacs/[studyId]), services, command-centre, portal/doctor, portal/patient. Public: `/hospital`, `/hospital/preregistration`.

## HMS API surface (`src/app/api/hms/v1`)

34 `route.ts` files. All go through `hmsApi()` (`_lib.ts`): 401 when unauthenticated, `rejectCrossSite` on mutations, read-only support-account block, uniform error mapping. Service functions then call `authorizeHms` / `authorizeHospitalScope` (see `06`, `07`). One additional unauthenticated route: `/api/public/hospital/preregistration` (CSRF-checked and rate-limited).

## Module classification

See `04-HMS-MODULE-GAP-ANALYSIS.md` for the per-module table (COMPLETE/PARTIAL/…); counts are given in `15`.
