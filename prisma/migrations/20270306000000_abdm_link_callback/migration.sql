ALTER TABLE "AbdmSession" ADD COLUMN "linkRequest" TEXT,
  ADD COLUMN "linkExpires" TIMESTAMP(3), ADD COLUMN "linkResult" TEXT,
  ADD COLUMN "linkReceipt" TEXT, ADD COLUMN "linkSecret" TEXT;
CREATE UNIQUE INDEX "AbdmSession_linkRequest_key" ON "AbdmSession"("linkRequest");
