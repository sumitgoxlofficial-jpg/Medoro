-- Medoro HMS Phase 5: Pharmacy Integration
-- Bridges Doctor Desk PrescriptionOrder -> existing Medoro Pharmacy FEFO Batch / Sale / Voucher engine,
-- plus Drug Interaction Rules and immutable Controlled Medicine (Schedule H1/X/NDPS) Register.

CREATE TABLE "HospitalPharmacyDispense" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "dispenseNo" TEXT NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "totalPaise" BIGINT NOT NULL,
    "barcodeVerified" BOOLEAN NOT NULL DEFAULT false,
    "allergyOverrideNote" TEXT,
    "interactionWarnings" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "counselingNotes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'completed',
    "dispensedBy" TEXT NOT NULL,
    "dispensedByName" TEXT NOT NULL,
    "dispensedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HospitalPharmacyDispense_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DrugInteractionRule" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ingredientA" TEXT NOT NULL,
    "ingredientB" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "management" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DrugInteractionRule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ControlledMedicineLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,
    "medicineName" TEXT NOT NULL,
    "schedule" TEXT NOT NULL,
    "batchNo" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "prescriberReg" TEXT NOT NULL,
    "pharmacistId" TEXT NOT NULL,
    "pharmacist" TEXT NOT NULL,
    "witnessName" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ControlledMedicineLog_pkey" PRIMARY KEY ("id")
);

-- Indexes & Uniques
CREATE UNIQUE INDEX "HospitalPharmacyDispense_tenantId_dispenseNo_key" ON "HospitalPharmacyDispense"("tenantId", "dispenseNo");
CREATE INDEX "HospitalPharmacyDispense_tenantId_hospitalId_dispensedAt_idx" ON "HospitalPharmacyDispense"("tenantId", "hospitalId", "dispensedAt");
CREATE INDEX "HospitalPharmacyDispense_tenantId_prescriptionId_idx" ON "HospitalPharmacyDispense"("tenantId", "prescriptionId");

CREATE UNIQUE INDEX "DrugInteractionRule_tenantId_ingredientA_ingredientB_key" ON "DrugInteractionRule"("tenantId", "ingredientA", "ingredientB");
CREATE INDEX "DrugInteractionRule_tenantId_active_idx" ON "DrugInteractionRule"("tenantId", "active");

CREATE INDEX "ControlledMedicineLog_tenantId_hospitalId_at_idx" ON "ControlledMedicineLog"("tenantId", "hospitalId", "at");
CREATE INDEX "ControlledMedicineLog_tenantId_patientId_idx" ON "ControlledMedicineLog"("tenantId", "patientId");

-- Foreign Keys
ALTER TABLE "HospitalPharmacyDispense" ADD CONSTRAINT "HospitalPharmacyDispense_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalPharmacyDispense" ADD CONSTRAINT "HospitalPharmacyDispense_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "PrescriptionOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalPharmacyDispense" ADD CONSTRAINT "HospitalPharmacyDispense_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalPharmacyDispense" ADD CONSTRAINT "HospitalPharmacyDispense_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ControlledMedicineLog" ADD CONSTRAINT "ControlledMedicineLog_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ControlledMedicineLog" ADD CONSTRAINT "ControlledMedicineLog_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row Level Security
ALTER TABLE "HospitalPharmacyDispense" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DrugInteractionRule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ControlledMedicineLog" ENABLE ROW LEVEL SECURITY;

-- Immutability: Controlled medicine register rows cannot be modified or deleted
CREATE TRIGGER controlled_medicine_log_append_only
  BEFORE UPDATE OR DELETE ON "ControlledMedicineLog"
  FOR EACH ROW EXECUTE FUNCTION medoro_block_change();
