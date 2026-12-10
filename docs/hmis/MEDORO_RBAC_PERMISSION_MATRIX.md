# Medoro HMIS — RBAC / permission matrix

Generated from `HMS_PERMS` and `HMS_ROLE_DEFAULTS` in `src/domain/hms/permissions.ts` (2026-12-10). Regenerate when either changes.

How access is decided (`resolveHmsPerms`, `evaluateHospitalAbac`):
1. Role template below, plus per-user grants minus revokes.
2. Owner acting as Owner gets everything for **their own tenant only**.
3. ABAC narrows further by hospital/department scope (`UserHospitalAccess`).
4. Break-glass (`hms.breakglass.request`) gives time-limited patient access with a reason; every use is logged in
   `PatientRecordAccessLog` and reviewed by a holder of `hms.breakglass.review`.
5. "View as" role preview can only narrow, never widen.

Roles not yet templated (use grants on a base role until added): ICU nurse, OT coordinator, TPA desk, stores officer, HR officer,
cashier (use BillingClerk), Medoro platform admin (control plane, not in this app's tenant scope).

| Permission | Owner | MedicalSuperintendent | HospitalAdmin | Doctor | Nurse | Receptionist | Radiologist | BloodBankOfficer | BillingClerk | LabTechnician | Pathologist | MedicalRecordsOfficer | Pharmacist |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `hms.org.manage` | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `hms.hospital.manage` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
| `hms.audit.view` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  | ✓ |  |
| `hms.breakglass.request` | ✓ | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `hms.breakglass.review` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
| `hms.patient.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `hms.patient.register` | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |
| `hms.patient.edit` | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  | ✓ |  |
| `hms.patient.merge` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  | ✓ |  |
| `hms.ehr.write` | ✓ | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `hms.ehr.sign` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `hms.consent.manage` | ✓ | ✓ | ✓ | ✓ |  | ✓ |  |  |  |  |  | ✓ |  |
| `hms.doctor.manage` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
| `hms.doctor.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ | ✓ |
| `hms.opd.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |
| `hms.opd.manage` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |
| `hms.encounter.write` | ✓ | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `hms.encounter.sign` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `hms.lis.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  | ✓ | ✓ |  |  |
| `hms.lis.order` | ✓ | ✓ | ✓ | ✓ |  | ✓ |  |  |  | ✓ | ✓ |  |  |
| `hms.lis.collect` | ✓ | ✓ |  |  | ✓ |  |  |  |  | ✓ |  |  |  |
| `hms.lis.enter` | ✓ | ✓ |  |  |  |  |  |  |  | ✓ | ✓ |  |  |
| `hms.lis.verify` | ✓ | ✓ |  |  |  |  |  |  |  |  | ✓ |  |  |
| `hms.pharmacy.view` | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  | ✓ |
| `hms.pharmacy.dispense` | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  | ✓ |
| `hms.pharmacy.controlled` | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  | ✓ |
| `hms.ipd.view` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |
| `hms.ipd.admit` | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `hms.ipd.discharge` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `hms.er.triage` | ✓ | ✓ |  | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |
| `hms.nursing.write` | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `hms.ris.view` | ✓ | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |
| `hms.ris.verify` | ✓ | ✓ |  |  |  |  | ✓ |  |  |  |  |  |  |
| `hms.ot.view` | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `hms.ot.manage` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `hms.bloodbank.view` | ✓ | ✓ | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |
| `hms.bloodbank.manage` | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |
| `hms.billing.view` | ✓ | ✓ | ✓ |  |  | ✓ |  |  | ✓ |  |  |  |  |
| `hms.billing.manage` | ✓ | ✓ | ✓ |  |  | ✓ |  |  | ✓ |  |  |  |  |
| `hms.billing.refund` | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `hms.beneficiary.manage` | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |
| `hms.insurance.manage` | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |
| `hms.stores.manage` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
| `hms.services.manage` | ✓ | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |
| `hms.grievance.manage` | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |
| `hms.command.view` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
| `hms.ai.use` | ✓ | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |
| `hms.sync.manage` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
