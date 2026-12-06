# Medoro Enterprise HMS — Master Repository & SAIL e-Sushrut G6i Audit

**Date:** 2026-12-06  
**Branch:** `hms/sail-esushrut-enterprise-upgrade` (based on `main` @ `7e11050`)  
**Reference Systems:** SAIL Bokaro General Hospital (C-DAC **e-Sushrut G6i**)  
- Internal SSO Reference: `https://www.bghcare.sailbsl.in/AHIMSG5/hissso/loginLogin` *(authenticated SSO portal — internal screens require human reference credentials)*  
- Public Citizen Pre-Registration Reference: `https://www.bghcare.sailbsl.in/HISCitizenServices/HISPreregistration_onlineAppointment/PreRegistrationNewServlet`

---

## 1. Existing Repository Discovery Summary

### 1.1 Technology Stack
- **Web Framework:** Next.js `16.4.6` App Router + React `19.3.1` + TypeScript strict mode (`tsconfig.json`)
- **Database & ORM:** PostgreSQL 16 (`Supabase` cloud + self-hosted Docker Compose) + Prisma `6.19.3` (`324` models in `prisma/schema.prisma`)
- **Security & Auth:** Custom HttpOnly cookie sessions (`src/server/auth.ts`), scrypt password/PIN hashing, TOTP MFA (`src/server/totp.ts`), Email-Only OTP (`src/server/otp.ts`), envelope vault encryption (`src/server/vault.ts`), per-request CSP nonce proxy (`src/proxy.ts`), SHA-256 hash-chained `AuditEvent` ledger (`src/server/audit.ts`)
- **Companion Subsystems:**
  - `agent/` (.NET Windows edge/laboratory device agent + offline queue)
  - `ai-service/` (Python local AI / voice / ONNX runtime Dockerfiles)
  - `desktop/`, `voice-engine/`, `infra/onprem/` (on-premise Docker & sync deployment)
  - `mobile/medoro_hms_app/` (Flutter scaffold — unlinked static screens; SDK absent in CI)
