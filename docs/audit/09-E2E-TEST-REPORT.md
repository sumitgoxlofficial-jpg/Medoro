# 09 — End-to-End Test Report

Environment: Linux container, Node 22, PostgreSQL 16 (local), Chromium (preinstalled), `next build` production server on port 3310, fresh empty DB `medoro_e2e` with 117 migrations. Test secrets are throwaway values; no real patient data.

## Executed and measured

| Suite | Result | Notes |
|---|---|---|
| `tsc --noEmit` | **0 errors** | |
| ESLint (HMS domain, new test, public route) | **0 errors** | |
| `next build` | **Succeeded** | |
| Vitest, full repo | **260 files / 1,612 tests passed**, 0 failed, 420 s | includes integration tests on real PG |
| Vitest HMS-only (before changes) | 12 files / 41 tests passed | baseline |
| New: `tests/integration/hms-tenant-isolation.test.ts` | **3/3 pass with fix; 3/3 FAIL with fix reverted** | proves defects were real |
| Playwright `setup` (first-run wizard → MFA → dashboard) | **pass** (4.8 s) | |
| Playwright `e2e/50-hms.spec.ts` | **3/3 pass** after spec repair (see below) | |

### What the HMS Playwright spec actually covers
Public `/hospital` landing and 401 on unauthenticated HMS APIs; owner bootstraps an HMS organization via the real form; **16 HMS routes load with HTTP <400 and no "Application error"**; Admin → Staff & Roles and Audit Trail tabs; authenticated `GET /api/hms/v1/terminology?q=J06.9&system=ICD-10` returns 200; Services → CSSD and Bed Enquiry tabs; public pre-registration page renders at 390 px.

### Spec defects found and fixed (not product defects)
1. Looked for a *button* "Initialize Hospital Organization" (it is a heading; the button is "Initialize HMS Organization") and for stale placeholders → bootstrap silently skipped. Now uses real labels and button text.
2. `getByRole('button',{name:/CSSD Autoclave/})` matched two elements (tab + "Start CSSD Autoclave" button) → strict-mode violation. Anchored to the tab label.

## NOT executed (no claim of pass)

The ten journeys in the master prompt (OPD, IPD, Emergency, Lab, Radiology, OT, Pharmacy, Insurance, multi-hospital UI, financial UI) were **not** run as browser journeys. What exists instead:

| Journey | Backend/integration evidence (L2) | Browser E2E |
|---|---|---|
| 1 OPD | `hms-phase3/4` integration tests | NOT RUN |
| 2 IPD | `hms-phase6-10` (ER→IPD→nursing→blood→billing→command centre→sync) | NOT RUN |
| 3 Emergency | covered inside phase6-10 | NOT RUN |
| 4 Lab | `hms-phase5` | NOT RUN |
| 5 Radiology | no DICOM storage exists | NOT POSSIBLE |
| 6 OT | WHO checklist gate in `clinical-ops` | NOT RUN |
| 7 Pharmacy | dispense + controlled ledger | NOT RUN |
| 8 Insurance | claim status transitions | NOT RUN |
| 9 Multi-hospital isolation | **new test** (tenant + hospital) | NOT RUN in browser |
| 10 Financial consistency | payments under row lock, gateway idempotency, immutable payments (L2) | NOT RUN |

Journey 9 and the financial-integrity rows are the highest-value next browser tests.
