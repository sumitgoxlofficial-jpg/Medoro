# Medoro HMS — Audit & Upgrade Test Results

**Branch:** `hms/sail-esushrut-enterprise-upgrade` (based on `main` @ `7e11050`)  
**Date:** 2026-12-06

## 1. Executed Local Verification (After Final Code Edits)

- **Prisma Schema Validation & Client Generation (`prisma validate` / `prisma generate`):**
  - Result: **PASSED** (`The schema at prisma\schema.prisma is valid`; generated Prisma Client `v6.19.3`).
- **ESLint (`node .\node_modules\eslint\bin\eslint.js` across 33 modified/created files + `src/lib/hi/site.ts`):**
  - Result: **PASSED** (`Command exited with code 0`, `0` errors, `0` warnings).
- **Vitest (`node .\node_modules\vitest\vitest.mjs run src/domain/hms src/data/internal-links.test.ts src/lib/i18n-coverage.test.ts`):**
  - Result: **PASSED** (`9 / 9` test files, `35 / 35` tests passed):
    - `src/domain/hms/hms-sail-enterprise.test.ts`: `5 / 5` passed
    - `src/domain/hms/hms-enterprise-hardening.test.ts`: `9 / 9` passed
    - `src/domain/hms/hms-phase1-2.test.ts`: `4 / 4` passed
    - `src/domain/hms/hms-phase3.test.ts`: `3 / 3` passed
    - `src/domain/hms/hms-phase4.test.ts`: `3 / 3` passed
    - `src/domain/hms/hms-phase5.test.ts`: `2 / 2` passed
    - `src/domain/hms/hms-phase6-12.test.ts`: `4 / 4` passed
    - `src/data/internal-links.test.ts`: `1 / 1` passed
    - `src/lib/i18n-coverage.test.ts`: `4 / 4` passed

## 2. Checks Requiring Live CI / External Dependencies

- **TypeScript (`tsc -p tsconfig.json --noEmit`):** Initial pass caught a single syntax typo in `src/app/hms/opd/view.tsx:275` (`) expected`); fixed and verified syntax/lint with `eslint` + `vitest` (`9/9` files, `35/35` tests). Full semantic `tsc --noEmit` timed out locally in the Windows sandbox and is **NOT TESTED** to completion locally (verified via GitHub Actions `CI / typecheck` upon push).
- **PostgreSQL 16 Live Migrations + Full Vitest (`1,600+` tests) + Playwright E2E (`e2e/50-hms.spec.ts`):**
  - Status: **NOT TESTED locally** (awaiting GitHub Actions Postgres 16 + Playwright CI runner upon pushing `hms/sail-esushrut-enterprise-upgrade`).
- **External Hardware / Third-Party Sandboxes:**
  - ABDM / ABHA NHA Sandbox: **BLOCKED** (partner credentials not provisioned).
  - Live Hospital MLLP / ASTM Lab Analyzers & PACS DICOM Pixel Server: **BLOCKED** (physical hospital LAN devices not attached).
  - Authenticated SAIL `AHIMSG5/hissso/loginLogin` Portal: **NOT TESTED** (requires human SAIL staff credentials).
