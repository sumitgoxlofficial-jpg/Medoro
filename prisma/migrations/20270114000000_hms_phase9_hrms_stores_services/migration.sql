-- Medoro HMS Phase 9: Hospital HRMS Roster Bridge, Non-Pharma Stores & Additional Services

CREATE TABLE "HmsStaffRoster" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentId" TEXT,
    "userId" TEXT,
    "hrProfileId" TEXT,
    "staffCode" TEXT NOT NULL,
    "staffName" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "credentialNo" TEXT,
    "shiftName" TEXT NOT NULL,
    "rosterDate" DATE NOT NULL,
    "attendanceStatus" TEXT NOT NULL DEFAULT 'scheduled',
    "trainingTopic" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HmsStaffRoster_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HospitalStore" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "storeType" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "HospitalStore_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HospitalStoreItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "skuCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'unit',
    "reorderLevel" INTEGER NOT NULL DEFAULT 10,
    "isAsset" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "HospitalStoreItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HospitalStoreStock" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "batchOrAssetTag" TEXT NOT NULL,
    "qtyOnHand" INTEGER NOT NULL DEFAULT 0,
    "expiryDate" DATE,
    "nextMaintDue" DATE,
    "vendorName" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HospitalStoreStock_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HospitalServiceTicket" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "patientId" TEXT,
    "ticketNo" TEXT NOT NULL,
    "serviceArea" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "status" TEXT NOT NULL DEFAULT 'open',
    "assignedToName" TEXT,
    "requestedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "HospitalServiceTicket_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BirthDeathRecord" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "recordNo" TEXT NOT NULL,
    "recordType" TEXT NOT NULL,
    "patientId" TEXT,
    "motherPatientId" TEXT,
    "fullName" TEXT NOT NULL,
    "gender" TEXT NOT NULL,
    "eventAt" TIMESTAMP(3) NOT NULL,
    "weightGrams" INTEGER,
    "causeOfDeath" TEXT,
    "certifiedByDoctorId" TEXT,
    "certificateNo" TEXT,
    "mrdLocation" TEXT,
    "recordedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BirthDeathRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PatientGrievance" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "patientId" TEXT,
    "departmentId" TEXT,
    "grievanceNo" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'medium',
    "description" TEXT NOT NULL,
    "aiSuggestedDept" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "assignedToName" TEXT,
    "resolutionNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    CONSTRAINT "PatientGrievance_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HmsStaffRoster_hospitalId_staffCode_rosterDate_shiftName_key" ON "HmsStaffRoster"("hospitalId", "staffCode", "rosterDate", "shiftName");
CREATE INDEX "HmsStaffRoster_tenantId_hospitalId_rosterDate_idx" ON "HmsStaffRoster"("tenantId", "hospitalId", "rosterDate");
CREATE UNIQUE INDEX "HospitalStore_hospitalId_code_key" ON "HospitalStore"("hospitalId", "code");
CREATE INDEX "HospitalStore_tenantId_hospitalId_idx" ON "HospitalStore"("tenantId", "hospitalId");
CREATE UNIQUE INDEX "HospitalStoreItem_tenantId_skuCode_key" ON "HospitalStoreItem"("tenantId", "skuCode");
CREATE INDEX "HospitalStoreItem_tenantId_category_idx" ON "HospitalStoreItem"("tenantId", "category");
CREATE UNIQUE INDEX "HospitalStoreStock_storeId_itemId_batchOrAssetTag_key" ON "HospitalStoreStock"("storeId", "itemId", "batchOrAssetTag");
CREATE INDEX "HospitalStoreStock_tenantId_storeId_idx" ON "HospitalStoreStock"("tenantId", "storeId");
CREATE UNIQUE INDEX "HospitalServiceTicket_hospitalId_ticketNo_key" ON "HospitalServiceTicket"("hospitalId", "ticketNo");
CREATE INDEX "HospitalServiceTicket_tenantId_hospitalId_serviceArea_stat_idx" ON "HospitalServiceTicket"("tenantId", "hospitalId", "serviceArea", "status");
CREATE UNIQUE INDEX "BirthDeathRecord_hospitalId_recordNo_key" ON "BirthDeathRecord"("hospitalId", "recordNo");
CREATE INDEX "BirthDeathRecord_tenantId_hospitalId_recordType_idx" ON "BirthDeathRecord"("tenantId", "hospitalId", "recordType");
CREATE UNIQUE INDEX "PatientGrievance_hospitalId_grievanceNo_key" ON "PatientGrievance"("hospitalId", "grievanceNo");
CREATE INDEX "PatientGrievance_tenantId_hospitalId_status_idx" ON "PatientGrievance"("tenantId", "hospitalId", "status");

ALTER TABLE "HmsStaffRoster" ADD CONSTRAINT "HmsStaffRoster_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HmsStaffRoster" ADD CONSTRAINT "HmsStaffRoster_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HospitalDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HospitalStore" ADD CONSTRAINT "HospitalStore_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalStore" ADD CONSTRAINT "HospitalStore_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HospitalDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HospitalStoreStock" ADD CONSTRAINT "HospitalStoreStock_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "HospitalStore"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalStoreStock" ADD CONSTRAINT "HospitalStoreStock_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "HospitalStoreItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalServiceTicket" ADD CONSTRAINT "HospitalServiceTicket_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalServiceTicket" ADD CONSTRAINT "HospitalServiceTicket_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BirthDeathRecord" ADD CONSTRAINT "BirthDeathRecord_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BirthDeathRecord" ADD CONSTRAINT "BirthDeathRecord_certifiedByDoctorId_fkey" FOREIGN KEY ("certifiedByDoctorId") REFERENCES "DoctorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PatientGrievance" ADD CONSTRAINT "PatientGrievance_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientGrievance" ADD CONSTRAINT "PatientGrievance_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PatientGrievance" ADD CONSTRAINT "PatientGrievance_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "HospitalDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "HmsStaffRoster" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HospitalStore" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HospitalStoreItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HospitalStoreStock" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HospitalServiceTicket" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BirthDeathRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PatientGrievance" ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER birth_death_record_append_only
  BEFORE UPDATE OR DELETE ON "BirthDeathRecord"
  FOR EACH ROW EXECUTE FUNCTION medoro_block_change();
