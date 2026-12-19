> Historical baseline. See the [release audit](RELEASE_AUDIT.md) for current implementation, deployment limits and remaining work.

# Medoro ABDM implementation report

**Decision — continue sandbox development. Neither product is ready for NHA submission or production.** The owner reports business approval and M1 open for both applications, with M2 and M3 awaiting prerequisites. These states have not been independently verified. No deployment or submission was made.

## Product findings

| Product | Existing capabilities | Added locally | Remaining work |
| --- | --- | --- | --- |
| Medoro Pharmacy · APP-2026-17570 | Customer profiles, branch permissions, sales and attached prescriptions. No ABDM client found | Optional OTP linking of an existing customer in Parties. Branch counts in Privacy & data | Confirm applicable NHA cases. Complete enrollment, profile, dispensing and approved exchange workflows. Retail transactions stay independent |
| Medoro HMS · APP-2026-17569 | UHID, optional ABHA fields, duplicate matching, preregistration, patient consent, generic FHIR collection and HFR reference. No verified ABHA state found | Format checks, number matching across formats, address entry, masked chart label, sandbox chart linking, administrator counts and local prescription draft | Enrollment, scan and share, profile updates, workflows across clinical departments, HFR/HPR verification, care context linking, FHIR validation, HIP and HIU exchange |

Both products use the existing server and PostgreSQL database. No patient or staff authentication store was added. The existing QR contains local UHID data. It cannot establish an ABDM identity. Existing patient consent and emergency access are local controls. The general FHIR collection is unsuitable for direct ABDM release. The existing outbox lacks an ABDM dispatcher. No ABDM callback route was exposed.

The Windows Tauri application loads the server UI when online. Offline billing stays independent. The Flutter client now has HTTPS session helpers for online status, request and verification. Its role screens lack a complete authenticated registration workflow. Native verification UI, native builds, device scanning and real-device tests remain outstanding. No certification claim was added to the public website.

## Data flow

```mermaid
flowchart LR
  P[Pharmacy customer] --> A[Authenticated identity API]
  H[HMS chart] --> A
  A --> B[Product and facility authorization]
  B --> C[Consent and rate limits]
  C --> D[(PostgreSQL challenge)]
  C --> E[Sandbox gateway and certificate]
  E --> F[Mobile OTP and account check]
  F --> G[Profile match]
  G --> D
  D --> I[Scoped status and withdrawal]
```

## API and storage

POST /api/abdm/identity accepts JSON with product hospital or pharmacy and local subject id. The session determines tenant, actor and facility. All responses use no-store. The route supports the following operations.

| Action | Additional input | Effect |
| --- | --- | --- |
| status | None | Local linked and changed flags |
| send | consent true, number, optional method mobile, abha-number or abha-address, address for the latter | Requests mobile OTP and returns an opaque five-minute challenge |
| verify | challenge and six-digit otp | Consumes once, checks account and profile and stores an encrypted local link |
| unlink | confirmed true | Withdraws the local link, without changing the national account |

