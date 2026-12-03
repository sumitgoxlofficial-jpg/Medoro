-- Medoro HMS Phase 1 & Phase 2: Multi-hospital foundation, IAM/ABAC, break-glass,
-- immutable patient record access logs, patient EHR, consents, merges, and clinical doctor profiles.
-- Additive migration: preserves all existing Pharmacy, Distribution, and Staff/HRMS tables.

CREATE TABLE "HospitalOrganization" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legalName" TEXT,
    "orgType" TEXT NOT NULL DEFAULT 'general',
    "registrationNo" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HospitalOrganization_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Hospital" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "bedCapacity" INTEGER NOT NULL DEFAULT 0,
    "ninId" TEXT,
    "rohiniId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Hospital_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HospitalBuilding" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "floors" INTEGER NOT NULL DEFAULT 1,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HospitalBuilding_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HospitalDepartment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "buildingId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "floor" TEXT,
    "headUserId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HospitalDepartment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserHospitalAccess" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "scopeType" TEXT NOT NULL DEFAULT 'hospital',
    "canBreakGlass" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserHospitalAccess_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Patient" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "registeredHospitalId" TEXT NOT NULL,
    "uhid" TEXT NOT NULL,
    "abhaNumber" TEXT,
    "abhaAddress" TEXT,
    "firstName" TEXT NOT NULL,
    "middleName" TEXT,
    "lastName" TEXT,
    "fullName" TEXT NOT NULL,
    "dob" DATE,
    "ageYears" INTEGER,
    "gender" TEXT NOT NULL DEFAULT 'unknown',
    "bloodGroup" TEXT NOT NULL DEFAULT 'unknown',
    "phone" TEXT,
    "altPhone" TEXT,
    "email" TEXT,
    "addressLine1" TEXT,
    "addressLine2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "aadhaarLast4" TEXT,
    "idProofType" TEXT,
    "idProofNoMasked" TEXT,
    "maritalStatus" TEXT,
    "occupation" TEXT,
    "patientCategory" TEXT NOT NULL DEFAULT 'general',
    "employeeHealthId" TEXT,
    "employeeNumber" TEXT,
    "sponsorName" TEXT,
    "relationshipToEmployee" TEXT,
    "emergencyContactName" TEXT,
    "emergencyContactPhone" TEXT,
    "emergencyContactRelation" TEXT,
    "photoFileKey" TEXT,
    "qrToken" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "mergedIntoPatientId" TEXT,
    "isUnknownEmergency" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Patient_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BreakGlassAccess" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "emergencyContext" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "revokedBy" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    CONSTRAINT "BreakGlassAccess_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PatientRecordAccessLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "accessType" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "resourceId" TEXT,
    "breakGlassId" TEXT,
    "reason" TEXT,
    "ip" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PatientRecordAccessLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PatientDocument" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "PatientDocument_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PatientMedicalHistory" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "entryType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "icdCode" TEXT,
    "onsetDate" DATE,
    "status" TEXT NOT NULL DEFAULT 'active',
    "notes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "supersedesId" TEXT,
    "recordedBy" TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isSigned" BOOLEAN NOT NULL DEFAULT false,
    "signedBy" TEXT,
    "signedByName" TEXT,
    "signedAt" TIMESTAMP(3),
    CONSTRAINT "PatientMedicalHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PatientAllergy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "allergenType" TEXT NOT NULL,
    "allergenName" TEXT NOT NULL,
    "reaction" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'moderate',
    "verificationStatus" TEXT NOT NULL DEFAULT 'confirmed',
    "notes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "supersedesId" TEXT,
    "recordedBy" TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "PatientAllergy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PatientConsent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "consentType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'granted',
    "grantedByName" TEXT NOT NULL,
    "relationship" TEXT NOT NULL DEFAULT 'self',
    "purpose" TEXT NOT NULL,
    "scope" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "documentKey" TEXT,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedReason" TEXT,
    "recordedBy" TEXT NOT NULL,
    CONSTRAINT "PatientConsent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PatientFamilyAccess" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "guardianPatientId" TEXT,
    "guardianUserId" TEXT,
    "guardianName" TEXT NOT NULL,
    "guardianPhone" TEXT NOT NULL,
    "relationship" TEXT NOT NULL,
    "accessLevel" TEXT NOT NULL DEFAULT 'view_reports',
    "consentId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "PatientFamilyAccess_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PatientMergeRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sourcePatientId" TEXT NOT NULL,
    "targetPatientId" TEXT NOT NULL,
    "matchScore" INTEGER NOT NULL DEFAULT 0,
    "matchReasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'pending',
    "requestedBy" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requestNote" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    CONSTRAINT "PatientMergeRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DoctorProfile" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "primaryHospitalId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "userId" TEXT,
    "legacyDoctorId" TEXT,
    "employeeCode" TEXT,
    "fullName" TEXT NOT NULL,
    "qualification" TEXT NOT NULL,
    "specialization" TEXT NOT NULL,
    "subSpecialization" TEXT,
    "registrationCouncil" TEXT,
    "registrationNo" TEXT NOT NULL,
    "registrationValidUntil" DATE,
    "hprId" TEXT,
    "consultationFeePaise" BIGINT NOT NULL DEFAULT 0,
    "followUpFeePaise" BIGINT NOT NULL DEFAULT 0,
    "opdSlotMinutes" INTEGER NOT NULL DEFAULT 15,
    "signatureFileKey" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DoctorProfile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DoctorSchedule" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "roomNo" TEXT,
    "maxTokens" INTEGER NOT NULL DEFAULT 40,
    "slotMinutes" INTEGER NOT NULL DEFAULT 15,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "DoctorSchedule_pkey" PRIMARY KEY ("id")
);

