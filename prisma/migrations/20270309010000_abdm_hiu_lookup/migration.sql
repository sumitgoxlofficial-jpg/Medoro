ALTER TABLE "AbdmSession" ADD COLUMN "hiuLookup" TEXT;
CREATE UNIQUE INDEX "AbdmSession_hiuLookup_key" ON "AbdmSession"("hiuLookup");
