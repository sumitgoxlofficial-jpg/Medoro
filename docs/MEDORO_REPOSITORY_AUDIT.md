# Medoro HMS — Complete Repository Audit (`MEDORO_REPOSITORY_AUDIT`)

**Audit Date:** 2026-12-06  
**Branch:** `hms/enterprise-audit-fixes` (branched from `main` @ `a907421`)  
**Scope:** Complete codebase discovery (`src/`, `prisma/`, `tests/`, `e2e/`, `mobile/`, `infra/`, `desktop/`, `agent/`, `ai-service/`, `voice-engine/`, `docs/`), deployment config (`vercel.json`, `.github/workflows/`), and Supabase production schema/advisors (`dckgdlraaoxlnvdwluax`).

---

## Status Classification Key
- `VERIFIED_WORKING`: Verified via automated tests and/or live deployment checks plus end-to-end backend/DB wiring.
- `PARTIALLY_WORKING`: Core backend/UI implemented, with missing transitions, incomplete UI wiring, missing role/permission controls, or unexecuted live verification.
- `BROKEN`: Functional bug, race condition, stale provider logic, or broken workflow causing incorrect behavior.
- `UI_ONLY`: Visual/static screen without backend persistence or live action wiring.
- `BACKEND_ONLY`: Backend service/action/API exists with no frontend UI or worker trigger.
- `NOT_IMPLEMENTED`: Specified capability does not exist in code.
- `BLOCKED_EXTERNAL_DEPENDENCY`: Requires external credentials, hardware, or third-party sandbox unavailable in repository environment (e.g., ABDM sandbox, Orthanc/DICOM PACS, HL7 TCP device, Razorpay live keys).
- `NOT_TESTED`: Implemented without executed automated/live verification in this audit window.

---

## 1. Existing Technology Stack
- **Web Application & API:** Next.js `16.4.6` (App Router, Server Actions, Route Handlers), React `19.3.1`, TypeScript `5.9.3`, Tailwind CSS `4.3.4`, `lucide-react`, `recharts`, `three`, `zod` (`4.6.7`), `react-hook-form`, `pdf-lib`, `qrcode`.
- **Database & ORM:** PostgreSQL 16 (CI / Docker) & PostgreSQL 17 (`medoro-production` / Supabase `ap-south-1`), Prisma `6.19.3` (`324` models in `prisma/schema.prisma`, `BIGINT` paise money representation).
- **Auth & Security Cryptography:** `@node-rs/argon2`, `otpauth` (TOTP MFA), WebAuthn/session signing (`SESSION_SECRET`, `HOST_KEY`), Google OIDC (`src/app/api/auth/google/*`), email-only OTP (`src/server/otp.ts`, `src/server/mail.ts`), `src/proxy.ts` per-request CSP nonce.
- **Offline / Client Storage & Workers:** `@sqlite.org/sqlite-wasm` (browser), Service Worker (`public/sw.js`), `web-push`, `baileys`.
- **Companion Workspaces in Repository:**
  - `desktop/`: Tauri desktop shell
  - `agent/`: .NET Windows sync/printing agent (`Medoro.Agent.Core`, `Medoro.Agent.Windows`)
  - `ai-service/` & `voice-engine/`: Python AI/voice & Cloudflare AI gateway scripts
  - `mobile/medoro_hms_app/`: Flutter/Dart Android HMS workspace (scaffold)
  - `infra/onprem/`: On-premise Docker Compose (`docker-compose.hospital.yml`) & `sync-worker.mjs`
- **Testing & CI/CD:** Vitest `5.1.0` (`vitest.config.mts`, `vitest.load.config.mts`), Playwright `1.65.0` (`playwright.config.ts`), k6 script (`tests/load/hms-1000-bed-k6.js`), GitHub Actions (`.github/workflows/ci.yml`, `codeql.yml`, `security`, `docker`), Vercel (`bom1`, Next.js).

## 2. Existing Application Architecture
- **Monolith Modular Architecture:** Shared Next.js runtime hosts public marketing (`/`), hospital marketing (`/hospital`), shared authentication (`/(auth)`), **Retail Pharmacy** (`/app/*`), **Distribution ERP** (`/dist/*`), **Chemist Ordering Portal** (`/portal/*`), **Internal Staff/HRMS/Control Plane** (`/staff/*`), and **Medoro HMS** (`/hms/*`, `/api/hms/v1/*`).
- **Backend Pattern:** Domain services (`src/domain/<area>/<module>/service.ts` + `contracts.ts`) invoked by Next.js Server Actions (`src/app/hms/actions.ts`, `src/app/(auth)/actions.ts`) and REST Route Handlers (`src/app/api/hms/v1/*/route.ts` wrapped by `hmsApi()` in `src/app/api/hms/v1/_lib.ts`).
- **Note vs Reference Architecture:** There is **no separate NestJS API backend**; all HMS backend modules execute inside Next.js Route Handlers and Server Actions backed directly by Prisma + PostgreSQL.