- **Testing:** Vitest `5.1.0` (`257` test files passing in CI #1396), Playwright `1.65.0` (`e2e/` including `e2e/50-hms.spec.ts`), `tests/integration/hms-phase6-10.test.ts`, `tests/load/hms-1000-bed-k6.js`

### 1.2 Observed Architecture Gaps vs. Master Directive
1. **Citizen Public Self-Service (`PreRegistrationNewServlet` parity):** No public unauthenticated citizen pre-registration, department/doctor schedule explorer, QR slip generation, or OTP-verified public Patient Desk lookup route exists today (`/hospital` is marketing-only; `/hms/portal/patient` requires staff auth).
2. **Standards & Interoperability (Phase 4):** No HL7 FHIR R4 API (`/api/hms/v1/fhir/r4/...`), no structured ICD-10 / LOINC / SNOMED CT terminology lookup dictionary (`EncounterDiagnosis.icdCode` & `LabTestCatalog.loincCode`), and no live ABDM gateway client (credentials blocked).
3. **Architecture & Resilience (Phase 4):** No Redis/cache abstraction (`src/server/cache.ts`), no transactional `HmsOutboxEvent` durable event outbox + cron relay in `src/server/cron.ts`, and no OpenTelemetry trace span helper.
4. **Point-of-Care Voice & AI Safety (Phase 5):** AI Assist exists only on `/hms/command-centre`, not embedded directly inside `/hms/doctor-desk/[encounterId]` with Hindi/English Web Speech dictation or automated drug-interaction / lab-trend alerting.
5. **Hospital Support & Clinical Depth (Phase 3):**
   - CSSD sterilization cycles, Therapeutic Dietary orders, Biomedical Preventive Maintenance, Ambulance trip dispatch, ISBAR nursing shift handovers, Blood transfusion adverse reactions, OT anesthesia/implants, and Hospital Patient Enquiry / Bed Availability lookup are either generic `HospitalServiceTicket` text strings or lack structured clinical fields/workflows.
6. **Bilingual EN/हिंदी UI Coverage (Phase 8):** HMS shell (`HmsShell`) does not expose the `EN / हिंदी` language selector available in the public header.

---

## 2. Phase 2 — SAIL Bokaro General Hospital (e-Sushrut G6i) Feature Comparison Matrix

> Note: Publicly documented C-DAC e-Sushrut G6i & BGH Care workflows are compared directly below. Screens behind `https://www.bghcare.sailbsl.in/AHIMSG5/hissso/loginLogin` require authenticated SAIL employee/staff credentials and are explicitly marked **Requires Human Reference Access** rather than fabricated.

| Area | SAIL BGH e-Sushrut G6i Workflow | Current Medoro HMS Equivalent | Gap / Target Upgrade |
|---|---|---|---|
| **SSO / Staff Login** | `AHIMSG5/hissso/loginLogin` role-based hospital portal *(behind auth)* | `/signin?next=/hms` (Email+Password+TOTP for Admin/MS; Employee ID+PIN for clinical staff) | **Pass (Internal Auth)**; document `AHIMSG5` internal screens as Human Reference Needed |
| **Public Citizen Pre-Registration** | `PreRegistrationNewServlet`: Hospital/Dept selection, demographic entry, temporary Pre-Reg No & QR, online OPD slot booking | **Missing** (no public patient pre-registration endpoint) | Build `/hospital/preregistration` + `/api/public/hospital/preregistration` |
| **Public Patient Desk Portal** | BGH Care Patient Desk: Employee No / Mobile No + DOB / Email OTP login for past episodes, lab reports & Rx *(public docs)* | `/hms/portal/patient` requires internal staff login | Build public Patient Self-Service Portal (`/hospital/patient-portal`) via Email OTP / UHID+DOB |
| **Patient Registration & CR/UHID** | Central Registration (CR No), duplicate checks, ABHA Scan & Share QR, category/beneficiary tagging | UHID (`formatUhid`), duplicate scoring, merge approvals, QR card, consents, family access | Add public pre-reg -> permanent UHID conversion at OPD counter |
| **OPD & Queue Management** | Token QMS, priority queues, waiting room display, online booking, rescheduling, referral | Full OPD slot generator, walk-in, priority queue tokens, `/hms/opd/display` board | Wire UI reschedule / skip / no-show actions cleanly in `opd/view.tsx` |
| **Doctor Desk & Voice** | C-DAC Dr. Desk with SOAP notes, investigation routing, e-Rx, voice dictation | `/hms/doctor-desk/[encounterId]` + SOAP versioning + allergies + e-Rx + printable summary | Embed ICD-10 picker, Hindi/English Voice Dictation & AI SOAP/Summary draft directly in Doctor Desk |
| **Emergency / Casualty** | MLC flagging, triage categories, ambulance arrival, ED transfer to IPD/ICU | `EmergencyVisit` triage levels (`red_resuscitation`..`blue`), MLC flag, IPD escalation | Add ambulance dispatch & ER closure workflow in IPD/ER UI |
| **IPD / ADT & Nursing** | Admission, bed allocation, ward transfer, nursing vitals, MAR, IO chart, handover, discharge | `HospitalWard`, `HospitalBed` `FOR UPDATE` locking, nursing MAR/vitals, critical alerts, discharge | Add structured **ISBAR Shift Handover** & **Inpatient Diet Order** workflow |
| **Laboratory (LIS)** | Test catalogue, sample barcodes, analyzer ASTM/HL7, QC, Pathologist sign-off, critical alerts | Complete catalog, barcodes, ASTM/HL7 ingest (`analyzer-adapter.ts`), QC, SHA-256 verified reports | Add **LOINC** coding support + FHIR `DiagnosticReport` / `Observation` export |
| **Radiology (RIS / PACS)** | Modality orders (X-Ray/CT/MRI/USG), accession UID, PACS viewer link, verified impressions | `RadiologyStudy`, `/hms/clinical-ops/pacs/[studyId]` viewer, reporting & verification | Upgrade DICOMweb WADO-RS / OHIF external launch + DICOM metadata view |
| **Blood Bank** | Donor registry, component separation, TTI screening, ABO/Rh compatibility, crossmatch & reaction monitoring | Donor registry, collection, TTI screening, compatibility matrix, crossmatch issue | Add **Transfusion Vitals / Adverse Reaction Reporting** + TTI reactive modal option |
| **OT & Anesthesia** | OT suite booking, WHO surgical safety checklist, anesthesia notes, implants, post-op care | `OtRoom`, `OtSchedule`, WHO checklist, start/complete surgical progress | Add Pre-Op Anesthesia type/fitness, Surgical Implant tracking & editable Post-Op notes |
| **Billing, Insurance & PSU Benefits** | Cash/UPI/Card, tariff plans, SAIL employee/retiree/dependent rules, referrals, TPA claims | `HospitalInvoice`, `FOR UPDATE` payments/refunds, `HospitalPayment_immutable`, Razorpay, printable receipt, `EmployeeBeneficiary` rules & TPA | Already strong; add `/hms/services` Patient Enquiry & Deposit/Advance clarity |
| **CSSD, Dietary, Laundry, MRD, Stores & BMW** | Dedicated sterilization autoclaves, therapeutic diets, MRD archiving, stores & biomedical assets | Generic `HospitalServiceTicket` + `HospitalStoreItem` + append-only `BirthDeathRecord` | Add structured CSSD Sterilization Batch, Therapeutic Diet Order, Biomedical PM, and Patient/Bed Enquiry API/UI |
| **Standards & Architecture** | ABDM/ABHA, HL7 FHIR R4, ICD-10/LOINC/SNOMED, distributed tracing & outbox | Local ABHA strings & SHA-256 sync only | Implement **FHIR R4 API**, **Terminology API (ICD-10/LOINC/SNOMED)**, **`HmsOutboxEvent`**, **Redis/LRU Cache**, and **Trace Context** |

---

## 3. Prioritized Dependency Implementation Plan

1. **Tier 1 — Core Platform Infrastructure & Standards (Phase 4):**
   - `prisma/migrations/20270118000000_hms_enterprise_outbox_and_clinical_depth` (additive migration for `HmsOutboxEvent`, structured clinical fields on `IpdDietaryOrder`, `IsbarHandover`, `BloodTransfusionReaction`, `OtAnesthesiaImplants`, `CssdSterilizationCycle`, `PreRegistrationRequest`).
   - `src/server/cache.ts` (Upstash/Redis REST + in-memory fallback cache adapter).
   - `src/domain/hms/outbox.ts` + wire into `src/server/cron.ts` and transactional producers.
   - `src/domain/hms/terminology.ts` (ICD-10, LOINC, SNOMED CT search & mapping) + `/api/hms/v1/terminology`.
   - `src/domain/hms/fhir/service.ts` + `/api/hms/v1/fhir/r4/[resource]` (FHIR R4 `Patient`, `Encounter`, `Observation`, `DiagnosticReport`, `MedicationRequest` exporter).
2. **Tier 2 — Public Citizen Portal & Clinical Module Upgrades (Phase 2 & 3):**
   - Public SAIL-parity Citizen Pre-Registration & Enquiry Portal (`/hospital/preregistration` + `/api/public/hospital/preregistration`) + QR slip + staff conversion in `/hms/opd`.
   - Doctor Desk (`src/app/hms/doctor-desk/[encounterId]/view.tsx`): Embedded ICD-10 lookup, Bilingual EN/HI Web Speech dictation, and inline AI SOAP/Summary draft trigger.
   - IPD/Nursing (`ipd/`), Clinical Ops (`clinical-ops/` for TTI reactive + Transfusion reactions + Anesthesia/Implants/Post-op note editing), and Support Services (`operations/` & `/hms/services` for Dietary, CSSD cycles, MRD, Biomedical PM, Patient/Bed Enquiry).
3. **Tier 3 — UI Localization, Security Verification & Testing (Phase 5–9):**
   - EN / हिंदी UI switcher inside `HmsShell` (`src/components/hms/hms-shell.tsx`).
   - Expanded unit tests (`hms-sail-enterprise.test.ts`), Postgres integration specs, `e2e/50-hms.spec.ts` additions, clean `lint`, `typecheck`, `vitest`, CI/CodeQL verification, and updated reports in `docs/hms/audit/*`.
