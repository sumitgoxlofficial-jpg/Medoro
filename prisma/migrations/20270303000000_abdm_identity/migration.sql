-- CreateTable
CREATE TABLE "AbdmSession" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "hospitalId" TEXT,
    "branchId" TEXT,
    "patientId" TEXT,
    "customerId" TEXT,
    "actorId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "binding" TEXT,
    "sealed" TEXT,
    "lookup" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AbdmSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AbdmSession_tenantId_product_facilityId_status_idx" ON "AbdmSession"("tenantId", "product", "facilityId", "status");

-- CreateIndex
CREATE INDEX "AbdmSession_status_expiresAt_idx" ON "AbdmSession"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AbdmSession_tenantId_product_facilityId_lookup_key" ON "AbdmSession"("tenantId", "product", "facilityId", "lookup");

-- AddForeignKey
ALTER TABLE "AbdmSession" ADD CONSTRAINT "AbdmSession_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbdmSession" ADD CONSTRAINT "AbdmSession_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbdmSession" ADD CONSTRAINT "AbdmSession_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbdmSession" ADD CONSTRAINT "AbdmSession_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbdmSession" ADD CONSTRAINT "AbdmSession_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "AbdmSession" ADD CONSTRAINT "abdm_subject" CHECK (
  ("product" = 'hospital' AND "hospitalId" IS NOT NULL AND "facilityId" = "hospitalId" AND "patientId" IS NOT NULL AND "branchId" IS NULL AND "customerId" IS NULL)
  OR ("product" = 'pharmacy' AND "branchId" IS NOT NULL AND "facilityId" = "branchId" AND "customerId" IS NOT NULL AND "hospitalId" IS NULL AND "patientId" IS NULL)
);
CREATE UNIQUE INDEX "abdm_active_patient" ON "AbdmSession" ("tenantId","facilityId","patientId") WHERE "status" = 'linked';
CREATE UNIQUE INDEX "abdm_active_customer" ON "AbdmSession" ("tenantId","facilityId","customerId") WHERE "status" = 'linked';
