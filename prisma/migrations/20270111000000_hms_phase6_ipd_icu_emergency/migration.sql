-- Medoro HMS Phase 6: IPD, ICU, Emergency & Nursing

CREATE TABLE "HospitalWard" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "buildingId" TEXT,
    "departmentId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "wardType" TEXT NOT NULL,
    "floor" TEXT,
    "dailyRatePaise" BIGINT NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HospitalWard_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HospitalBed" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "wardId" TEXT NOT NULL,
    "bedCode" TEXT NOT NULL,
    "bedType" TEXT NOT NULL DEFAULT 'standard',
    "status" TEXT NOT NULL DEFAULT 'available',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HospitalBed_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmergencyVisit" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT,
    "erNo" TEXT NOT NULL,
    "triageLevel" TEXT NOT NULL,
    "arrivalMode" TEXT NOT NULL DEFAULT 'walk_in',
    "chiefComplaint" TEXT NOT NULL,
    "vitalsSummary" TEXT,
    "mlcFlag" BOOLEAN NOT NULL DEFAULT false,
    "mlcCaseNo" TEXT,
    "mlcPoliceStation" TEXT,
    "ambulanceReg" TEXT,
    "status" TEXT NOT NULL DEFAULT 'triaged',
    "dispositionNotes" TEXT,
    "triagedBy" TEXT NOT NULL,
    "triagedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    CONSTRAINT "EmergencyVisit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IpdAdmission" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "attendingDoctorId" TEXT NOT NULL,
    "emergencyVisitId" TEXT,
    "currentWardId" TEXT NOT NULL,
    "currentBedId" TEXT NOT NULL,
    "ipdNo" TEXT NOT NULL,
    "admissionType" TEXT NOT NULL DEFAULT 'elective',
    "admissionCategory" TEXT NOT NULL DEFAULT 'general',
    "provisionalDiagnosis" TEXT,
    "status" TEXT NOT NULL DEFAULT 'admitted',
    "admittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "plannedDischargeAt" TIMESTAMP(3),
    "dischargedAt" TIMESTAMP(3),
    "dischargeSummary" TEXT,
    "dischargeCondition" TEXT,
    "dischargeApprovedBy" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "IpdAdmission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BedTransfer" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "fromBedId" TEXT,
    "toBedId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "transferredBy" TEXT NOT NULL,
    "transferredByName" TEXT NOT NULL,
    "transferredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BedTransfer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DoctorRoundNote" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "clinicalSummary" TEXT NOT NULL,
    "ordersSummary" TEXT,
    "plan" TEXT,
    "isSigned" BOOLEAN NOT NULL DEFAULT true,
    "roundedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DoctorRoundNote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NursingRecord" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "recordType" TEXT NOT NULL,
    "vitalsBpSystolic" INTEGER,
    "vitalsBpDiastolic" INTEGER,
    "vitalsPulse" INTEGER,
    "vitalsTempC" DOUBLE PRECISION,
    "vitalsSpo2" INTEGER,
    "vitalsRespRate" INTEGER,
    "intakeMl" INTEGER,
    "outputMl" INTEGER,
    "medicationName" TEXT,
    "doseGiven" TEXT,
    "shift" TEXT,
    "notes" TEXT,
    "criticalAlert" BOOLEAN NOT NULL DEFAULT false,
    "recordedBy" TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NursingRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HospitalWard_hospitalId_code_key" ON "HospitalWard"("hospitalId", "code");