The [v3 API reference](https://docs.abdm.gov.in/docs/hiecm/v3/api) and [M1 collection](https://docs.abdm.gov.in/postman/hiecm-m1.postman_collection.json) informed the contracts. Gateway POST /api/hiecm/gateway/v3/sessions issues an operation-scoped token. Under /abha/api/v3 the client obtains profile/public/certificate, calls profile/login/request/otp and profile/login/verify, selects profile/login/verify/user for saved-mobile login and fetches profile/account. Address login uses phr/web/login/abha/search, request/otp and verify under that prefix, followed by phr/web/login/profile/abha-profile. A matching active profile and supplied ABHA number are required. The sandbox address variant currently accepts the @sbx suffix only. Verify actual response names, status values and identifier formatting before evaluation.

POST /api/abdm/connection takes only facilityId. Pharmacy users administrators and HMS organization managers can use the sandbox panel to verify a session and the ABHA encryption certificate. The server checks the tenant, active facility, approval and rate limit and records the outcome in the existing audit chain. The test stops before patient lookup.

The HMS standard registration screen can read a sandbox QR image locally, with consent and review before applying fields. It accepts a limited JSON profile format. It cannot establish verified status or issue a Scan and Share token. The image stays on the device.

The local M2 module builds a prescription draft and deterministic care-context reference from scoped signed HMS data. M3 has an offline, single-provider prescription consent request builder and a scope, purpose, time, revocation and erasure check. Neither module sends clinical data. Missing capabilities include trusted consent artefact ingestion, callback authentication and replay handling, durable exchange jobs, transfer encryption, reconciliation, record retrieval and a clinician viewer.

## Change inventory

- Added src/server/abdm/{config,gateway,identity,vault,exchange,abdm.test}.ts, src/lib/abha.ts, src/app/api/abdm/identity/route.ts, src/components/abdm-link.tsx and src/components/abdm-status.tsx.
- Updated HMS admin, patient list and chart, patient contracts, duplicate matching and preregistration validation. Updated Pharmacy Parties and Privacy pages and the mobile HMS API client.
- Added AbdmSession in prisma/schema.prisma and migrations 20270303000000_abdm_identity, 20270304000000_abdm_boundaries and 20270305000000_abdm_rls. They add foreign keys, scoped uniqueness, ownership triggers, erasure handling and RLS. The existing cron tick expires pending challenges.
- Added render.abdm.yaml, a separate sandbox Blueprint. Updated render.yaml, .env.example, next.config.ts, instrumentation, env checks, cron handlers, package manifest, dependency lock, deployment guides and HMS roadmap. Removed vercel.json and scripts/vercel-build.sh. Service-worker headers now come from Next.js. Legacy host compatibility remains in unrelated modules.
- Added PostgreSQL tests and e2e/abdm.spec.ts. Adjusted the import test to await debounced search navigation and the HR promotion test to set its clock before scheduling. Added Render environment coverage.
- See [Render setup and variables](PRODUCTION_ONBOARDING_GUIDE.md), [security review](SECURITY_READINESS_REPORT.md), [129-case matrix](MILESTONE_REQUIREMENTS_MATRIX.md), [demonstration and FHIR report](SANDBOX_TEST_REPORT.md) and [owner submission steps](NHA_SUBMISSION_CHECKLIST.md).

## Verification

Local stack included Node 22, pnpm 10.28, Next 16.4.6, React 19.3.1, TypeScript 5.9.3, Tailwind 4.3.5, Prisma 6.19.3, PostgreSQL 16, Zod 4.6.7 and Vitest 5.1.0.

![Local disabled Pharmacy panel, synthetic test database](pharmacy-local.png)

| Check | Observed outcome |
| --- | --- |
| Dependency resolution | Frozen pnpm install in a clean directory with lifecycle scripts disabled. Prisma generation tested separately |
| Security | pnpm audit found no known vulnerabilities in the updated lockfile after patching semver, minimatch and Vite |
| Database | Prisma validation succeeded. All 127 migrations applied in isolated PostgreSQL databases. No production changes |
| Type checking | pnpm typecheck passed with a larger Node heap after the default heap was exhausted |
| Lint | pnpm lint reported no errors and four unused test parameters. After removing those warnings, targeted ESLint passed |
| Targeted Vitest | 38 tests passed for ABDM, environment checks, security, HR, purchasing and voids. 14 passed for hosting, FHIR consent and HMS foundation. Six operations checks passed |
| Playwright | 20 of 21 browser checks passed initially. The import test passed after waiting for search navigation, alongside repeated setup and Pharmacy status checks. Covered MFA, stock, purchasing, POS, returns, accounting and user controls. No live OTP was sent |
| Render-style build | NEXT_OUTPUT=standalone pnpm build succeeded. Turbopack emitted eight dynamic filesystem tracing warnings. The Docker image and a live Render deploy were not tested |
| Full Vitest run | 1,702 passed, seven failed and five skipped across 275 files. This run began before the final migrations and test updates. Row security and migration readiness checks failed on the earlier database, the HR promotion fixture depended on the current date and two setup hooks timed out |
| Final rerun | After adding sandbox connection checks and QR decoding, all 63 targeted tests in 13 files passed together, including every file with a failure or skip above. The entire suite was not rerun on this final revision |

The standalone build and two Playwright checks passed again after the final changes. These covered first-run setup, MFA enrollment and the disabled Pharmacy panel. The tests used isolated databases and simulated gateway responses. Native Flutter and Windows builds, all browser scenarios outside the selected specs, actual payments and live service integrations remain unverified. The default development database was left intact. Apply pending migrations before starting an existing installation.

## Outstanding owner actions

Confirm both portal checklists and issued credential scopes. Configure an isolated test service in Render using the guide above and obtain permission for the relevant identity and registry workflows. Confirm residency, retention and security assessment requirements. Complete the remaining engineering and evidence work before requesting review, then follow the product-specific submission checklist. No secrets should be sent through chat.
