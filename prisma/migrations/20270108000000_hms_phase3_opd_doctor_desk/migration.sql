-- Medoro HMS Phase 3: OPD Appointments, Waiting/Priority Queues, Doctor Desk,
-- Clinical Encounters, Versioned/Signed Notes, Diagnoses, E-Prescriptions, Lab/Radiology Orders & Referrals.

CREATE TABLE "OpdAppointment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "appointmentNo" TEXT NOT NULL,
    "bookingSource" TEXT NOT NULL DEFAULT 'walk_in',
    "appointmentDate" DATE NOT NULL,
    "slotStartTime" TEXT,
    "slotEndTime" TEXT,
    "visitType" TEXT NOT NULL DEFAULT 'new',
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "status" TEXT NOT NULL DEFAULT 'booked',
    "chiefComplaint" TEXT,
    "previousEncounterId" TEXT,
    "cancelReason" TEXT,
    "rescheduledFromId" TEXT,
    "feePaise" BIGINT NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OpdAppointment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OpdQueueToken" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "queueDate" DATE NOT NULL,
    "tokenNo" TEXT NOT NULL,
    "tokenSeq" INTEGER NOT NULL,
    "priorityRank" INTEGER NOT NULL DEFAULT 4,
    "status" TEXT NOT NULL DEFAULT 'waiting',
    "roomNo" TEXT,
    "calledAt" TIMESTAMP(3),
    "consultStartedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "estimatedWaitMinutes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OpdQueueToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClinicalEncounter" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "encounterNo" TEXT NOT NULL,
    "encounterType" TEXT NOT NULL DEFAULT 'opd',
    "status" TEXT NOT NULL DEFAULT 'open',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "followUpDate" DATE,
    "followUpNotes" TEXT,
    "signedBy" TEXT,
    "signedByName" TEXT,
    "signedAt" TIMESTAMP(3),
    "signatureHash" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClinicalEncounter_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClinicalNoteVersion" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "encounterId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "subjective" TEXT,
    "objective" TEXT,
    "assessment" TEXT,
    "plan" TEXT,
    "vitalsBpSystolic" INTEGER,
    "vitalsBpDiastolic" INTEGER,
    "vitalsPulse" INTEGER,
    "vitalsTempC" DOUBLE PRECISION,
    "vitalsSpo2" INTEGER,
    "vitalsWeightKg" DOUBLE PRECISION,
    "vitalsHeightCm" DOUBLE PRECISION,
    "version" INTEGER NOT NULL DEFAULT 1,
    "supersedesId" TEXT,
    "isSigned" BOOLEAN NOT NULL DEFAULT false,
    "signedBy" TEXT,
    "signedByName" TEXT,
    "signedAt" TIMESTAMP(3),
    "amendmentReason" TEXT,
    "authoredBy" TEXT NOT NULL,
    "authoredByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClinicalNoteVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EncounterDiagnosis" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "encounterId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "icdCode" TEXT,
    "description" TEXT NOT NULL,
    "diagnosisType" TEXT NOT NULL DEFAULT 'provisional',
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "recordedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EncounterDiagnosis_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PrescriptionOrder" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "encounterId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "rxNo" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "allergyWarnings" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "isSigned" BOOLEAN NOT NULL DEFAULT false,
    "signedBy" TEXT,
    "signedByName" TEXT,
    "signedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PrescriptionOrder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PrescriptionLine" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "medicineId" TEXT,
    "medicineName" TEXT NOT NULL,
    "genericName" TEXT,
    "dosage" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "durationDays" INTEGER NOT NULL DEFAULT 1,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "route" TEXT NOT NULL DEFAULT 'oral',
    "instructions" TEXT,
    "dispensedQty" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "PrescriptionLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LabOrderRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "encounterId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "orderNo" TEXT NOT NULL,
    "testCode" TEXT NOT NULL,
    "testName" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'routine',
    "clinicalIndication" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ordered',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LabOrderRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RadiologyOrderRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "encounterId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "orderNo" TEXT NOT NULL,
    "modality" TEXT NOT NULL,
    "studyName" TEXT NOT NULL,
    "bodyPart" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'routine',
    "clinicalIndication" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ordered',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RadiologyOrderRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClinicalReferral" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "encounterId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "fromDoctorId" TEXT NOT NULL,
    "toHospitalId" TEXT,
    "toDepartmentId" TEXT,
    "toDoctorId" TEXT,
    "externalFacility" TEXT,
    "referralType" TEXT NOT NULL DEFAULT 'internal',
    "priority" TEXT NOT NULL DEFAULT 'routine',
    "reason" TEXT NOT NULL,
    "clinicalSummary" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClinicalReferral_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HmsNotification" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "patientId" TEXT,
    "channel" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "providerRef" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HmsNotification_pkey" PRIMARY KEY ("id")
);