## 3. Existing Frontend Modules (`src/app/`)
- **Public & Marketing:** `/`, `/hospital`, `/pharmacy`, `/distribution`, `/about-medoro`, `/legal`, `/blog`, `/careers`, `/partners`, `/videos`, `/tools/*`, SEO location/feature pages.
- **Auth & Onboarding (`src/app/(auth)/`):** `/signin` (Owner/Manager email+password, Google OAuth, Staff Employee ID + 4-digit PIN, Invite Join, Email Forgot Password), `/signin/mfa`, `/signup`, `/distributor-signup`, `/hospital-signup`, `/setup`, `/pay`, `/support/[token]`.
- **Medoro HMS (`src/app/hms/`, `src/components/hms/`):**
  - Shell & overview: `/hms` (`bootstrap-view.tsx`, `hms-motion-hero.tsx`, `hms-shell.tsx`)
  - `/hms/patients` & `/hms/patients/[id]`
  - `/hms/doctors`
  - `/hms/opd`, `/hms/opd/display`, `/hms/opd/print/[encounterId]`
  - `/hms/doctor-desk`, `/hms/doctor-desk/[encounterId]`
  - `/hms/ipd`
  - `/hms/lis`, `/hms/lis/labels/[sampleId]`, `/hms/lis/report/[resultId]`
  - `/hms/clinical-ops` (RIS, OT, Blood Bank)
  - `/hms/pharmacy`
  - `/hms/billing`
  - `/hms/services` (HRMS roster, Stores, Service Tickets, Birth/Death, Grievances)
  - `/hms/command-centre` (Command Centre KPIs, AI Assist, Hybrid Sync)
  - `/hms/admin` (Hospitals, Buildings, Departments, ABAC User Access, Break-Glass Review, Audit Events)
  - `/hms/portal/doctor` & `/hms/portal/patient`
- **Mobile (`mobile/medoro_hms_app/lib/`):** Static Dart role shells (`doctor_home.dart`, `nurse_home.dart`, `patient_home.dart`, `staff_home.dart`).

## 4. Existing Backend Modules (`src/domain/`, `src/server/`)
- **HMS Domains (`src/domain/hms/`):** `org`, `patient`, `doctor`, `opd`, `encounter`, `lis`, `pharmacy`, `ipd`, `clinical-ops`, `billing`, `operations`, `command`, `ai`, `sync`, plus `context.ts`, `next-context.ts`, `permissions.ts`.
- **Shared Platform (`src/domain/`, `src/server/`):** `identity` (setup, users, invites, password/MFA recovery, Google OAuth, support), `sales`, `inventory`, `purchasing`, `parties`, `accounting`, `gst`, `comms`, `distribution`, `system` (`razorpay.ts`, `customer-pay.ts`, `access.ts`, `drive-state.ts`), `auth.ts`, `db.ts`, `audit.ts`, `sequence.ts`, `otp.ts`, `mail.ts`, `sms.ts`, `cron.ts`, `security-headers.ts`, `csrf.ts`, `ratelimit.ts`.

## 5. Database Architecture (`prisma/schema.prisma`, Supabase PostgreSQL)
- **Scale:** `324` Prisma models across Pharmacy, Distribution, HRMS, Growth/CRM, Control Plane, and HMS (`47+` core HMS tables created across migrations `20270107*`–`20270116*`).
- **Immutability Triggers (`medoro_block_change()`):** Active on `PatientRecordAccessLog`, signed `ClinicalNoteVersion`, `LabSampleEvent`, verified `LabResultVersion`, `ControlledMedicineLog`, `NursingRecord`, and `BirthDeathRecord`.
- **RLS State (`medoro-production` verified):** All `325` public tables (`324` models + `_prisma_migrations`) have `ROW LEVEL SECURITY ENABLED` with zero PostgREST policies (blocking Supabase `anon`/`authenticated` Data API reads/writes). Tenant isolation relies on Prisma queries filtered by `tenantId` rather than `withTenant` session RLS variables in HMS services.
- **Constraints & Gaps:** Migration `20270116000000` updated `tenant_product_known` to accept `'hospital'`/`'hms'` and fixed `public.medoro_block_delete()` `search_path`. Billing tables (`HospitalInvoice`, `HospitalPayment`, `InsuranceClaim`) currently lack immutability triggers (`HospitalInvoice` can still be updated for payment balance without row-locking `FOR UPDATE`).

