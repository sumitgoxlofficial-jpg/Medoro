# 07 — Security Audit

Scope: HMS surface plus the shared platform controls it relies on. Method: code review, targeted scans, DB inspection, and executed regression tests. This is **not** a penetration test and gives **no legal-compliance opinion**.

## Controls verified present

- Argon2id password hashing, TOTP MFA, HttpOnly cookie sessions, per-request CSP nonce, hash-chained `AuditEvent` (`src/server/*`) — present per code and per the 1,612-test suite passing; not independently pen-tested.
- Append-only DB triggers on 48 tables incl. `PatientRecordAccessLog`, `ClinicalNoteVersion`, `LabResultVersion`, `HospitalPayment`, `NursingRecord`, `ControlledMedicineLog`.
- ABAC: `UserHospitalAccess` (organization/hospital/department scopes) + time-boxed break-glass with review; `evaluateHospitalAbac` unit-tested.
- Financial: payments/refunds under `SELECT … FOR UPDATE`; gateway callbacks idempotent on `referenceNo`; payment rows immutable.
- Public endpoint: CSRF + rate limit.

## Findings

| ID | Sev | Finding | Evidence | Status |
|---|---|---|---|---|
| HMS-P0-01..04 | **Critical** | Cross-tenant/cross-hospital mutation by bare id (service tickets, grievances, blood-unit TTI status, donor counters). With no RLS backstop this is a direct tenant-isolation failure; the blood-unit case also affects patient safety (an attacker could mark a foreign unit "cleared") | reproduced: tests fail without fix | **Fixed** |
| S-05 | High | Public pre-registration rate limit keyed on forgeable `X-Forwarded-For[0]` → limiter bypass → spam/PII-enumeration via `GET ?preRegNo&phone` | `route.ts` before/after diff | **Fixed** (uses `clientIp()`); needs `TRUST_PROXY`/Vercel configured in deployment or all callers share one bucket |
| S-06 | High | Tenant isolation has no database backstop (RLS enabled but no policies; app is owner) | DB query; `docs/SECURITY.md:31` | Open — mitigate via CI guard (DB-2) and staged `withTenant` rollout |
| S-07 | Medium | Authenticated HMS APIs have no per-user rate limit (bulk PHI scraping by a compromised clinical account) | `_lib.ts` | Open |
| S-08 | Medium | Clinical staff authenticate by **4-digit PIN** (Employee ID + PIN; first factor `pin`). Lockout helpers exist (`checkLock`, `lockKeys`) but a PIN-only factor guarding PHI is weak versus the master prompt's MFA requirement | `src/domain/identity/contracts.ts` (`pinSchema`), `src/app/(auth)/actions.ts` (`checkLock`/`lockKeys` from `src/server/auth.ts`) | Open — require device binding or second factor for PHI roles; **lockout thresholds not tested here** |
| S-09 | Medium | Blood donor eligibility not enforced (clinical safety, not security) | `05` DB-3 | Open |
| S-10 | Low | FHIR export access is logged and ABAC-scoped, but **patient-consent check was not found** in `fhir/service.ts` (grep for "consent" returned nothing) | grep | Open — verify; add consent gate for external sharing |
| S-11 | Info | AI endpoint: responses labelled draft + audit logged per design docs; **prompt-injection tests and provider data-sharing controls not verified** | — | UNVERIFIED |
| S-12 | Info | Secrets: `.env.example` only; `.gitleaksignore` and CodeQL workflow present; **no secret scan was run here** | — | UNVERIFIED |

## Regulatory note

DPDP Act 2023, IT Act, ABDM, CERT-In, NABH, retention rules: **not assessed**. A documented legal/clinical-governance assessment by qualified counsel is a release prerequisite (`15`). Nothing here asserts compliance.