-- Indexes & Uniques
CREATE UNIQUE INDEX "OpdAppointment_organizationId_appointmentNo_key" ON "OpdAppointment"("organizationId", "appointmentNo");
CREATE INDEX "OpdAppointment_tenantId_hospitalId_appointmentDate_doctorId_idx" ON "OpdAppointment"("tenantId", "hospitalId", "appointmentDate", "doctorId");
CREATE INDEX "OpdAppointment_tenantId_patientId_appointmentDate_idx" ON "OpdAppointment"("tenantId", "patientId", "appointmentDate");
CREATE INDEX "OpdAppointment_tenantId_status_idx" ON "OpdAppointment"("tenantId", "status");

CREATE UNIQUE INDEX "OpdQueueToken_appointmentId_key" ON "OpdQueueToken"("appointmentId");
CREATE UNIQUE INDEX "OpdQueueToken_hospitalId_doctorId_queueDate_tokenSeq_key" ON "OpdQueueToken"("hospitalId", "doctorId", "queueDate", "tokenSeq");
CREATE INDEX "OpdQueueToken_tenantId_hospitalId_queueDate_status_priorityRank_idx" ON "OpdQueueToken"("tenantId", "hospitalId", "queueDate", "status", "priorityRank");

CREATE UNIQUE INDEX "ClinicalEncounter_appointmentId_key" ON "ClinicalEncounter"("appointmentId");
CREATE UNIQUE INDEX "ClinicalEncounter_organizationId_encounterNo_key" ON "ClinicalEncounter"("organizationId", "encounterNo");
CREATE INDEX "ClinicalEncounter_tenantId_hospitalId_doctorId_status_idx" ON "ClinicalEncounter"("tenantId", "hospitalId", "doctorId", "status");
CREATE INDEX "ClinicalEncounter_tenantId_patientId_startedAt_idx" ON "ClinicalEncounter"("tenantId", "patientId", "startedAt");

CREATE INDEX "ClinicalNoteVersion_tenantId_encounterId_version_idx" ON "ClinicalNoteVersion"("tenantId", "encounterId", "version");
CREATE INDEX "ClinicalNoteVersion_supersedesId_idx" ON "ClinicalNoteVersion"("supersedesId");
CREATE INDEX "EncounterDiagnosis_tenantId_encounterId_idx" ON "EncounterDiagnosis"("tenantId", "encounterId");
CREATE INDEX "EncounterDiagnosis_tenantId_patientId_idx" ON "EncounterDiagnosis"("tenantId", "patientId");

CREATE UNIQUE INDEX "PrescriptionOrder_organizationId_rxNo_key" ON "PrescriptionOrder"("organizationId", "rxNo");
CREATE INDEX "PrescriptionOrder_tenantId_hospitalId_status_idx" ON "PrescriptionOrder"("tenantId", "hospitalId", "status");
CREATE INDEX "PrescriptionOrder_tenantId_encounterId_idx" ON "PrescriptionOrder"("tenantId", "encounterId");
CREATE INDEX "PrescriptionLine_tenantId_prescriptionId_idx" ON "PrescriptionLine"("tenantId", "prescriptionId");

CREATE UNIQUE INDEX "LabOrderRequest_organizationId_orderNo_key" ON "LabOrderRequest"("organizationId", "orderNo");
CREATE INDEX "LabOrderRequest_tenantId_hospitalId_status_idx" ON "LabOrderRequest"("tenantId", "hospitalId", "status");
CREATE INDEX "LabOrderRequest_tenantId_encounterId_idx" ON "LabOrderRequest"("tenantId", "encounterId");

CREATE UNIQUE INDEX "RadiologyOrderRequest_organizationId_orderNo_key" ON "RadiologyOrderRequest"("organizationId", "orderNo");
CREATE INDEX "RadiologyOrderRequest_tenantId_hospitalId_status_idx" ON "RadiologyOrderRequest"("tenantId", "hospitalId", "status");
CREATE INDEX "RadiologyOrderRequest_tenantId_encounterId_idx" ON "RadiologyOrderRequest"("tenantId", "encounterId");

CREATE INDEX "ClinicalReferral_tenantId_encounterId_idx" ON "ClinicalReferral"("tenantId", "encounterId");
CREATE INDEX "ClinicalReferral_tenantId_patientId_idx" ON "ClinicalReferral"("tenantId", "patientId");
CREATE INDEX "HmsNotification_tenantId_hospitalId_createdAt_idx" ON "HmsNotification"("tenantId", "hospitalId", "createdAt");
CREATE INDEX "HmsNotification_tenantId_patientId_idx" ON "HmsNotification"("tenantId", "patientId");