-- Indexes & Uniques
CREATE UNIQUE INDEX "HospitalOrganization_tenantId_key" ON "HospitalOrganization"("tenantId");
CREATE UNIQUE INDEX "HospitalOrganization_code_key" ON "HospitalOrganization"("code");
CREATE UNIQUE INDEX "Hospital_tenantId_code_key" ON "Hospital"("tenantId", "code");
CREATE INDEX "Hospital_organizationId_active_idx" ON "Hospital"("organizationId", "active");
CREATE UNIQUE INDEX "HospitalBuilding_hospitalId_code_key" ON "HospitalBuilding"("hospitalId", "code");
CREATE INDEX "HospitalBuilding_tenantId_hospitalId_idx" ON "HospitalBuilding"("tenantId", "hospitalId");
CREATE UNIQUE INDEX "HospitalDepartment_hospitalId_code_key" ON "HospitalDepartment"("hospitalId", "code");
CREATE INDEX "HospitalDepartment_tenantId_hospitalId_category_idx" ON "HospitalDepartment"("tenantId", "hospitalId", "category");
CREATE UNIQUE INDEX "UserHospitalAccess_userId_hospitalId_key" ON "UserHospitalAccess"("userId", "hospitalId");
CREATE INDEX "UserHospitalAccess_tenantId_hospitalId_idx" ON "UserHospitalAccess"("tenantId", "hospitalId");
CREATE INDEX "BreakGlassAccess_tenantId_patientId_expiresAt_idx" ON "BreakGlassAccess"("tenantId", "patientId", "expiresAt");
CREATE INDEX "BreakGlassAccess_tenantId_reviewedAt_idx" ON "BreakGlassAccess"("tenantId", "reviewedAt");
CREATE INDEX "PatientRecordAccessLog_tenantId_patientId_at_idx" ON "PatientRecordAccessLog"("tenantId", "patientId", "at");
CREATE INDEX "PatientRecordAccessLog_tenantId_userId_at_idx" ON "PatientRecordAccessLog"("tenantId", "userId", "at");
CREATE UNIQUE INDEX "Patient_qrToken_key" ON "Patient"("qrToken");
CREATE UNIQUE INDEX "Patient_organizationId_uhid_key" ON "Patient"("organizationId", "uhid");
CREATE INDEX "Patient_tenantId_phone_idx" ON "Patient"("tenantId", "phone");
CREATE INDEX "Patient_tenantId_fullName_idx" ON "Patient"("tenantId", "fullName");
CREATE INDEX "Patient_tenantId_abhaNumber_idx" ON "Patient"("tenantId", "abhaNumber");
CREATE INDEX "Patient_tenantId_employeeHealthId_idx" ON "Patient"("tenantId", "employeeHealthId");
CREATE INDEX "Patient_tenantId_status_idx" ON "Patient"("tenantId", "status");
CREATE INDEX "PatientDocument_tenantId_patientId_idx" ON "PatientDocument"("tenantId", "patientId");
CREATE INDEX "PatientMedicalHistory_tenantId_patientId_entryType_idx" ON "PatientMedicalHistory"("tenantId", "patientId", "entryType");
CREATE INDEX "PatientMedicalHistory_supersedesId_idx" ON "PatientMedicalHistory"("supersedesId");
CREATE INDEX "PatientAllergy_tenantId_patientId_active_idx" ON "PatientAllergy"("tenantId", "patientId", "active");
CREATE INDEX "PatientConsent_tenantId_patientId_status_idx" ON "PatientConsent"("tenantId", "patientId", "status");
CREATE INDEX "PatientFamilyAccess_tenantId_patientId_active_idx" ON "PatientFamilyAccess"("tenantId", "patientId", "active");
CREATE INDEX "PatientMergeRequest_tenantId_status_idx" ON "PatientMergeRequest"("tenantId", "status");
CREATE INDEX "PatientMergeRequest_sourcePatientId_idx" ON "PatientMergeRequest"("sourcePatientId");
CREATE INDEX "PatientMergeRequest_targetPatientId_idx" ON "PatientMergeRequest"("targetPatientId");
CREATE UNIQUE INDEX "DoctorProfile_userId_key" ON "DoctorProfile"("userId");
CREATE UNIQUE INDEX "DoctorProfile_legacyDoctorId_key" ON "DoctorProfile"("legacyDoctorId");
CREATE UNIQUE INDEX "DoctorProfile_organizationId_registrationNo_key" ON "DoctorProfile"("organizationId", "registrationNo");
CREATE INDEX "DoctorProfile_tenantId_primaryHospitalId_departmentId_idx" ON "DoctorProfile"("tenantId", "primaryHospitalId", "departmentId");
CREATE INDEX "DoctorProfile_tenantId_fullName_idx" ON "DoctorProfile"("tenantId", "fullName");
CREATE UNIQUE INDEX "DoctorSchedule_doctorId_hospitalId_dayOfWeek_startTime_key" ON "DoctorSchedule"("doctorId", "hospitalId", "dayOfWeek", "startTime");
CREATE INDEX "DoctorSchedule_tenantId_hospitalId_departmentId_dayOfWeek_idx" ON "DoctorSchedule"("tenantId", "hospitalId", "departmentId", "dayOfWeek");

