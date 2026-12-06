-- Phase 14 (SAIL e-Sushrut Parity, Clinical Depth, Outbox & Standards)
-- Additive schema changes only; preserves all existing data and migrations.

ALTER TABLE "EncounterDiagnosis" ADD COLUMN IF NOT EXISTS "codingSystem" TEXT NOT NULL DEFAULT 'ICD-10';
ALTER TABLE "LabTestCatalog" ADD COLUMN IF NOT EXISTS "loincCode" TEXT;
ALTER TABLE "OtSchedule" ADD COLUMN IF NOT EXISTS "implantsUsed" TEXT;

CREATE TABLE IF NOT EXISTS "HmsOutboxEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT,
    "aggregateType" TEXT NOT NULL,
    "aggregateId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextRetryAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastError" TEXT,
    "dispatchedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HmsOutboxEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "OpdPreRegistration" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "doctorId" TEXT,
    "preRegNo" TEXT NOT NULL,
    "patientName" TEXT NOT NULL,
    "gender" TEXT NOT NULL,
    "dob" DATE,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "abhaNumber" TEXT,
    "preferredDate" DATE NOT NULL,
    "slotStartTime" TEXT,
    "chiefComplaint" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "convertedPatientId" TEXT,
    "convertedAppointmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpdPreRegistration_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "IpdDietaryOrder" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "dietType" TEXT NOT NULL,
    "caloriesKcal" INTEGER,
    "allergiesNote" TEXT,
    "mealSchedule" TEXT NOT NULL DEFAULT 'morning_noon_evening_night',
    "instructions" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "prescribedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IpdDietaryOrder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ClinicalShiftHandover" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "shiftName" TEXT NOT NULL,
    "situation" TEXT NOT NULL,
    "background" TEXT NOT NULL,
    "assessment" TEXT NOT NULL,
    "recommendation" TEXT NOT NULL,
    "handedOverBy" TEXT NOT NULL,
    "acceptedBy" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicalShiftHandover_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "BloodTransfusionReaction" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "vitalsBefore" TEXT,
    "vitalsAfter" TEXT,
    "reactionSeverity" TEXT NOT NULL DEFAULT 'none',
    "symptoms" TEXT,
    "actionTaken" TEXT NOT NULL,
    "reportedBy" TEXT NOT NULL,
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BloodTransfusionReaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CssdSterilizationCycle" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "cycleNo" TEXT NOT NULL,
    "autoclaveUnit" TEXT NOT NULL,
    "packSummary" TEXT NOT NULL,
    "temperatureC" DOUBLE PRECISION NOT NULL DEFAULT 134,
    "pressurePsi" DOUBLE PRECISION NOT NULL DEFAULT 30,
    "durationMinutes" INTEGER NOT NULL DEFAULT 18,
    "bioIndicatorPassed" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'sterile_released',
    "operatorName" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "CssdSterilizationCycle_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "HmsOutboxEvent_status_nextRetryAt_idx" ON "HmsOutboxEvent"("status", "nextRetryAt");
CREATE INDEX IF NOT EXISTS "HmsOutboxEvent_tenantId_hospitalId_createdAt_idx" ON "HmsOutboxEvent"("tenantId", "hospitalId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "OpdPreRegistration_hospitalId_preRegNo_key" ON "OpdPreRegistration"("hospitalId", "preRegNo");
CREATE INDEX IF NOT EXISTS "OpdPreRegistration_tenantId_hospitalId_preferredDate_status_idx" ON "OpdPreRegistration"("tenantId", "hospitalId", "preferredDate", "status");
CREATE INDEX IF NOT EXISTS "OpdPreRegistration_phone_preRegNo_idx" ON "OpdPreRegistration"("phone", "preRegNo");

CREATE INDEX IF NOT EXISTS "IpdDietaryOrder_tenantId_hospitalId_status_idx" ON "IpdDietaryOrder"("tenantId", "hospitalId", "status");
CREATE INDEX IF NOT EXISTS "IpdDietaryOrder_admissionId_idx" ON "IpdDietaryOrder"("admissionId");

CREATE INDEX IF NOT EXISTS "ClinicalShiftHandover_tenantId_hospitalId_createdAt_idx" ON "ClinicalShiftHandover"("tenantId", "hospitalId", "createdAt");
CREATE INDEX IF NOT EXISTS "ClinicalShiftHandover_admissionId_idx" ON "ClinicalShiftHandover"("admissionId");

CREATE INDEX IF NOT EXISTS "BloodTransfusionReaction_tenantId_hospitalId_reportedAt_idx" ON "BloodTransfusionReaction"("tenantId", "hospitalId", "reportedAt");
CREATE INDEX IF NOT EXISTS "BloodTransfusionReaction_issueId_idx" ON "BloodTransfusionReaction"("issueId");

CREATE UNIQUE INDEX IF NOT EXISTS "CssdSterilizationCycle_hospitalId_cycleNo_key" ON "CssdSterilizationCycle"("hospitalId", "cycleNo");
CREATE INDEX IF NOT EXISTS "CssdSterilizationCycle_tenantId_hospitalId_startedAt_idx" ON "CssdSterilizationCycle"("tenantId", "hospitalId", "startedAt");

ALTER TABLE "OpdPreRegistration" ADD CONSTRAINT "OpdPreRegistration_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpdPreRegistration" ADD CONSTRAINT "OpdPreRegistration_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HospitalDepartment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IpdDietaryOrder" ADD CONSTRAINT "IpdDietaryOrder_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "IpdAdmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalShiftHandover" ADD CONSTRAINT "ClinicalShiftHandover_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "IpdAdmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BloodTransfusionReaction" ADD CONSTRAINT "BloodTransfusionReaction_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "BloodCrossmatchIssue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CssdSterilizationCycle" ADD CONSTRAINT "CssdSterilizationCycle_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HmsOutboxEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OpdPreRegistration" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "IpdDietaryOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClinicalShiftHandover" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BloodTransfusionReaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CssdSterilizationCycle" ENABLE ROW LEVEL SECURITY;
