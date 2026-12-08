# 14 — Remaining Issues

Open items after this audit session. Severity uses P0–P3 (master prompt §16). "Evidence" = how it was established.

| ID | Pri | Issue | Evidence | Next step |
|---|---|---|---|---|
| S-06 / DB-2 | P0 | No DB-level tenant backstop (RLS has 0 policies; app is owner). Any future missing `tenantId` is a breach | DB queries; `docs/SECURITY.md:31` | CI guard on Prisma `where` with request-supplied ids; staged RLS via `withTenant` + non-owner role |
| S-08 | P0/P1 | Clinical staff sign in with a 4-digit PIN as the only factor to reach PHI | `pinSchema` | device binding or step-up MFA; test lockout thresholds |
| DB-3 | P1 | Blood donor eligibility interval never enforced | grep | enforce in `collectBloodUnit` + test |
| S-07 | P1 | No per-user rate limit on authenticated PHI APIs | `_lib.ts` | add `enforce()` per user for list/export endpoints |
| S-10 | P1 | FHIR export has no consent gate | grep | require active consent or break-glass for external sharing |
| UX-3 | P1 | Primary "Book / Walk-In" action clipped on 390 px | screenshot | responsive toolbar |
| UX-4 | P1 | Static "Sync OK"/"Live" indicators assert unmeasured health | `hms-shell.tsx` | wire to `/api/ready` or remove |
| API-2 | P1 | No emergency list/board endpoint | route enumeration | add GET |
| API-3 | P1 | Analyzer ingest uses session auth; needs machine credential + idempotency | code | scoped API keys |
| — | P1 | Browser E2E for the 10 required journeys: only login-per-role and OPD booking done; IPD, lab, radiology, OT, pharmacy dispense, insurance, financial UI journeys not run | `09` | write specs (start with journeys 9 and 10) |
| ONB-1 | P2 | Invite/join gives no hospital access; admin must separately assign ABAC scope or the user sees "not assigned to this hospital" | `e2e/52` | offer scope selection in the invite form |
| ONB-2 | P2 | Doctor invite does not create/link a DoctorProfile; dashboard shows an explicit notice until an admin links one | `e2e/52` | create/link profile from the invite flow |
| LOGIN-1 | P2 | Password+MFA roles (HospitalAdmin, MedicalSuperintendent) not browser-tested for landing; patient OTP login and forgot-password email flow not tested | — | add specs with a mail sink |
| NAV-1 | P3 | Sidebar menus are permission-filtered but still broader than role dashboards (least-privilege review pending) | `e2e/51` | review `HMS_ROLE_DEFAULTS` |
| — | P1 | Billing: cashier day-end, GST on hospital services, package billing not confirmed | `04` | verify/implement |
| — | P2 | ICU module missing | `04` | design + build |
| — | P2 | Procurement (PO/GRN/vendor) missing in HMS | `04` | reuse `src/domain/purchasing` |
| — | P2 | No DICOM/DICOMweb server integration | `11` | Orthanc adapter |
| — | P2 | Patient portal is staff-authenticated; Flutter app is a scaffold | `03`, `02` | OTP-based patient auth |
| UX-1/2 | P2 | Duplicate headers; wrapping toolbar button | screenshot | UI cleanup |
| — | P2 | FHIR: 8 of 14 requested resources missing; no OpenAPI; no CapabilityStatement | `11` | extend |
| — | P3 | AI safety tests (prompt injection, provider data-sharing) not verified | — | add tests |
| — | Info | Performance, DR/restore drill, backup restore, secret scan, legal assessments: **NOT RUN** | `10`, `15` | schedule on staging |

## Closed in this session
HMS-P0-01, -02, -03, -04 (tenant/hospital isolation), S-05 (rate-limit key spoof), stale E2E spec selectors, doctor login linking (`updateClinicalDoctor` dropped `userId`), identical dashboard for every role (now 10 role dashboards + role-aware landing).
