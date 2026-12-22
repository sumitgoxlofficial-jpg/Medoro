ALTER TABLE "AbdmSession" ADD COLUMN "contextRequest" TEXT, ADD COLUMN "contextReceipt" TEXT,
  ADD COLUMN "contextUntil" TIMESTAMP(3), ADD COLUMN "contextStatus" TEXT;
CREATE UNIQUE INDEX "AbdmSession_contextRequest_key" ON "AbdmSession"("contextRequest");
