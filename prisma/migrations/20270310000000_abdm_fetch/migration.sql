ALTER TABLE "AbdmSession" ADD COLUMN "fetchRequest" TEXT, ADD COLUMN "fetchReceipt" TEXT,
  ADD COLUMN "fetchUntil" TIMESTAMP(3), ADD COLUMN "fetchStatus" TEXT, ADD COLUMN "fetchIndex" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "AbdmSession_fetchRequest_key" ON "AbdmSession"("fetchRequest");
