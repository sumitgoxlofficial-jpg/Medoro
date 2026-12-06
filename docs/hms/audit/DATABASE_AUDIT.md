# Medoro HMS — Database Architecture & Migration Audit

**Engine:** PostgreSQL 16 (Prisma `6.19.3`, `prisma/schema.prisma`)  
**Total Schema Models:** `324`  
**Live Production RLS (`medoro-production` / `dckgdlraaoxlnvdwluax`):** `325` public tables with RLS enabled (`0` `0011_function_search_path_mutable` warnings).

## 1. Existing HMS Migrations (`prisma/migrations/202701*`)
- `20270107000000`–`20270115000000`: Phases 1–12 core HMS tables (Org/Hospital/Building/Department/ABAC/BreakGlass, Patient/Allergy/History/Consent/Merge, Doctor/OPD/Encounter, LIS/QC/Alerts, Pharmacy Bridge, IPD/ER/Nursing, RIS/OT/BloodBank, Billing/Tariffs/Beneficiaries/TPA, Stores/Services/MRD/Grievance/Roster, AI/Sync).
- `20270116000000_hms_tenant_product_and_function_search_path`: Allows `hospital` / `hms` tenant product values and locks `public.medoro_block_delete()` `search_path = ''`.
- `20270117000000_hms_hospital_payment_immutability`: Appends `HospitalPayment_immutable` (`BEFORE UPDATE OR DELETE`) trigger protecting financial ledger integrity.

## 2. Additive Migration Planned (`20270118000000_hms_sail_enterprise_depth`)
To preserve all production rows and existing retail/distribution/HRMS tables safely with zero destructive alters:
1. **`HmsOutboxEvent`** — Transactional outbox (`tenantId`, `hospitalId`, `aggregateType`, `aggregateId`, `eventType`, `payloadJson`, `status` [`pending` | `dispatched` | `failed`], `attempts`, `nextRetryAt`, `lastError`, `dispatchedAt`).
2. **`OpdPreRegistration`** — Citizen self-registration & online OPD slip (`tenantId`, `hospitalId`, `departmentId`, `doctorId`, `preRegNo`, `patientName`, `gender`, `dob`, `phone`, `email`, `abhaNumber`, `preferredDate`, `slotStartTime`, `chiefComplaint`, `convertedPatientId`, `convertedAppointmentId`, `status`).
3. **`IpdDietaryOrder`** — Inpatient therapeutic diet orders (`tenantId`, `hospitalId`, `admissionId`, `patientId`, `dietType`, `caloriesKcal`, `allergiesNote`, `mealSchedule`, `status`, `prescribedBy`).
4. **`ClinicalShiftHandover`** — Structured ISBAR inpatient nursing/doctor shift handover (`tenantId`, `hospitalId`, `admissionId`, `patientId`, `shiftName`, `situation`, `background`, `assessment`, `recommendation`, `handedOverBy`, `acceptedBy`).
5. **`BloodTransfusionReaction`** — Transfusion administration monitoring & adverse reaction trace (`tenantId`, `hospitalId`, `issueId`, `patientId`, `vitalsBefore`, `vitalsAfter`, `reactionSeverity`, `symptoms`, `actionTaken`, `reportedBy`).
6. **`CssdSterilizationCycle`** — Dedicated autoclave cycle, biological indicator QC & pack sterility tracking (`tenantId`, `hospitalId`, `cycleNo`, `autoclaveUnit`, `packSummary`, `temperatureC`, `pressurePsi`, `durationMinutes`, `bioIndicatorPassed`, `status`, `operatorName`).
7. **Non-breaking nullable columns:** `OtSchedule.anesthesiaType`, `OtSchedule.implantsUsed`, `EncounterDiagnosis.codingSystem` (`ICD-10`/`SNOMED`), `LabTestCatalog.loincCode`.
8. **PostgreSQL RLS Policies:** All new tables enable `ROW LEVEL SECURITY` cleanly with tenant-isolation policies matching existing Supabase conventions.