## 6. Authentication Architecture
- **Session Store:** Cookie-backed DB `Session` (`src/server/auth.ts`) with `tokenVersion` revocation, Argon2id password/PIN hashing, `mfaRequired` on `Owner`/`Manager` roles, TOTP + 10 recovery codes, 30-day trusted device cookie, IP+account lockout (`LoginAttempt`), and read-only `SupportGrant` (`/support/[token]`).
- **OTP Channels:** Email-only OTP (`src/server/otp.ts`, `src/domain/identity/recovery.ts`, `src/domain/identity/signup-email.ts`, `src/app/(auth)/actions.ts`) via `MAIL_PROVIDER` (`resend`, `sendgrid`, `http`, `console` in dev). SMS OTP (`OTP_PROVIDER`) was removed in PR #317.
- **Google OIDC:** PKCE + state + nonce (`/api/auth/google/start`, `/callback`) with pending password verification on first link (`confirmPendingLink`).
- **Gap:** Zero patient-facing authentication exists for `/hms/portal/patient`; mobile app (`mobile/medoro_hms_app`) has no working session login wiring.

## 7. Authorization Architecture
- **RBAC (`src/domain/hms/permissions.ts`):** `49` fine-grained `HMS_PERMS` and `13` `HMS_ROLE_DEFAULTS` (`Owner`, `MedicalSuperintendent`, `HospitalAdmin`, `Doctor`, `Nurse`, `Receptionist`, `Radiologist`, `BloodBankOfficer`, `BillingClerk`, `LabTechnician`, `Pathologist`, `MedicalRecordsOfficer`, `Pharmacist`).
- **ABAC (`src/domain/hms/context.ts`):** `authorizeHospitalScope` checks `UserHospitalAccess` (`organization | hospital | department` + `departmentIds`) and `BreakGlassAccess` time-bounded overrides (`expiresAt > now`, `revokedAt IS NULL`).
- **CRITICAL BROKEN FLOW:** `src/domain/identity/service.ts` still seeds only retail `ROLE_NAMES` (`Owner`, `Manager`, `Pharmacist`, `Cashier`, `Accountant`, `Delivery`) for `"hospital"` tenants. `src/domain/identity/contracts.ts` (`ROLE_OPTIONS`) and `src/domain/identity/admin.ts` (`inviteEmployee`, `updateMember`, `setUserPermission`, `togglePermission`, `roleMatrix`) reject all HMS-specific roles (`Doctor`, `Nurse`, `HospitalAdmin`, `MedicalSuperintendent`, etc.) and all `49` `HMS_PERMS`. There is no HMS user/role management UI inside `/hms/admin`.

## 8. Existing API Inventory (`src/app/api/`)
- **HMS REST v1 (`31` route files under `src/app/api/hms/v1/`):**
  - `org` (`GET`, `POST`), `hospitals` (`GET`, `POST`, `PATCH`), `departments` (`GET`, `POST`), `break-glass` (`GET`, `POST`, `PATCH`)
  - `patients` (`GET`, `POST`), `patients/[id]` (`GET`, `PATCH`), `patients/[id]/access-history` (`GET`), `patients/[id]/documents` (`POST`), `patients/merge` (`GET`, `POST`, `PATCH`)
  - `doctors` (`GET`, `POST`, `PATCH`), `doctors/schedules` (`POST`)
  - `opd/appointments` (`GET`, `POST`, `PATCH`), `opd/tokens` (`GET`, `PATCH`), `encounters` (`GET`, `POST`), `encounters/[id]` (`GET`, `POST`)
  - `lis` (`GET`, `POST`), `lis/samples` (`POST`, `PATCH`), `lis/qc` (`POST`), `lis/results` (`POST`), `lis/analyzer/ingest` (`POST`)
  - `pharmacy` (`GET`, `POST`), `pharmacy/dispense` (`POST`)
  - `ipd` (`GET`, `POST`, `PATCH`), `emergency` (`POST`), `nursing` (`POST`)
  - `clinical-ops` (`GET`, `POST`), `billing` (`GET`, `POST`), `operations` (`GET`, `POST`), `command-centre` (`GET`), `ai` (`GET`, `POST`), `sync` (`GET`, `POST`)