-- Foreign Keys
ALTER TABLE "HospitalOrganization" ADD CONSTRAINT "HospitalOrganization_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Hospital" ADD CONSTRAINT "Hospital_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Hospital" ADD CONSTRAINT "Hospital_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HospitalBuilding" ADD CONSTRAINT "HospitalBuilding_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalDepartment" ADD CONSTRAINT "HospitalDepartment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalDepartment" ADD CONSTRAINT "HospitalDepartment_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "HospitalBuilding"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HospitalDepartment" ADD CONSTRAINT "HospitalDepartment_headUserId_fkey" FOREIGN KEY ("headUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "UserHospitalAccess" ADD CONSTRAINT "UserHospitalAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserHospitalAccess" ADD CONSTRAINT "UserHospitalAccess_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BreakGlassAccess" ADD CONSTRAINT "BreakGlassAccess_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BreakGlassAccess" ADD CONSTRAINT "BreakGlassAccess_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientRecordAccessLog" ADD CONSTRAINT "PatientRecordAccessLog_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientRecordAccessLog" ADD CONSTRAINT "PatientRecordAccessLog_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientRecordAccessLog" ADD CONSTRAINT "PatientRecordAccessLog_breakGlassId_fkey" FOREIGN KEY ("breakGlassId") REFERENCES "BreakGlassAccess"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_registeredHospitalId_fkey" FOREIGN KEY ("registeredHospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_mergedIntoPatientId_fkey" FOREIGN KEY ("mergedIntoPatientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PatientDocument" ADD CONSTRAINT "PatientDocument_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientMedicalHistory" ADD CONSTRAINT "PatientMedicalHistory_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientAllergy" ADD CONSTRAINT "PatientAllergy_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientConsent" ADD CONSTRAINT "PatientConsent_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientFamilyAccess" ADD CONSTRAINT "PatientFamilyAccess_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientFamilyAccess" ADD CONSTRAINT "PatientFamilyAccess_guardianPatientId_fkey" FOREIGN KEY ("guardianPatientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PatientFamilyAccess" ADD CONSTRAINT "PatientFamilyAccess_consentId_fkey" FOREIGN KEY ("consentId") REFERENCES "PatientConsent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PatientMergeRequest" ADD CONSTRAINT "PatientMergeRequest_sourcePatientId_fkey" FOREIGN KEY ("sourcePatientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientMergeRequest" ADD CONSTRAINT "PatientMergeRequest_targetPatientId_fkey" FOREIGN KEY ("targetPatientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorProfile" ADD CONSTRAINT "DoctorProfile_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorProfile" ADD CONSTRAINT "DoctorProfile_primaryHospitalId_fkey" FOREIGN KEY ("primaryHospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorProfile" ADD CONSTRAINT "DoctorProfile_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HospitalDepartment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorProfile" ADD CONSTRAINT "DoctorProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DoctorProfile" ADD CONSTRAINT "DoctorProfile_legacyDoctorId_fkey" FOREIGN KEY ("legacyDoctorId") REFERENCES "Doctor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DoctorSchedule" ADD CONSTRAINT "DoctorSchedule_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorSchedule" ADD CONSTRAINT "DoctorSchedule_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DoctorSchedule" ADD CONSTRAINT "DoctorSchedule_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HospitalDepartment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Security: enable Row Level Security on all new HMS tables (matches 20261028150000_lock_data_api)
ALTER TABLE "HospitalOrganization" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Hospital" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HospitalBuilding" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HospitalDepartment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UserHospitalAccess" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BreakGlassAccess" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PatientRecordAccessLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Patient" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PatientDocument" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PatientMedicalHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PatientAllergy" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PatientConsent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PatientFamilyAccess" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PatientMergeRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DoctorProfile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DoctorSchedule" ENABLE ROW LEVEL SECURITY;

-- Immutability: patient record access history cannot be edited or deleted
CREATE TRIGGER patient_record_access_log_append_only
  BEFORE UPDATE OR DELETE ON "PatientRecordAccessLog"
  FOR EACH ROW EXECUTE FUNCTION medoro_block_change();
