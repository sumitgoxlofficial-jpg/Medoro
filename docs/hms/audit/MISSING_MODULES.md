# Medoro HMS — Missing Modules & SAIL e-Sushrut G6i Parity Backlog

## Priority P0 (Must Build for SAIL G6i Parity & Enterprise Directive)
1. **Public Citizen Pre-Registration & Online OPD Appointment Portal (`/hospital/preregistration` + `/api/public/hospital/preregistration`)**
   - Unauthenticated citizen flow matching SAIL `PreRegistrationNewServlet`: choose active Hospital Unit & Department, inspect active Doctors & OPD schedules, submit demographic details (or look up by phone + OTP / Pre-Reg slip), issue printable `PREREG-YYYY-NNNNNN` token + QR code, and confirm conversion inside `/hms/opd` counter!
2. **HL7 FHIR R4 Interoperability & Clinical Terminology (`src/domain/hms/fhir/`, `terminology.ts`)**
   - `GET /api/hms/v1/fhir/r4/patient/[id]` (FHIR R4 `Bundle` containing `Patient`, `Encounter`, `Observation`, `DiagnosticReport`, `MedicationRequest`).
   - Curated `ICD-10`, `LOINC`, and `SNOMED CT` clinical code directory + `/api/hms/v1/terminology` API wired into Doctor Desk Diagnosis & LIS Catalog!
3. **Durable Transactional Event Outbox & Redis/LRU Cache (`src/domain/hms/outbox.ts`, `src/server/cache.ts`)**
   - Additive `HmsOutboxEvent` PostgreSQL table (`prisma/migrations/20270118000000_...`) written inside clinical/billing transactions and drained safely by `src/server/cron.ts` + `/hms/command-centre`.
   - `src/server/cache.ts` supporting Upstash Redis REST / `REDIS_URL` with safe in-memory TTL fallback and explicit invalidation on schedule/dashboard mutations.

## Priority P1 (Clinical Workflow Completeness Across SAIL Modules)
4. **Voice-Enabled Doctor Desk with Inline AI Assist (`src/app/hms/doctor-desk/[encounterId]/view.tsx`):**
   - Browser Web Speech API dictation (`en-IN` and `hi-IN` Hindi/English dictation), one-click **Generate AI SOAP Draft** (`isDraft: true`, audit logged), and **ICD-10 Diagnosis Search Picker**.
5. **IPD / Nursing Shift Handover & Dietary Orders (`src/domain/hms/ipd/`, `/hms/ipd`):**
   - Structured **ISBAR Nursing/Doctor Shift Handover** model & UI.
   - **Inpatient Therapeutic Dietary Orders** & ward kitchen summary view (`IpdDietaryOrder`).
6. **Blood Bank Transfusion Reactions & OT Anesthesia/Implants (`src/domain/hms/clinical-ops/`):**
   - Transfusion vital/adverse reaction log (`BloodTransfusionReaction`), TTI Reactive option in screening modal, OT anesthesia type/implants & editable post-op notes.
7. **CSSD Sterilization Cycles & Biomedical Preventive Maintenance (`src/domain/hms/operations/`, `/hms/services`):**
   - Dedicated autoclave sterilization cycle tracking (`cssd_cycle` / status transitions), ambulance dispatch details, patient grievance resolution modal text (replacing hardcoded strings), and **Hospital Bed & Doctor Enquiry Desk**.
8. **OPD UI Completeness (`src/app/hms/opd/view.tsx`):**
   - Wire Reschedule modal, Skip / No-Show token buttons, and Pre-Registration Slip Conversion (`PREREG-...` -> OPD Appointment + UHID!).
9. **Bilingual EN / हिंदी Toggle inside `HmsShell` (`src/components/hms/hms-shell.tsx`):**
   - Add persistent language selector (`EN` / `हिंदी`) translating primary HMS navigation & portal labels cleanly.

## Priority P2 / External Dependencies (Documented Boundaries)
- **Live ABDM M1/M2/M3 Sandbox & Aadhaar OTP:** Requires NHA/UIDAI organizational client certificates and sandbox keys (`BLOCKED`).
- **Live PACS Orthanc DICOMweb Pixel Server & Serial RS-232 / TCP MLLP Hardware:** Implemented via configurable WADO/OHIF endpoint + `agent/` edge bridge; live hardware requires on-premise hospital deployment (`BLOCKED`).
- **Authenticated Internal `AHIMSG5/hissso/loginLogin` SAIL Screens:** Requires human reference access (`NOT TESTED`).
- **Mobile APK Build (`mobile/medoro_hms_app`):** Requires Flutter/Android SDK (`BLOCKED`).
