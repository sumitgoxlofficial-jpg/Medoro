ALTER TABLE "AbdmSession" ADD COLUMN "hiuRequest" TEXT, ADD COLUMN "hiuReceipt" TEXT,
  ADD COLUMN "hiuSecret" TEXT, ADD COLUMN "hiuStatus" TEXT,
  ADD COLUMN "hiuUntil" TIMESTAMP(3), ADD COLUMN "hiuErase" TIMESTAMP(3);
CREATE UNIQUE INDEX "AbdmSession_hiuRequest_key" ON "AbdmSession"("hiuRequest");
