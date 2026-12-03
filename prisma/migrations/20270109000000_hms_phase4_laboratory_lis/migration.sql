-- Medoro HMS Phase 4: Laboratory Information System (LIS)
-- Test catalogue, parameters, reference ranges, sample collection & barcoding,
-- chain-of-custody tracking, QC runs, versioned pathologist-verified results & critical alerts.

ALTER TABLE "LabOrderRequest"
  ALTER COLUMN "encounterId" DROP NOT NULL,
  ALTER COLUMN "doctorId" DROP NOT NULL,
  ADD COLUMN "testCatalogId" TEXT,
  ADD COLUMN "sampleId" TEXT,
  ADD COLUMN "labSection" TEXT,
  ADD COLUMN "registeredAt" TIMESTAMP(3);

CREATE TABLE "LabTestCatalog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "testCode" TEXT NOT NULL,
    "testName" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "sampleType" TEXT NOT NULL,
    "containerType" TEXT NOT NULL DEFAULT 'Plain',
    "tatMinutes" INTEGER NOT NULL DEFAULT 120,
    "pricePaise" BIGINT NOT NULL DEFAULT 0,
    "requiresPathologistVerify" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LabTestCatalog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LabTestParameter" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "testCatalogId" TEXT NOT NULL,
    "parameterCode" TEXT NOT NULL,
    "parameterName" TEXT NOT NULL,
    "unit" TEXT,
    "dataType" TEXT NOT NULL DEFAULT 'numeric',
    "decimalPlaces" INTEGER NOT NULL DEFAULT 2,
    "displayOrder" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "LabTestParameter_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LabReferenceRange" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "parameterId" TEXT NOT NULL,
    "gender" TEXT NOT NULL DEFAULT 'all',
    "ageMinDays" INTEGER NOT NULL DEFAULT 0,
    "ageMaxDays" INTEGER NOT NULL DEFAULT 36500,
    "normalLow" DOUBLE PRECISION,
    "normalHigh" DOUBLE PRECISION,
    "normalText" TEXT,
    "criticalLow" DOUBLE PRECISION,
    "criticalHigh" DOUBLE PRECISION,
    CONSTRAINT "LabReferenceRange_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LabSample" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "accessionNo" TEXT NOT NULL,
    "barcode" TEXT NOT NULL,
    "sampleType" TEXT NOT NULL,
    "containerType" TEXT NOT NULL,
    "labSection" TEXT,
    "status" TEXT NOT NULL DEFAULT 'collected',
    "collectedBy" TEXT NOT NULL,
    "collectedByName" TEXT NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receivedBy" TEXT,
    "receivedByName" TEXT,
    "receivedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    CONSTRAINT "LabSample_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LabSampleEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sampleId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "location" TEXT,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "note" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LabSampleEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LabQcRun" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "labSection" TEXT NOT NULL,
    "analyzerName" TEXT NOT NULL,
    "controlLotNo" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT 'level_1',
    "testCode" TEXT NOT NULL,
    "measuredValue" DOUBLE PRECISION NOT NULL,
    "targetMean" DOUBLE PRECISION NOT NULL,
    "targetSd" DOUBLE PRECISION NOT NULL,
    "zScore" DOUBLE PRECISION NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "performedBy" TEXT NOT NULL,
    "performedName" TEXT NOT NULL,
    "performedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    CONSTRAINT "LabQcRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LabResultVersion" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "labOrderId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "sampleId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "supersedesId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "qcPassed" BOOLEAN NOT NULL DEFAULT false,
    "qcNotes" TEXT,
    "hasCriticalValue" BOOLEAN NOT NULL DEFAULT false,
    "reportHash" TEXT,
    "enteredBy" TEXT NOT NULL,
    "enteredByName" TEXT NOT NULL,
    "enteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedBy" TEXT,
    "verifiedByName" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "releasedAt" TIMESTAMP(3),
    "amendmentReason" TEXT,
    CONSTRAINT "LabResultVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LabResultItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "resultVersionId" TEXT NOT NULL,
    "parameterId" TEXT,
    "parameterCode" TEXT NOT NULL,
    "parameterName" TEXT NOT NULL,
    "valueNumeric" DOUBLE PRECISION,
    "valueText" TEXT,
    "unit" TEXT,
    "refRangeDisplay" TEXT,
    "flag" TEXT NOT NULL DEFAULT 'normal',
    "source" TEXT NOT NULL DEFAULT 'manual',
    CONSTRAINT "LabResultItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LabCriticalAlert" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "labOrderId" TEXT NOT NULL,
    "resultVersionId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "parameterName" TEXT NOT NULL,
    "observedValue" TEXT NOT NULL,
    "flag" TEXT NOT NULL,
    "notifiedTo" TEXT,
    "acknowledgedBy" TEXT,
    "acknowledgedByName" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "acknowledgementNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LabCriticalAlert_pkey" PRIMARY KEY ("id")
);

