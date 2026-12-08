# 09 — End-to-End Test Report

Environment: Linux container, Node 22, PostgreSQL 16 (local), Chromium (preinstalled), `next build` production server on port 3310, fresh empty DB `medoro_e2e` with 117 migrations. Test secrets are throwaway values; no real patient data.

## Executed and measured

| Suite | Result | Notes |
|---|---|---|
| `tsc --noEmit` | **0 errors** | |
| ESLint (HMS domain, new test, public route) | **0 errors** | |
| `next build` | **Succeeded** | |
| Vitest, full repo | **261 files / 1,621 tests passed**, 0 failed, 470 s (first session); follow-up session: **262 files / 1,626 tests passed** | integration tests on real PG |
| Vitest HMS-only (before changes) | 12 files / 41 tests passed | baseline |
| New: `tests/integration/hms-tenant-isolation.test.ts` | **3/3 pass with fix; 3/3 FAIL with fix reverted** | proves defects were real |
| Playwright `setup` (first-run wizard → MFA → dashboard) | **pass** (4.8 s) | |
| Playwright `e2e/50-hms.spec.ts` | **3/3 pass** after spec repair (see below) | |
| New: `e2e/51-hms-role-logins.spec.ts` | **10/10 pass** (production build, real Chromium) | each role: owner invites via `/hms/admin` → employee joins → signs in with Business code + Employee ID + PIN → lands on `/hms` on a dashboard with the role's own title and tiles; other roles' tiles absent. Pharmacist is entered via `next=/hms` (role is shared with retail, so it follows the tenant product otherwise) |
| New: `e2e/52-hms-doctor-booking.spec.ts` | **4/4 pass** (follow-up session; includes a 390 px layout check and the live health indicator) | owner creates doctor profile + today's OPD schedule + links the doctor login; receptionist registers 2 patients and books a slot; the booked slot is no longer offered; check-in; doctor signs in and sees exactly that patient (count 1, other patient absent) |
| New: `tests/integration/hms-role-dashboards.test.ts` | **9/9 pass** | incl. cross-tenant isolation and doctor-login linking |

### What the HMS Playwright spec actually covers
Public `/hospital` landing and 401 on unauthenticated HMS APIs; owner bootstraps an HMS organization via the real form; **16 HMS routes load with HTTP <400 and no "Application error"**; Admin → Staff & Roles and Audit Trail tabs; authenticated `GET /api/hms/v1/terminology?q=J06.9&system=ICD-10` returns 200; Services → CSSD and Bed Enquiry tabs; public pre-registration page renders at 390 px.

### Spec defects found and fixed (not product defects)
1. Looked for a *button* "Initialize Hospital Organization" (it is a heading; the button is "Initialize HMS Organization") and for stale placeholders → bootstrap silently skipped. Now uses real labels and button text.
2. `getByRole('button',{name:/CSSD Autoclave/})` matched two elements (tab + "Start CSSD Autoclave" button) → strict-mode violation. Anchored to the tab label.

### Defects found by these specs
1. **Doctor "Link Login User" did nothing** — `updateClinicalDoctor` ignored `userId`, so a doctor login could never be bound to a profile after creation and "my appointments" stayed empty. Fixed (tenant-checked, one login per doctor, can unlink); regression test added.
2. Invited staff have **no hospital access** until an admin assigns a scope (ABAC) — correct least-privilege behaviour, but it is an extra, easily-missed onboarding step (registration is refused with "You are not assigned to this hospital"). Follow-up session: invites now carry a hospital and grant it on acceptance (see `14`, ONB-1).

## NOT executed (no claim of pass)

The ten journeys in the master prompt (OPD, IPD, Emergency, Lab, Radiology, OT, Pharmacy, Insurance, multi-hospital UI, financial UI) were **not** run as browser journeys. What exists instead:

| Journey | Backend/integration evidence (L2) | Browser E2E |
|---|---|---|
| 1 OPD | `hms-phase3/4` integration tests | **Booking → slot exclusion → check-in → doctor view: RUN, pass** (`e2e/52`). Consultation/prescription/billing steps NOT RUN |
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