CREATE INDEX "HospitalWard_tenantId_hospitalId_wardType_idx" ON "HospitalWard"("tenantId", "hospitalId", "wardType");
CREATE UNIQUE INDEX "HospitalBed_wardId_bedCode_key" ON "HospitalBed"("wardId", "bedCode");
CREATE INDEX "HospitalBed_tenantId_hospitalId_status_idx" ON "HospitalBed"("tenantId", "hospitalId", "status");
CREATE UNIQUE INDEX "EmergencyVisit_hospitalId_erNo_key" ON "EmergencyVisit"("hospitalId", "erNo");
CREATE INDEX "EmergencyVisit_tenantId_hospitalId_status_triageLevel_idx" ON "EmergencyVisit"("tenantId", "hospitalId", "status", "triageLevel");
CREATE UNIQUE INDEX "IpdAdmission_emergencyVisitId_key" ON "IpdAdmission"("emergencyVisitId");
CREATE UNIQUE INDEX "IpdAdmission_organizationId_ipdNo_key" ON "IpdAdmission"("organizationId", "ipdNo");
CREATE INDEX "IpdAdmission_tenantId_hospitalId_status_idx" ON "IpdAdmission"("tenantId", "hospitalId", "status");
CREATE INDEX "IpdAdmission_tenantId_patientId_idx" ON "IpdAdmission"("tenantId", "patientId");
CREATE INDEX "BedTransfer_tenantId_admissionId_transferredAt_idx" ON "BedTransfer"("tenantId", "admissionId", "transferredAt");
CREATE INDEX "DoctorRoundNote_tenantId_admissionId_roundedAt_idx" ON "DoctorRoundNote"("tenantId", "admissionId", "roundedAt");
CREATE INDEX "NursingRecord_tenantId_admissionId_recordedAt_idx" ON "NursingRecord"("tenantId", "admissionId", "recordedAt");
CREATE INDEX "NursingRecord_tenantId_hospitalId_criticalAlert_idx" ON "NursingRecord"("tenantId", "hospitalId", "criticalAlert");

ALTER TABLE "HospitalWard" ADD CONSTRAINT "HospitalWard_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalWard" ADD CONSTRAINT "HospitalWard_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "HospitalBuilding"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HospitalWard" ADD CONSTRAINT "HospitalWard_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HospitalDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HospitalBed" ADD CONSTRAINT "HospitalBed_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "HospitalWard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmergencyVisit" ADD CONSTRAINT "EmergencyVisit_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmergencyVisit" ADD CONSTRAINT "EmergencyVisit_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmergencyVisit" ADD CONSTRAINT "EmergencyVisit_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IpdAdmission" ADD CONSTRAINT "IpdAdmission_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IpdAdmission" ADD CONSTRAINT "IpdAdmission_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IpdAdmission" ADD CONSTRAINT "IpdAdmission_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HospitalDepartment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IpdAdmission" ADD CONSTRAINT "IpdAdmission_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IpdAdmission" ADD CONSTRAINT "IpdAdmission_attendingDoctorId_fkey" FOREIGN KEY ("attendingDoctorId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IpdAdmission" ADD CONSTRAINT "IpdAdmission_emergencyVisitId_fkey" FOREIGN KEY ("emergencyVisitId") REFERENCES "EmergencyVisit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IpdAdmission" ADD CONSTRAINT "IpdAdmission_currentWardId_fkey" FOREIGN KEY ("currentWardId") REFERENCES "HospitalWard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IpdAdmission" ADD CONSTRAINT "IpdAdmission_currentBedId_fkey" FOREIGN KEY ("currentBedId") REFERENCES "HospitalBed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BedTransfer" ADD CONSTRAINT "BedTransfer_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "IpdAdmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BedTransfer" ADD CONSTRAINT "BedTransfer_fromBedId_fkey" FOREIGN KEY ("fromBedId") REFERENCES "HospitalBed"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BedTransfer" ADD CONSTRAINT "BedTransfer_toBedId_fkey" FOREIGN KEY ("toBedId") REFERENCES "HospitalBed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorRoundNote" ADD CONSTRAINT "DoctorRoundNote_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "IpdAdmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorRoundNote" ADD CONSTRAINT "DoctorRoundNote_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "NursingRecord" ADD CONSTRAINT "NursingRecord_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "IpdAdmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "NursingRecord" ADD CONSTRAINT "NursingRecord_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HospitalWard" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HospitalBed" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmergencyVisit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "IpdAdmission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BedTransfer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DoctorRoundNote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NursingRecord" ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER nursing_record_append_only
  BEFORE UPDATE OR DELETE ON "NursingRecord"
  FOR EACH ROW EXECUTE FUNCTION medoro_block_change();