-- Indexes & Uniques
CREATE INDEX "LabOrderRequest_tenantId_sampleId_idx" ON "LabOrderRequest"("tenantId", "sampleId");
CREATE UNIQUE INDEX "LabTestCatalog_organizationId_testCode_key" ON "LabTestCatalog"("organizationId", "testCode");
CREATE INDEX "LabTestCatalog_tenantId_category_active_idx" ON "LabTestCatalog"("tenantId", "category", "active");
CREATE UNIQUE INDEX "LabTestParameter_testCatalogId_parameterCode_key" ON "LabTestParameter"("testCatalogId", "parameterCode");
CREATE INDEX "LabTestParameter_tenantId_testCatalogId_idx" ON "LabTestParameter"("tenantId", "testCatalogId");
CREATE INDEX "LabReferenceRange_tenantId_parameterId_idx" ON "LabReferenceRange"("tenantId", "parameterId");
CREATE UNIQUE INDEX "LabSample_barcode_key" ON "LabSample"("barcode");
CREATE UNIQUE INDEX "LabSample_organizationId_accessionNo_key" ON "LabSample"("organizationId", "accessionNo");
CREATE INDEX "LabSample_tenantId_hospitalId_status_idx" ON "LabSample"("tenantId", "hospitalId", "status");
CREATE INDEX "LabSample_tenantId_patientId_idx" ON "LabSample"("tenantId", "patientId");
CREATE INDEX "LabSampleEvent_tenantId_sampleId_at_idx" ON "LabSampleEvent"("tenantId", "sampleId", "at");
CREATE INDEX "LabQcRun_tenantId_hospitalId_labSection_performedAt_idx" ON "LabQcRun"("tenantId", "hospitalId", "labSection", "performedAt");
CREATE INDEX "LabResultVersion_tenantId_labOrderId_version_idx" ON "LabResultVersion"("tenantId", "labOrderId", "version");
CREATE INDEX "LabResultVersion_tenantId_hospitalId_status_idx" ON "LabResultVersion"("tenantId", "hospitalId", "status");
CREATE INDEX "LabResultVersion_supersedesId_idx" ON "LabResultVersion"("supersedesId");
CREATE INDEX "LabResultItem_tenantId_resultVersionId_idx" ON "LabResultItem"("tenantId", "resultVersionId");
CREATE INDEX "LabCriticalAlert_tenantId_hospitalId_acknowledgedAt_idx" ON "LabCriticalAlert"("tenantId", "hospitalId", "acknowledgedAt");
CREATE INDEX "LabCriticalAlert_tenantId_patientId_idx" ON "LabCriticalAlert"("tenantId", "patientId");

-- Foreign Keys
ALTER TABLE "LabOrderRequest" ADD CONSTRAINT "LabOrderRequest_testCatalogId_fkey" FOREIGN KEY ("testCatalogId") REFERENCES "LabTestCatalog"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LabOrderRequest" ADD CONSTRAINT "LabOrderRequest_sampleId_fkey" FOREIGN KEY ("sampleId") REFERENCES "LabSample"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LabTestCatalog" ADD CONSTRAINT "LabTestCatalog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabTestParameter" ADD CONSTRAINT "LabTestParameter_testCatalogId_fkey" FOREIGN KEY ("testCatalogId") REFERENCES "LabTestCatalog"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabReferenceRange" ADD CONSTRAINT "LabReferenceRange_parameterId_fkey" FOREIGN KEY ("parameterId") REFERENCES "LabTestParameter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabSample" ADD CONSTRAINT "LabSample_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabSample" ADD CONSTRAINT "LabSample_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabSample" ADD CONSTRAINT "LabSample_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabSampleEvent" ADD CONSTRAINT "LabSampleEvent_sampleId_fkey" FOREIGN KEY ("sampleId") REFERENCES "LabSample"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabQcRun" ADD CONSTRAINT "LabQcRun_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabResultVersion" ADD CONSTRAINT "LabResultVersion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabResultVersion" ADD CONSTRAINT "LabResultVersion_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabResultVersion" ADD CONSTRAINT "LabResultVersion_labOrderId_fkey" FOREIGN KEY ("labOrderId") REFERENCES "LabOrderRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabResultVersion" ADD CONSTRAINT "LabResultVersion_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabResultVersion" ADD CONSTRAINT "LabResultVersion_sampleId_fkey" FOREIGN KEY ("sampleId") REFERENCES "LabSample"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LabResultItem" ADD CONSTRAINT "LabResultItem_resultVersionId_fkey" FOREIGN KEY ("resultVersionId") REFERENCES "LabResultVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabResultItem" ADD CONSTRAINT "LabResultItem_parameterId_fkey" FOREIGN KEY ("parameterId") REFERENCES "LabTestParameter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LabCriticalAlert" ADD CONSTRAINT "LabCriticalAlert_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabCriticalAlert" ADD CONSTRAINT "LabCriticalAlert_labOrderId_fkey" FOREIGN KEY ("labOrderId") REFERENCES "LabOrderRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabCriticalAlert" ADD CONSTRAINT "LabCriticalAlert_resultVersionId_fkey" FOREIGN KEY ("resultVersionId") REFERENCES "LabResultVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LabCriticalAlert" ADD CONSTRAINT "LabCriticalAlert_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row Level Security
ALTER TABLE "LabTestCatalog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabTestParameter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabReferenceRange" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabSample" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabSampleEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabQcRun" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabResultVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabResultItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LabCriticalAlert" ENABLE ROW LEVEL SECURITY;

-- Immutability triggers: verified lab reports & sample chain-of-custody events cannot be edited or deleted
CREATE TRIGGER lab_result_verified_immutable
  BEFORE UPDATE OR DELETE ON "LabResultVersion"
  FOR EACH ROW
  WHEN (OLD."status" = 'verified')
  EXECUTE FUNCTION medoro_block_change();

CREATE TRIGGER lab_sample_event_append_only
  BEFORE UPDATE OR DELETE ON "LabSampleEvent"
  FOR EACH ROW EXECUTE FUNCTION medoro_block_change();