- **Shared/Other REST Routes (`src/app/api/`):** Auth (`/api/auth/google/*`), payments (`/api/razorpay/webhook`, `/api/razorpay/pay/[tenant]`), backups/documents/exports, cron (`/api/cron/tick`, `/api/cron/minute`), health/ready (`/api/health`, `/api/ready`), growth/staff HRMS endpoints.
- **Missing HMS APIs:** HMS User/Invite/Role assignment API, `UserHospitalAccess` assignment REST endpoint, Hospital patient online Razorpay payment order/verification API, `/pacs/viewer`, Patient Portal API, Sync pull endpoint.

## 9. Existing Integrations
- **Email (`src/server/mail.ts`):** `resend`, `sendgrid`, `http`, `console` (`dev`). Status: `VERIFIED_WORKING` (via Vitest mocks & env-check).
- **Google OAuth & Drive (`src/server/google-oidc.ts`):** OIDC PKCE sign-in (`BLOCKED_EXTERNAL_DEPENDENCY` on live secrets in CI; mocked `VERIFIED_WORKING` in `auth-recovery.test.ts`).
- **Razorpay (`src/domain/system/razorpay.ts`, `customer-pay.ts`):** Works for SaaS plans & retail Drive links (`NOT_IMPLEMENTED` for HMS hospital invoices and HMS SaaS plans).
- **SMS (`src/server/sms.ts`):** Customer/CRM transactional SMS (`msg91`, `twilio`, `http`, `console`) — `opd/service.ts` and `lis/service.ts` still reference `process.env.OTP_PROVIDER` and write to `HmsNotification` with no dispatcher (`BROKEN` / `BACKEND_ONLY`).
- **HL7 / ASTM Analyzers (`src/domain/hms/lis/analyzer-adapter.ts`):** Synchronous text parser only; no MLLP/TCP socket or serial ingestion (`PARTIALLY_WORKING`).
- **DICOM / PACS (`clinical-ops/service.ts`):** Generates synthetic UID & `/pacs/viewer?studyUID=...` link to a non-existent route (`BROKEN` / `NOT_IMPLEMENTED`).
- **ABDM / ABHA (`patient` / `doctor` models):** Data columns only; zero ABDM API integration (`BLOCKED_EXTERNAL_DEPENDENCY` / `NOT_IMPLEMENTED`).
- **AI Providers (`src/domain/hms/ai/service.ts`):** Optional local Ollama (`MEDORO_LOCAL_AI_URL`) + deterministic heuristic fallback; `"cloud_gateway"` preference is not wired (`PARTIALLY_WORKING`).
- **Hybrid On-Prem Sync (`src/domain/hms/sync/service.ts`, `infra/onprem/sync-worker.mjs`):** Logs metadata batches & advances cursor without replaying payloads to HMS tables or providing pull deltas (`PARTIALLY_WORKING`).

## 10. Existing Deployment Architecture
- **Cloud:** Vercel (`vercel.json` -> region `bom1`, `pnpm vercel-build`, daily cron `/api/cron/tick`), Supabase Postgres (`medoro-production`, `ap-south-1`), plus minute cron job `medoro-minute`.
- **Docker / On-Prem:** Root `Dockerfile` & `docker-compose.yml` (verified in CI `docker` job via `/api/ready`); `infra/onprem/docker-compose.hospital.yml` + `sync-worker.mjs` (`sync-worker.mjs` not wired into container execution).

---

## 11–14. Module & Feature Status Matrix

