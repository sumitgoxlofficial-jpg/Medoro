# Medoro HMS — Phase 1 & Phase 2 Design Notes

## 1. Non-Destructive Integration with Existing Medoro
- Existing `Tenant`, `Branch`, `Role`, `User`, `Doctor`, `FileObject`, `AuditEvent`, and `Sequence` tables remain backwards-compatible.
- Existing `/app/*` (Pharmacy), `/dist/*` (Distribution), `/portal/*` (Chemist Portal), and `/staff/*` (Control Plane & Internal HRMS) continue running unchanged.
- `HospitalOrganization` maps 1:1 to a `Tenant` (`tenantId`), enabling reuse of Medoro's Argon2id auth, TOTP MFA, session management, hash-chained `AuditEvent`, `FileObject` vault/storage, and tenant-isolation testing.

## 2. Phase 1: Multi-Hospital Foundation, IAM, ABAC & Audit
- **Hierarchy:** `HospitalOrganization` → `Hospital` (optionally linked to `Branch`) → `HospitalBuilding` → `HospitalDepartment`.
- **RBAC + ABAC (`src/domain/hms/permissions.ts`):**
  - HMS permission keys cover `hms.org.manage`, `hms.hospital.manage`, `hms.audit.view`, `hms.breakglass.request`, `hms.breakglass.review`, `hms.patient.view`, `hms.patient.register`, `hms.patient.edit`, `hms.patient.merge`, `hms.ehr.write`, `hms.ehr.sign`, `hms.consent.manage`, `hms.doctor.manage`, `hms.doctor.view`.
  - `UserHospitalAccess` scopes each user to specific `hospitalId` + `departmentIds` (`organization | hospital | department` scope) and controls `canBreakGlass`.
- **Break-Glass Emergency Access:**
  - Time-bounded (15–240 minutes), requires clinical reason & emergency context, writes `BreakGlassAccess`, `PatientRecordAccessLog`, and `AuditEvent`.
  - Requires supervisory review (`reviewBreakGlass`).
- **Immutable Record Access History:**
  - `PatientRecordAccessLog` has a PostgreSQL `BEFORE UPDATE OR DELETE` trigger (`medoro_block_change()`), ensuring no record access audit entry can be altered or deleted.

## 3. Phase 2: Patient, Doctor & Core EHR
- **UHID Generation:** Per-organization, per-year sequence row locked `FOR UPDATE` via `src/server/sequence.ts` (`UHID:<orgCode>:<YYYY>` → `<ORG>-<YYYY>-000001`).
- **Duplicate Detection:** Deterministic scoring across normalized phone, ABHA number, employee health ID, Aadhaar last-4 + DOB, and name + DOB/gender.
- **Approval-Gated Patient Merge:** `requestPatientMerge` creates a pending request; `approvePatientMerge` requires `hms.patient.merge` permission, transfers allergies, medical history, consents, documents, and family links to the target patient, marks the source patient `merged` (`mergedIntoPatientId`), and writes immutable audit records without deleting clinical history.
- **Versioned Clinical History:** Signed `PatientMedicalHistory` rows cannot be overwritten; amendments create a new version (`version + 1`, `supersedesId`) with full provenance.
- **Clinical Doctor Profiles & Schedules:** `DoctorProfile` stores NMC/State Medical Council credentials, HPR ID, specialization, department assignment, fee structure, and `DoctorHospitalSchedule` weekly OPD slot templates, with optional `legacyDoctorId` linking to the existing Pharmacy `Doctor` master.
