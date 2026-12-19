ALTER TABLE "AbdmSession" ADD COLUMN "careRequest" TEXT,
  ADD COLUMN "careReceipt" TEXT, ADD COLUMN "careStatus" TEXT, ADD COLUMN "careUntil" TIMESTAMP(3);
CREATE UNIQUE INDEX "AbdmSession_careRequest_key" ON "AbdmSession"("careRequest");