| Area / Feature | Status | Key Evidence & Gaps |
|---|---|---|
| Landing Pages (`/`, `/hospital`) & Sign-in Branding | `PARTIALLY_WORKING` | Header/CTAs/SEO verified live; `/legal` copy still retail-pharmacy-only (misses Hospital/HMS scope). |
| Account Sign-up (`/hospital-signup`) & Email OTP | `VERIFIED_WORKING` | Atomic tenant+org+campus creation; Email-only OTP verified in CI (`10/10` on PR #317); Postgres integration pending live re-run locally. |
| HMS RBAC Provisioning & Staff Invite (`admin.ts`, `identity/service.ts`) | `BROKEN` | Hospital tenant signup seeds retail roles instead of `HMS_ROLE_DEFAULTS`; invite/member actions reject HMS roles and all 49 `HMS_PERMS`; no `/hms/admin` user invite or role matrix UI. |
| HMS ABAC & Break-Glass (`/hms/admin`, `org/service.ts`) | `PARTIALLY_WORKING` | Backend ABAC + break-glass + immutable audit work; UI lacks `departmentIds` selector, `updateHospital` edit form, and UI to trigger `requestBreakGlassAction`. |
| Patient Registry, UHID, Merge, Consents & EHR | `PARTIALLY_WORKING` | Atomic UHID sequence, duplicate scoring, versioned signed history, audit logs work; merge review UI hardcodes first hospital & generic note. |
| Doctor Profiles & Schedules | `PARTIALLY_WORKING` | Create + weekly schedule UI works; `updateClinicalDoctorAction` unused and no UI to bind `DoctorProfile.userId` to a login account. |
| Doctor Portal (`/hms/portal/doctor`) | `BROKEN` | Shows stale Phase 3 placeholder subtitle, matches doctor by name string with fallback `doctors[0]`, omitted from sidebar nav, lacks queue/rounds links. |
| Patient Self-Service Portal (`/hms/portal/patient`) | `UI_ONLY` / `PARTIALLY_WORKING` | Runs under staff `hms.patient.view` context linking to internal EHR charts; no dedicated patient login/view, reports, e-Rx download, or invoice pay. |
| OPD Queue, Appointments, Display & Print | `PARTIALLY_WORKING` | Booking, walk-in, TV board, slip print work; `rescheduleAppointmentAction` & `skipped`/`no_show` UI buttons missing; `opd/service.ts` references removed `OTP_PROVIDER`. |
| Doctor Desk & Encounter Signing | `VERIFIED_WORKING` | SOAP notes (signed immutable), ICD-10, e-Rx allergy conflict detection, lab/rad orders, referrals, sign & complete work cleanly (`hms-phase3.test.ts`). |
| Laboratory Information System (`/hms/lis`) | `PARTIALLY_WORKING` | Barcoding, Westgard QC, pathologist verification, critical alerts, printable report, text HL7/ASTM parser work; UI analyzer ingest hardcodes `hospitals[0]`; `lis/service.ts` checks removed `OTP_PROVIDER`. |
| Hospital Pharmacy (`/hms/pharmacy`) | `PARTIALLY_WORKING` | Connects to FEFO `commitSale()`, drug interactions, and append-only H1/X/NDPS log; view links out to `/app/pos` & `/app/inventory`. |
| IPD, ICU, ER & Nursing (`/hms/ipd`) | `PARTIALLY_WORKING` | `SELECT ... FOR UPDATE` bed lock, emergency MLC, MAR, vitals alerts work; missing UI for ward `bedType`/`departmentId`, ER visit closure, admission link/type, and `computeFluidBalance` summary. |
| RIS / OT / Blood Bank (`/hms/clinical-ops`) | `BROKEN` | `/pacs/viewer` PACS target 404s; OT completion hardcodes post-op notes; Blood Bank TTI screening UI hardcodes negative-only clearance; missing granular RIS button gating. |
| Hospital Billing, Tariffs, Beneficiaries & TPA (`/hms/billing`) | `PARTIALLY_WORKING` | Eligibility rule engine & invoice calc work; `recordHospitalPayment` lacks `FOR UPDATE` row lock, `writeAudit`, and UI for refunds/tariff plans/referral auths/claim transitions; no Razorpay integration or invoice print view. |
| Stores, Services, Birth/Death & Grievances (`/hms/services`) | `PARTIALLY_WORKING` | Backend transactions work; UI lacks per-subfeature permission gating and hardcodes grievance resolution notes. |
| Command Centre & Clinical AI (`/hms/command-centre`) | `PARTIALLY_WORKING` | KPIs query real DB metrics; AI tab never renders `aiLogs` list; `cloud_gateway` provider is heuristic-only. |
| Notification Dispatcher (`HmsNotification`) | `BACKEND_ONLY` / `BROKEN` | Notifications inserted as `"queued"` / `"not_configured"` with zero reader, worker, email fallback, or UI viewer. |
| Hybrid Sync (`src/domain/hms/sync/`, `infra/onprem/`) | `PARTIALLY_WORKING` | Registers nodes & hashes batches; does not replay deltas into domain tables and `sync-worker.mjs` is unscheduled. |
| Flutter Mobile App (`mobile/medoro_hms_app`) | `UI_ONLY` | Static screens + local popup role switcher + hardcoded demo UHID; auth/storage/offline engine not wired. |
| Pharmacy, Distribution & Internal HRMS (`/app`, `/dist`, `/staff`) | `VERIFIED_WORKING` | Preserved intact with Playwright & Vitest suites passing in CI (`16` E2E specs + integration tests). |
| HMS Automated E2E Coverage (`e2e/`) | `NOT_IMPLEMENTED` | `0` Playwright E2E specs exist for `/hospital`, `/hospital-signup`, or `/hms/**`. |

## 15. Critical Security Weaknesses
1. **HMS Role & Permission Bypass/Gap:** Only `Owner` gets seeded on hospital signup; non-owner hospital roles cannot be invited cleanly or granted granular `HMS_PERMS` through `admin.ts`.
2. **Concurrent Payment/Refund Race Condition & Missing Audit (`billing/service.ts`):** `recordHospitalPayment` reads `HospitalInvoice` without a row-level lock (`SELECT ... FOR UPDATE`) and does not record an `AuditEvent` or enforce immutability triggers on finalized `HospitalInvoice`/`HospitalPayment`.
3. **Missing Session RLS Context (`withTenant`) in `src/domain/hms/**`:** Relying solely on manual `tenantId` `WHERE` clauses increases blast radius if a future query omits `tenantId` (though PostgREST is locked down).
4. **Coarse UI Permission Checks:** `/hms/clinical-ops` and `/hms/services` render sub-module forms without matching granular permission checks (backend still blocks unauthorized mutations).
5. **Doctor Portal Impersonation/Mismatch Risk:** Matching `DoctorProfile` by `userName` equality with `?? doctors[0]` exposes the wrong doctor's schedule card when names don't match.

## 16. Performance Weaknesses
1. Unpaginated list queries in several HMS overview loaders (`getBillingAndBeneficiariesOverview`, `getIpdErOverview`, `getOperationsOverview`) may degrade at 1,000-bed scale.
2. `tests/load/hms-1000-bed-k6.js` exists but has not yet been executed against a staging database/cluster (`NOT_TESTED`).
3. Command Centre re-runs multiple full-table aggregate counts on each render without short-TTL caching or rollup tables.

## 17. Technical Debt
- Legacy `OTP_PROVIDER` references in `src/domain/hms/opd/service.ts` and `src/domain/hms/lis/service.ts` after SMS OTP removal.
- Unused exported server actions in `src/app/hms/actions.ts` (`requestBreakGlassAction`, `updateClinicalDoctorAction`, `rescheduleAppointmentAction`, `createTariffPlanAction`, `issueReferralAuthAction`).
- Retail-only copy in shared marketing/legal pages (`/legal`) and `/hms/pharmacy` linking back to `/app/*`.
- Static placeholder Flutter screens (`mobile/medoro_hms_app`) with no live backend integration.

## 18. Prioritized Execution Roadmap
1. **P0 (Security & Integrity):** Fix HMS role seeding (`HMS_ROLE_DEFAULTS`), unlock HMS roles/49 `HMS_PERMS` in `identity/service.ts` + `identity/admin.ts` + `/hms/admin` UI (plus `departmentIds` scope, `updateHospital`, and break-glass request UI); add `SELECT ... FOR UPDATE` row lock + `writeAudit` + immutability triggers/constraints on `HospitalInvoice`/`HospitalPayment`.
2. **P1 (Broken Workflows & Portals):** Wire real `HmsNotification` email dispatcher & remove stale `OTP_PROVIDER` checks; fix `/hms/portal/doctor` (`userId` binding, OPD queue, e-Rx, rounds, add to nav); enhance `/hms/portal/patient` & PACS study viewer (`/hms/clinical-ops/pacs/[studyId]`); wire all missing HMS UI flows (`billing`, `clinical-ops`, `opd`, `doctors`, `patients`, `lis`, `ipd`, `services`, `command-centre`); add Razorpay payment order + verified payment flow for `HospitalInvoice`; update `/legal` for HMS.
3. **P2 (Tests, Load & Docs):** Expand Vitest unit & integration tests (covering HMS RBAC/invites, concurrent billing locks, notification dispatch, and portals), add Playwright HMS E2E suite in `e2e/`, run k6/load verification, and keep all `/docs/MEDORO_*.md` docs updated continuously.
