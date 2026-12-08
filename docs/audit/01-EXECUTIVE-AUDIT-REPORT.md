# 01 — Executive Audit Report: Medoro HMS

**Audit date:** 2026-12-08 · **Base commit:** `ba8dba1` · **Branch:** `claude/relaxed-maxwell-b3uxfm`
**Method:** static review of the repository plus execution of the toolchain in a clean Linux container (Node 22, pnpm 10.28, PostgreSQL 16). Every number below was measured in this session unless marked otherwise. Where a result could not be measured, it is labelled **UNVERIFIED** or **NOT RUN** and the reason is stated.

## 1. Headline

Medoro HMS is **not a blank slate**. It is a substantial multi-hospital HMS built inside the existing Medoro Next.js/Prisma/PostgreSQL platform and it reuses that platform's auth, tenant isolation, audit chain and storage. The audit therefore **extended and hardened** the existing system rather than rebuilding it (rules 3, 4, 7, 16 of the master prompt).

| Measured fact | Result | Evidence |
|---|---|---|
| Stack | Next.js 16.4.6, React 19.3.1, TypeScript strict, Prisma 6.19.3, PostgreSQL 16 | `package.json`, `AGENTS.md` |
| Schema size | 332 Prisma models, 117 migrations | `prisma/schema.prisma`, `prisma/migrations/` |
| HMS footprint | ~71 HMS models, 16 domain submodules (~11k LOC), 34 API routes, 25 HMS pages | `src/domain/hms`, `src/app/api/hms`, `src/app/hms` |
| `tsc --noEmit` | **0 errors** | run in session (previous report: "NOT TESTED") |
| ESLint on `src/domain/hms` + new test | **0 errors / 0 warnings** | run in session |
| `prisma migrate deploy` on empty PG16 | **All 117 migrations applied** (2.7 s) | run in session |
| Row-level security | RLS is *enabled* on 332/332 tables but there are **0 policies and 0 forced tables**; the app connects as the table owner, which bypasses RLS. **RLS is therefore not a tenant boundary** (matches `docs/SECURITY.md:31`). Application-level `tenantId` filters are the only isolation control. | `pg_class`, `pg_policies` queries; `docs/SECURITY.md` |
| Vitest (full) | **260 files, 1,612 tests passed, 0 failed** (420 s) | run in session, includes the new regression test |

## 2. Overall result

**Overall audit result: SOLID FOUNDATION, NOT YET PRODUCTION-READY FOR A LIVE HOSPITAL.**
The core outpatient/inpatient/lab/billing workflows exist with real database transactions, ABAC and append-only audit. However this audit found and fixed **real cross-tenant write vulnerabilities (P0)** in code paths that earlier reviews had marked as passing, and several modules requested in the master prompt are absent or only partial (ICU, procurement, full HRMS integration, live ABDM/PACS, wide FHIR coverage). See `13` and `14`.

## 3. P0 findings fixed in this session

| ID | Defect | Fix | Proof |
|---|---|---|---|
| HMS-P0-01 | `completeServiceTicket` updated a ticket by bare `id`; hospital scope was authorised against caller-supplied `hospitalId` only | tenant + hospital scoped load first | `tests/integration/hms-tenant-isolation.test.ts` |
| HMS-P0-02 | `resolvePatientGrievance` same pattern: any HMS user could resolve another tenant's grievance | same | same |
| HMS-P0-03 | `screenBloodUnit` updated TTI screening status of a blood unit by bare `id`: a caller could set another tenant's unit to `cleared`/`reactive` | same | same |
| HMS-P0-04 | `collectBloodUnit` incremented any donor's `totalDonations`/`eligibleAfter` by bare `donorId` | donor must belong to tenant + hospital | same |
| HMS-S-05 (P1) | Public pre-registration rate-limit keyed on first `X-Forwarded-For` value, so it was trivially rotated to bypass the limiter | now uses the shared proxy-aware `clientIp()` | code review; see `07` |

The new test file was run **with the fix reverted**: all 3 tests failed (`promise resolved instead of rejecting`), then **passed with the fix**. The defects were therefore reproduced, not assumed.

## 4. What could not be verified (and why)

- **SAIL e-Sushrut screens:** the host `www.bghcare.sailbsl.in` is blocked by this environment's network proxy (HTTP 403 on CONNECT). No SAIL page was loaded. The comparison in `03` is therefore built from the earlier in-repo audit and public C-DAC descriptions and is labelled accordingly. No login bypass was attempted.
- **ABDM / ABHA, PACS/DICOM, analyzers, payment gateway, WhatsApp/SMS, AI providers:** require external credentials or hardware. Marked NOT LIVE.
- **Load testing at 100/500/1000 users:** not run (see `10`).

## 5. Recommendation

Because there is no database-level backstop, any service function that forgets a `tenantId` filter is a cross-tenant breach; this is why HMS-P0-01..04 are rated P0. Do **not** declare production readiness. Complete the P1 items in `14`, run the load/DR drills in `10`/`15` on staging hardware, and obtain the legal/clinical sign-offs listed in `15`.
