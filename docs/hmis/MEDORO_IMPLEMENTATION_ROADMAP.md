# Medoro HMIS — Implementation inventory & roadmap

Audit date: 2026-12-10, branch `claude/wonderful-cerf-c0ioiu` on top of `main@99a8650`.
"Verified" below means a test in this repository was **run in this audit** against PostgreSQL 16 (see
[Testing strategy](MEDORO_TESTING_STRATEGY.md) for the command and result). Earlier claims in `docs/hms/audit/*` that were
not re-run are marked *Needs validation*.

## 1. What the repository is

One Next.js 16 / React 19 / TypeScript / Prisma 6 / PostgreSQL 16 codebase holding several products:

| Product | Entry | Notes |
|---|---|---|
| Medoro Pharmacy (retail) | `/app`, `/counter` | Mature; separate from the HMIS internal pharmacy |
| Medoro Distribution | `/dist`, `/portal` | Wholesale ERP |
| Medoro HRMS (Medoro's own staff) | `/staff/*` | Not hospital HR |
| **Medoro HMIS** | `/hms/*`, `/api/hms/v1/*`, `/hospital/*` | Subject of this inventory |
| Operating-partner portal | `/operating-partner` | Medoro sales partners, **not** hospital partners |

Tenancy: every hospital is a `Tenant` with one `HospitalOrganization` and one or more `Hospital` facilities.

## 2. HMIS module inventory

| Module | Code | Status | Evidence / gap |
|---|---|---|---|
| Org, facilities, departments, buildings | `src/domain/hms/org`, `/hms/admin` | Working | `hms-phase1-2.test.ts` |
| Staff IAM, HMS permissions, ABAC, break-glass | `src/domain/hms/permissions.ts`, `context.ts` | Working | `hms-enterprise-hardening.test.ts` |
| Patient registration, UHID, duplicate review & merge, consent, family access | `src/domain/hms/patient` | Working | `hms-phase1-2.test.ts` |
| Doctor master & schedules | `src/domain/hms/doctor` | Working | `hms-phase1-2.test.ts` |
| OPD appointments, walk-in, tokens, display board | `src/domain/hms/opd` | Working (backend); reschedule/no-show UI *Needs validation* | `hms-phase3.test.ts` |
| Public pre-registration (`/hospital/preregistration`) | `src/domain/hms/preregistration` | Partial | Contracts tested; DB E2E in `e2e/50-hms.spec.ts` not run here |
| Doctor desk / EMR (SOAP versions, sign, amend, e-Rx) | `src/domain/hms/encounter` | Working | `hms-phase4.test.ts` |
| Emergency / casualty, MLC | `src/domain/hms/ipd` | Partial | Triage + IPD conversion; ambulance dispatch not structured |
| IPD, beds (row-locked), transfers, rounds, discharge | `src/domain/hms/ipd` | Working (core) | `hms-phase6-12.test.ts` |
| Nursing (vitals, MAR, I/O, handover) | `src/domain/hms/ipd` | Partial | Fall-risk / pressure-injury / wound forms missing |
| ICU dedicated module | — | Missing | ICU is a ward type; no ventilator/infusion charts |
| LIS (catalogue, samples, QC, verify, critical alerts, ASTM/HL7 parse) | `src/domain/hms/lis` | Working | `hms-phase4.test.ts`; analyzer hardware *Needs validation* |
| Radiology / RIS, PACS link | `src/domain/hms/clinical-ops` | Partial | No PACS server; viewer link only. DICOM *Needs validation* |
| OT & anaesthesia | `src/domain/hms/clinical-ops` | Partial | WHO checklist, implants; anaesthesia chart minimal |
| Blood bank | `src/domain/hms/clinical-ops` | Working (core) | ABO/Rh compatibility tested |
| Internal pharmacy (FEFO, interactions, controlled register) | `src/domain/hms/pharmacy` | Working | `hms-phase5.test.ts` |
| Billing, payments (immutable), refunds, tariffs | `src/domain/hms/billing` | Working | Immutability trigger in migration `20270117…` |
| Insurance / TPA | `src/domain/hms/billing` | Partial | Claim records; no external TPA exchange |
| Procurement & stores | `src/domain/hms/operations` | Partial | Store stock; no indent→PO→GRN approval chain for hospital stores |
| MRD | `src/domain/hms/operations` | Partial | Birth/death register, access log; no retention/legal-hold engine |
| Hospital HR / roster | `HmsStaffRoster` | Partial | Roster only; Medoro HRMS is for Medoro staff |
| Support services (CSSD, BME, diet, laundry, transport) | `src/domain/hms/operations` | Partial | CSSD cycles + diet orders structured; others are tickets |
| Patient portal (patient-authenticated) | `/hms/portal/patient` | Partial | Current page is staff-opened; no patient login |
| MIS / command centre | `src/domain/hms/command` | Partial | KPIs exist; KPI definitions now documented in product spec |
| Notifications & outbox | `src/domain/hms/notifications.ts`, `outbox.ts` | Partial | In-app + outbox relay; external channels per pharmacy integrations |
| FHIR R4 export, terminology | `src/domain/hms/fhir`, `terminology.ts` | Partial | Read-only export; terminology list curated, not licensed SNOMED |
| ABDM / ABHA | Optional registration fields and restricted sandbox OTP links | Partial | See [readiness report](../abdm/FINAL_IMPLEMENTATION_REPORT.md) |
| Hybrid sync | `src/domain/hms/sync`, `infra/onprem/sync-worker.mjs` | Partial | Append-only batches; no conflict review UI |

## 3. Platform capabilities (this change)

| Capability | Code | Status |
|---|---|---|
| Hospital-owned domain / sub-domain routing, portal separation | `src/domain/hms/platform/domain-routing.ts`, `src/proxy.ts` | Working (unit-tested); live DNS *Needs validation* |
| Path-based deployment (`/hmis`) | `NEXT_BASE_PATH` in `next.config.ts` | Needs validation (build-time option, not built in CI) |
| DNS TXT domain-ownership token | `domain-routing.ts` | Working (unit-tested); DNS lookup + admin UI Missing |
| Offline-verifiable signed HMIS licence; never blocks clinical use | `src/domain/hms/platform/hmis-licence.ts` | Working (unit-tested + CLI run) |
| Signed release manifest, artifact integrity, update gating | `release-manifest.ts`, `scripts/hmis-release.mts` | Working (unit-tested + CLI run) |
| Default-deny outbound data-flow policy, telemetry scrubber | `data-flow.ts` | Working (unit-tested); not yet called by every outbound integration |
| Tenant guards (`assertSameTenant`, `scopedWhere`, export isolation) | `tenant-guard.ts` | Working (unit-tested); adoption across all HMS services Partial |
| Admin diagnostics API | `GET /api/hms/v1/platform` | Working (typechecked); UI page Missing |
| On-prem compose (was **Broken**: app container had no code; DB/Redis published with default passwords) | `infra/onprem/docker-compose.hospital.yml` | Fixed; `docker compose config` passes; full boot *Needs validation* |

## 4. Known risks

1. **RLS:** HMS migrations `ENABLE ROW LEVEL SECURITY` but define no policies and do not `FORCE`; the app connects as owner,
   so isolation is application-layer (`tenantId` filters + guards). The staged RLS kit is `src/server/rls.ts`.
2. **No feature tiers:** pharmacy plans (`src/lib/plans.ts`) do not gate `/hms`. Keep it that way.
3. **Patient portal** lacks patient authentication — must not be exposed publicly until built.
4. **Central control plane** for *hospital* partners (applications, deployment registry, licence issuance UI) is Missing; the
   existing partner application flow is for operating (sales) partners.

## 5. Roadmap (next phases, in order)

| Phase | Work | Exit criteria |
|---|---|---|
| 2 | RLS policies for HMS tables + non-owner app role; adopt `tenant-guard` in every HMS service; cross-tenant integration tests per service | Integration test: tenant B cannot read/update/export tenant A rows through each `/api/hms/v1/*` route |
| 2 | Hospital partner control plane: application → review → approval → deployment record → licence issue | E2E onboarding test |
| 3 | Dedicated ICU charts; nursing risk assessments | Unit + E2E |
| 5 | Hospital procurement chain; MRD retention/legal hold; TPA exchange adapters | Unit + integration |
| 6 | Patient-authenticated portal (OTP/UHID+DOB), caregiver consent | Security tests (IDOR) |
| 7 | Admin UI for licence/domain/data-flow diagnostics; DNS verification job; updater that consumes signed manifests; offline update USB flow | Deployment tests on clean VM |
| 8 | ABDM sandbox (with credentials), HL7 v2 MLLP listener on edge agent, DICOMweb to a hospital PACS | Sandbox certification evidence |
| 9 | Load, restore, penetration tests; hospital UAT | Signed UAT |
