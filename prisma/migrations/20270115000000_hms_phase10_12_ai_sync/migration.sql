-- Medoro HMS Phase 10 & 12: AI Governance Log & Hybrid On-Premise / Cloud Sync

CREATE TABLE "AiAssistanceLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT,
    "patientId" TEXT,
    "userId" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "capability" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "modelName" TEXT NOT NULL,
    "promptSummary" TEXT NOT NULL,
    "draftOutput" TEXT NOT NULL,
    "isDraft" BOOLEAN NOT NULL DEFAULT true,
    "humanReviewedBy" TEXT,
    "humanReviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AiAssistanceLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SyncNode" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT,
    "nodeCode" TEXT NOT NULL,
    "nodeType" TEXT NOT NULL,
    "deviceFingerprint" TEXT NOT NULL,
    "softwareVersion" TEXT NOT NULL,
    "lastCursorSeq" BIGINT NOT NULL DEFAULT 0,
    "lastHeartbeatAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SyncNode_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HybridSyncBatch" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "fromCursorSeq" BIGINT NOT NULL,
    "toCursorSeq" BIGINT NOT NULL,
    "recordCount" INTEGER NOT NULL,
    "conflictPolicy" TEXT NOT NULL DEFAULT 'clinical_append_only',
    "payloadSha256" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'applied',
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HybridSyncBatch_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AiAssistanceLog_tenantId_hospitalId_createdAt_idx" ON "AiAssistanceLog"("tenantId", "hospitalId", "createdAt");
CREATE UNIQUE INDEX "SyncNode_tenantId_nodeCode_key" ON "SyncNode"("tenantId", "nodeCode");
CREATE INDEX "SyncNode_tenantId_hospitalId_nodeType_idx" ON "SyncNode"("tenantId", "hospitalId", "nodeType");
CREATE INDEX "HybridSyncBatch_tenantId_nodeId_syncedAt_idx" ON "HybridSyncBatch"("tenantId", "nodeId", "syncedAt");

ALTER TABLE "AiAssistanceLog" ADD CONSTRAINT "AiAssistanceLog_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SyncNode" ADD CONSTRAINT "SyncNode_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HybridSyncBatch" ADD CONSTRAINT "HybridSyncBatch_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "SyncNode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AiAssistanceLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SyncNode" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HybridSyncBatch" ENABLE ROW LEVEL SECURITY;
