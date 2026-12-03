-- Medoro HMS Phase 7: Radiology (RIS/PACS), Operation Theatre & Blood Bank

ALTER TABLE "RadiologyOrderRequest" ALTER COLUMN "encounterId" DROP NOT NULL;
ALTER TABLE "RadiologyOrderRequest" ALTER COLUMN "doctorId" DROP NOT NULL;

CREATE TABLE "RadiologyStudy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "radiologyOrderId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "accessionNo" TEXT NOT NULL,
    "studyUid" TEXT NOT NULL,
    "modality" TEXT NOT NULL,
    "scannerRoom" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "acquiredAt" TIMESTAMP(3),
    "pacsViewerUrl" TEXT,
    "dicomSeriesCount" INTEGER NOT NULL DEFAULT 0,
    "findings" TEXT,
    "impression" TEXT,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "technicianName" TEXT,
    "radiologistId" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RadiologyStudy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OtRoom" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "specialty" TEXT,
    "equipmentSummary" TEXT,
    "status" TEXT NOT NULL DEFAULT 'available',
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "OtRoom_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OtSchedule" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "otRoomId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "admissionId" TEXT,
    "surgeonId" TEXT NOT NULL,
    "anaesthesiologistId" TEXT,
    "otNo" TEXT NOT NULL,
    "procedureName" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'elective',
    "scheduledStart" TIMESTAMP(3) NOT NULL,
    "scheduledEnd" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "whoChecklistCompleted" BOOLEAN NOT NULL DEFAULT false,
    "preOpNotes" TEXT,
    "anaesthesiaType" TEXT,
    "anaesthesiaNotes" TEXT,
    "operativeNotes" TEXT,
    "postOpNotes" TEXT,
    "recoveryScore" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OtSchedule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BloodDonor" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "donorNo" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "bloodGroup" TEXT NOT NULL,
    "gender" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "eligibleAfter" DATE,
    "deferralReason" TEXT,
    "lastDonatedAt" TIMESTAMP(3),
    "totalDonations" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BloodDonor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BloodUnit" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "donorId" TEXT,
    "unitNo" TEXT NOT NULL,
    "bloodGroup" TEXT NOT NULL,
    "component" TEXT NOT NULL DEFAULT 'prbc',
    "volumeMl" INTEGER NOT NULL DEFAULT 350,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiryDate" DATE NOT NULL,
    "screeningStatus" TEXT NOT NULL DEFAULT 'pending',
    "hivStatus" TEXT NOT NULL DEFAULT 'pending',
    "hbvStatus" TEXT NOT NULL DEFAULT 'pending',
    "hcvStatus" TEXT NOT NULL DEFAULT 'pending',
    "syphilisStatus" TEXT NOT NULL DEFAULT 'pending',
    "malariaStatus" TEXT NOT NULL DEFAULT 'pending',
    "status" TEXT NOT NULL DEFAULT 'quarantine',
    "screenedBy" TEXT,
    CONSTRAINT "BloodUnit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BloodCrossmatchIssue" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "requestNo" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "admissionId" TEXT,
    "unitId" TEXT NOT NULL,
    "compatibility" TEXT NOT NULL DEFAULT 'compatible',
    "crossmatchedBy" TEXT NOT NULL,
    "issuedBy" TEXT,
    "issuedAt" TIMESTAMP(3),
    "transfusedAt" TIMESTAMP(3),
    "transfusionReaction" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BloodCrossmatchIssue_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RadiologyStudy_hospitalId_accessionNo_key" ON "RadiologyStudy"("hospitalId", "accessionNo");
CREATE INDEX "RadiologyStudy_tenantId_hospitalId_status_idx" ON "RadiologyStudy"("tenantId", "hospitalId", "status");
CREATE UNIQUE INDEX "OtRoom_hospitalId_code_key" ON "OtRoom"("hospitalId", "code");
CREATE INDEX "OtRoom_tenantId_hospitalId_idx" ON "OtRoom"("tenantId", "hospitalId");
CREATE UNIQUE INDEX "OtSchedule_hospitalId_otNo_key" ON "OtSchedule"("hospitalId", "otNo");
CREATE INDEX "OtSchedule_tenantId_hospitalId_scheduledStart_idx" ON "OtSchedule"("tenantId", "hospitalId", "scheduledStart");
CREATE UNIQUE INDEX "BloodDonor_hospitalId_donorNo_key" ON "BloodDonor"("hospitalId", "donorNo");
CREATE INDEX "BloodDonor_tenantId_hospitalId_bloodGroup_idx" ON "BloodDonor"("tenantId", "hospitalId", "bloodGroup");
CREATE UNIQUE INDEX "BloodUnit_hospitalId_unitNo_key" ON "BloodUnit"("hospitalId", "unitNo");
CREATE INDEX "BloodUnit_tenantId_hospitalId_bloodGroup_status_idx" ON "BloodUnit"("tenantId", "hospitalId", "bloodGroup", "status");
CREATE UNIQUE INDEX "BloodCrossmatchIssue_hospitalId_requestNo_key" ON "BloodCrossmatchIssue"("hospitalId", "requestNo");
CREATE INDEX "BloodCrossmatchIssue_tenantId_hospitalId_patientId_idx" ON "BloodCrossmatchIssue"("tenantId", "hospitalId", "patientId");

ALTER TABLE "RadiologyStudy" ADD CONSTRAINT "RadiologyStudy_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RadiologyStudy" ADD CONSTRAINT "RadiologyStudy_radiologyOrderId_fkey" FOREIGN KEY ("radiologyOrderId") REFERENCES "RadiologyOrderRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RadiologyStudy" ADD CONSTRAINT "RadiologyStudy_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RadiologyStudy" ADD CONSTRAINT "RadiologyStudy_radiologistId_fkey" FOREIGN KEY ("radiologistId") REFERENCES "DoctorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OtRoom" ADD CONSTRAINT "OtRoom_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OtSchedule" ADD CONSTRAINT "OtSchedule_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OtSchedule" ADD CONSTRAINT "OtSchedule_otRoomId_fkey" FOREIGN KEY ("otRoomId") REFERENCES "OtRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OtSchedule" ADD CONSTRAINT "OtSchedule_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OtSchedule" ADD CONSTRAINT "OtSchedule_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "IpdAdmission"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OtSchedule" ADD CONSTRAINT "OtSchedule_surgeonId_fkey" FOREIGN KEY ("surgeonId") REFERENCES "DoctorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OtSchedule" ADD CONSTRAINT "OtSchedule_anaesthesiologistId_fkey" FOREIGN KEY ("anaesthesiologistId") REFERENCES "DoctorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BloodDonor" ADD CONSTRAINT "BloodDonor_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_donorId_fkey" FOREIGN KEY ("donorId") REFERENCES "BloodDonor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BloodCrossmatchIssue" ADD CONSTRAINT "BloodCrossmatchIssue_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BloodCrossmatchIssue" ADD CONSTRAINT "BloodCrossmatchIssue_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BloodCrossmatchIssue" ADD CONSTRAINT "BloodCrossmatchIssue_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "IpdAdmission"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BloodCrossmatchIssue" ADD CONSTRAINT "BloodCrossmatchIssue_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "BloodUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RadiologyStudy" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OtRoom" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OtSchedule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BloodDonor" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BloodUnit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BloodCrossmatchIssue" ENABLE ROW LEVEL SECURITY;
