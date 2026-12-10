# Medoro HMIS — Database schema

Source of truth: `prisma/schema.prisma` (HMS section begins at `model HospitalOrganization`) and migrations
`prisma/migrations/20270107000000_hms_phase1_phase2_foundation` … `20270118000000_hms_sail_enterprise_depth`.
No schema change in this audit.

## Domains and key models
| Domain | Models | Integrity rules |
|---|---|---|
| Organisation | HospitalOrganization, Hospital, HospitalBuilding, HospitalDepartment, HospitalWard, HospitalBed | `tenantId` everywhere; `(tenantId, code)` unique |
| Access | UserHospitalAccess, BreakGlassAccess, PatientRecordAccessLog | access log append-only |
| Patient / MPI | Patient, PatientDocument, PatientMedicalHistory, PatientAllergy, PatientConsent, PatientFamilyAccess, PatientMergeRequest | merges via approved request, never automatic |
| OPD | DoctorProfile, DoctorSchedule, OpdAppointment, OpdQueueToken, OpdPreRegistration | slot booking atomic |
| EMR | ClinicalEncounter, ClinicalNoteVersion, EncounterDiagnosis, PrescriptionOrder/Line, ClinicalReferral | note versions immutable once signed (hash) |
| LIS | LabTestCatalog, LabTestParameter, LabReferenceRange, LabOrderRequest, LabSample, LabSampleEvent, LabQcRun, LabResultVersion, LabResultItem, LabCriticalAlert | results versioned; verified ≠ entered |
| Radiology / OT / Blood | RadiologyOrderRequest, RadiologyStudy, OtRoom, OtSchedule, BloodDonor, BloodUnit, BloodCrossmatchIssue, BloodTransfusionReaction | |
| IPD / ER / nursing | EmergencyVisit, IpdAdmission, BedTransfer, DoctorRoundNote, NursingRecord, IpdDietaryOrder, ClinicalShiftHandover | bed allocation `SELECT … FOR UPDATE` |
| Pharmacy | HospitalPharmacyDispense, DrugInteractionRule, ControlledMedicineLog (+ retail Batch/Medicine) | FEFO; controlled log append-only |
| Billing / TPA | HospitalTariffPlan, HospitalServiceItem, HospitalInvoice/Line, HospitalPayment, BeneficiaryCategoryRule, EmployeeBeneficiary, ReferralAuthorization, InsuranceTpaProvider, InsuranceClaim | `HospitalPayment` immutable trigger; refunds are new rows |
| Operations | HmsStaffRoster, HospitalStore/Item/Stock, HospitalServiceTicket, CssdSterilizationCycle, BirthDeathRecord, PatientGrievance | |
| Platform | HmsNotification, HmsOutboxEvent, SyncNode, HybridSyncBatch, AiAssistanceLog, AuditEvent (hash chain) | outbox written in the same transaction |

## Conventions
- UUID primary keys; `createdAt`/`updatedAt`; `version` for optimistic locking where concurrent edits matter.
- Soft delete only for masters (`active=false`). Clinical and financial rows are never hard-deleted.
- Every new table: tenantId + composite indexes leading with tenantId + RLS enabled + a rollback script in `scripts/rollback/`.

## Gaps
RLS policies (see multi-tenant doc); ICU charting tables; hospital procurement chain (indent/PO/GRN for hospital stores);
MRD retention/legal-hold; hospital partner registry (control plane).