-- Foreign Keys
ALTER TABLE "OpdAppointment" ADD CONSTRAINT "OpdAppointment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpdAppointment" ADD CONSTRAINT "OpdAppointment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpdAppointment" ADD CONSTRAINT "OpdAppointment_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HospitalDepartment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpdAppointment" ADD CONSTRAINT "OpdAppointment_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpdAppointment" ADD CONSTRAINT "OpdAppointment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OpdQueueToken" ADD CONSTRAINT "OpdQueueToken_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpdQueueToken" ADD CONSTRAINT "OpdQueueToken_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HospitalDepartment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpdQueueToken" ADD CONSTRAINT "OpdQueueToken_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpdQueueToken" ADD CONSTRAINT "OpdQueueToken_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpdQueueToken" ADD CONSTRAINT "OpdQueueToken_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "OpdAppointment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalEncounter" ADD CONSTRAINT "ClinicalEncounter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalEncounter" ADD CONSTRAINT "ClinicalEncounter_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalEncounter" ADD CONSTRAINT "ClinicalEncounter_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HospitalDepartment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalEncounter" ADD CONSTRAINT "ClinicalEncounter_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalEncounter" ADD CONSTRAINT "ClinicalEncounter_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalEncounter" ADD CONSTRAINT "ClinicalEncounter_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "OpdAppointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ClinicalNoteVersion" ADD CONSTRAINT "ClinicalNoteVersion_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "ClinicalEncounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EncounterDiagnosis" ADD CONSTRAINT "EncounterDiagnosis_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "ClinicalEncounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrescriptionOrder" ADD CONSTRAINT "PrescriptionOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionOrder" ADD CONSTRAINT "PrescriptionOrder_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionOrder" ADD CONSTRAINT "PrescriptionOrder_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "ClinicalEncounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionOrder" ADD CONSTRAINT "PrescriptionOrder_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionOrder" ADD CONSTRAINT "PrescriptionOrder_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionLine" ADD CONSTRAINT "PrescriptionLine_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "PrescriptionOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionLine" ADD CONSTRAINT "PrescriptionLine_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Medicine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LabOrderRequest" ADD CONSTRAINT "LabOrderRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabOrderRequest" ADD CONSTRAINT "LabOrderRequest_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabOrderRequest" ADD CONSTRAINT "LabOrderRequest_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "ClinicalEncounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabOrderRequest" ADD CONSTRAINT "LabOrderRequest_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabOrderRequest" ADD CONSTRAINT "LabOrderRequest_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RadiologyOrderRequest" ADD CONSTRAINT "RadiologyOrderRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RadiologyOrderRequest" ADD CONSTRAINT "RadiologyOrderRequest_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RadiologyOrderRequest" ADD CONSTRAINT "RadiologyOrderRequest_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "ClinicalEncounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RadiologyOrderRequest" ADD CONSTRAINT "RadiologyOrderRequest_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RadiologyOrderRequest" ADD CONSTRAINT "RadiologyOrderRequest_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicalReferral" ADD CONSTRAINT "ClinicalReferral_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "ClinicalEncounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalReferral" ADD CONSTRAINT "ClinicalReferral_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalReferral" ADD CONSTRAINT "ClinicalReferral_fromDoctorId_fkey" FOREIGN KEY ("fromDoctorId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalReferral" ADD CONSTRAINT "ClinicalReferral_toHospitalId_fkey" FOREIGN KEY ("toHospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ClinicalReferral" ADD CONSTRAINT "ClinicalReferral_toDepartmentId_fkey" FOREIGN KEY ("toDepartmentId") REFERENCES "HospitalDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ClinicalReferral" ADD CONSTRAINT "ClinicalReferral_toDoctorId_fkey" FOREIGN KEY ("toDoctorId") REFERENCES "DoctorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "HmsNotification" ADD CONSTRAINT "HmsNotification_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HmsNotification" ADD CONSTRAINT "HmsNotification_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row Level Security on all Phase 3 tables
ALTER TABLE "OpdAppointment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OpdQueueToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClinicalEncounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClinicalNoteVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EncounterDiagnosis" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrescriptionOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrescriptionLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabOrderRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RadiologyOrderRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClinicalReferral" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HmsNotification" ENABLE ROW LEVEL SECURITY;

-- Immutability: signed clinical notes cannot be modified or deleted (amendments must insert version + 1)
CREATE TRIGGER clinical_note_signed_immutable
  BEFORE UPDATE OR DELETE ON "ClinicalNoteVersion"
  FOR EACH ROW
  WHEN (OLD."isSigned" = true)
  EXECUTE FUNCTION medoro_block_change();
