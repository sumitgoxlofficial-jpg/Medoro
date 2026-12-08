# 14 — Remaining Issues

Open items after this audit session. Severity uses P0–P3 (master prompt §16). "Evidence" = how it was established.

| ID | Pri | Issue | Evidence | Next step |
|---|---|---|---|---|
| S-06 / DB-2 | P0 | No DB-level tenant backstop (RLS has 0 policies; app is owner). Any future missing `tenantId` is a breach | DB queries; `docs/SECURITY.md:31` | CI guard on Prisma `where` with request-supplied ids; staged RLS via `withTenant` + non-owner role |
| S-08 | P0/P1 | Clinical staff sign in with a 4-digit PIN as the only factor to reach PHI | `pinSchema` | device binding or step-up MFA; test lockout thresholds |
| API-3 | P1 | Analyzer ingest uses session auth; needs machine credential + idempotency | code | scoped API keys |
| — | P1 | Browser E2E for the 10 required journeys: only login-per-role and OPD booking done; IPD, lab, radiology, OT, pharmacy dispense, insurance, financial UI journeys not run | `09` | write specs (start with journeys 9 and 10) |
| LOGIN-1 | P2 | Password+MFA roles (HospitalAdmin, MedicalSuperintendent) not browser-tested for landing; patient OTP login and forgot-password email flow not tested | — | add specs with a mail sink |
| NAV-1 | P3 | Sidebar menus are permission-filtered but still broader than role dashboards (least-privilege review pending) | `e2e/51` | review `HMS_ROLE_DEFAULTS` |
| — | P1 | Billing: cashier day-end, GST on hospital services, package billing not confirmed | `04` | verify/implement |
| — | P2 | ICU module missing | `04` | design + build |
| — | P2 | Procurement (PO/GRN/vendor) missing in HMS | `04` | reuse `src/domain/purchasing` |
| — | P2 | No DICOM/DICOMweb server integration | `11` | Orthanc adapter |
| — | P2 | Patient portal is staff-authenticated; Flutter app is a scaffold | `03`, `02` | OTP-based patient auth |
| UX-1/2 | P2 | Duplicate headers; wrapping toolbar button | screenshot | UI cleanup |
| — | P2 | FHIR: 8 of 14 requested resources missing; no OpenAPI (a minimal CapabilityStatement now exists and declares only the bundle export) | `11` | extend |
| — | P3 | AI safety tests (prompt injection, provider data-sharing) not verified | — | add tests |
| — | Info | Performance, DR/restore drill, backup restore, secret scan, legal assessments: **NOT RUN** | `10`, `15` | schedule on staging |

## Closed in this session
HMS-P0-01, -02, -03, -04 (tenant/hospital isolation), S-05 (rate-limit key spoof), stale E2E spec selectors, doctor login linking (`updateClinicalDoctor` dropped `userId`), identical dashboard for every role (now 10 role dashboards + role-aware landing).


## Closed in the follow-up session
| ID | What changed | Evidence |
|---|---|---|
| DB-3 | `collectBloodUnit` now refuses a deferred donor, a donor inside the 90-day interval, and a donor/unit blood-group mismatch (the 90-day interval itself was already stored, never enforced). Whole-blood interval is a single 90-day constant; apheresis/gender-specific intervals are **not** modelled | `hms-tenant-isolation.test.ts` (donor safety) |
| S-07 | `hmsApi` applies a per-user limit (600 requests / 10 min) to every `/api/hms/v1` route; the FHIR export has an additional 30 / 10 min bucket. Limits are my choice, not measured against real traffic | `hms-fhir-consent.test.ts` (bucket) — the HTTP 429 path itself is **not** exercised end to end |
| S-10 | FHIR patient bundle export requires an active, unexpired, unrevoked `data_sharing` or `abdm_health_record` consent, or the caller's active break-glass grant for that patient | `hms-fhir-consent.test.ts` (no consent / wrong type / granted / revoked / expired) |
| UX-3 | OPD toolbar wraps; at 390 px the Book / Walk-In button is fully on screen and the page has no horizontal overflow | `e2e/52` mobile test |
| UX-4 | Header "Live" and sidebar status read `/api/ready` every 30 s (ready / not ready / checking) instead of being static; the static "Audit Active" claim was reworded to a neutral label | `e2e/52` mobile test (`server-health`) |
| API-2 | `GET /api/hms/v1/emergency?hospitalId=` lists the live ER board ordered by triage level then wait, hospital-scoped | `hms-phase6-10.test.ts`; 401 unauthenticated checked by hand |
| ONB-1 | Invites carry a hospital (new nullable `Invite.hospitalId`, migration `20270120000000_invite_hospital_scope`); accepting the invite grants that hospital scope. Previously this only happened for `product = hospital` tenants with exactly one hospital | `e2e/52` (receptionist registers patients with no manual scope step) |
| ONB-2 | A Doctor invite can bind an existing, still-unlinked DoctorProfile (new nullable `Invite.doctorProfileId`); the binding is applied on acceptance. A profile is still created manually, because it needs a registration number | `e2e/52` (doctor sees own queue) |
| FHIR | Minimal CapabilityStatement at `/api/hms/v1/fhir/r4/metadata` declaring only the bundle export | HTTP 200 `application/fhir+json` checked by hand |

### Deliberately not done in this session
Items below are large, risky or need a decision from the hospital; none is claimed fixed.
- **S-06** database-level tenant isolation (RLS policies + non-owner role): a staged infrastructure change, needs a staging rehearsal.
- **S-08** PIN-only clinical login: needs a product decision (device binding vs step-up MFA).
- **API-3** analyzer machine credentials, **ICU**, **procurement**, **DICOM/PACS**, **patient OTP portal / mobile app**, billing day-end/GST/package verification, remaining FHIR resources, AI safety tests, ten full browser journeys.
