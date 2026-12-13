-- MEDORO PharmaFlow core: pharmacy branches, counters, queue categories, collection slots, orders, bookings, tokens,
-- stock reservations, preparation records, message templates, HMIS connectors and prescription versioning.
-- Forward-only. Existing tables only gain nullable / defaulted columns (PrescriptionOrder, PrescriptionLine); no data is rewritten.

ALTER TABLE "PrescriptionLine" ADD COLUMN     "dosageForm" TEXT,
ADD COLUMN     "refills" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "strength" TEXT;

ALTER TABLE "PrescriptionOrder" ADD COLUMN     "amendedAt" TIMESTAMP(3),
ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "externalRef" TEXT,
ADD COLUMN     "pharmacyReceivedAt" TIMESTAMP(3),
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'hms',
ADD COLUMN     "supersededById" TEXT,
ADD COLUMN     "transmittedAt" TIMESTAMP(3),
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE "PfPharmacy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "displayTokenHash" TEXT,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PfPharmacy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfQueueCategory" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "pharmacyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenPrefix" TEXT NOT NULL,
    "priorityRank" INTEGER NOT NULL DEFAULT 4,
    "color" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PfQueueCategory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfCounter" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "pharmacyId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "categoryIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "assignedUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'closed',
    "maxWorkload" INTEGER NOT NULL DEFAULT 5,
    "avgServiceSec" INTEGER NOT NULL DEFAULT 240,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PfCounter_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfStaffAssignment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "pharmacyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "counterId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PfStaffAssignment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfCollectionSlot" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "pharmacyId" TEXT NOT NULL,
    "slotDate" DATE NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "booked" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PfCollectionSlot_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfOrder" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "pharmacyId" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "prescriptionVersion" INTEGER NOT NULL,
    "patientId" TEXT NOT NULL,
    "orderNo" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'received',
    "bookingType" TEXT,
    "categoryId" TEXT,
    "counterId" TEXT,
    "priorityRank" INTEGER NOT NULL DEFAULT 4,
    "collectionDate" DATE,
    "collectionStart" TEXT,
    "source" TEXT NOT NULL DEFAULT 'hms',
    "trackingToken" TEXT NOT NULL,
    "trackingRevokedAt" TIMESTAMP(3),
    "verifiedBy" TEXT,
    "verifiedByName" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "clarificationNote" TEXT,
    "preparationStartedAt" TIMESTAMP(3),
    "preparedBy" TEXT,
    "preparedByName" TEXT,
    "preparedAt" TIMESTAMP(3),
    "readyAt" TIMESTAMP(3),
    "arrivedAt" TIMESTAMP(3),
    "dispensedAt" TIMESTAMP(3),
    "dispensedBy" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "noShowAt" TIMESTAMP(3),
    "promisedAt" TIMESTAMP(3),
    "delayAlertedAt" TIMESTAMP(3),
    "invoiceId" TEXT,
    "saleId" TEXT,
    "dispenseId" TEXT,
    "paymentStatus" TEXT NOT NULL DEFAULT 'unbilled',
    "fulfilment" TEXT NOT NULL DEFAULT 'pending',
    "safetyAlerts" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PfOrder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfOrderItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "prescriptionLineId" TEXT,
    "medicineId" TEXT,
    "medicineName" TEXT NOT NULL,
    "genericName" TEXT,
    "strength" TEXT,
    "dosage" TEXT,
    "frequency" TEXT,
    "durationDays" INTEGER,
    "instructions" TEXT,
    "requestedQty" INTEGER NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'pack',
    "verifiedQty" INTEGER,
    "preparedQty" INTEGER NOT NULL DEFAULT 0,
    "dispensedQty" INTEGER NOT NULL DEFAULT 0,
    "availability" TEXT NOT NULL DEFAULT 'unknown',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "substituteMedicineId" TEXT,
    "substitutionNote" TEXT,
    "substitutionApprovedBy" TEXT,
    "shortageNote" TEXT,
    "unitPricePaise" BIGINT,
    "gstRate" INTEGER,

    CONSTRAINT "PfOrderItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfBooking" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "pharmacyId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "prescriptionVersion" INTEGER NOT NULL,
    "bookingNo" TEXT NOT NULL,
    "bookingType" TEXT NOT NULL,
    "collectionDate" DATE NOT NULL,
    "slotId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'confirmed',
    "source" TEXT NOT NULL,
    "rescheduledFromId" TEXT,
    "rescheduleCount" INTEGER NOT NULL DEFAULT 0,
    "reminderSentAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PfBooking_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfQueueToken" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "pharmacyId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "counterId" TEXT,
    "queueDate" DATE NOT NULL,
    "tokenSeq" INTEGER NOT NULL,
    "tokenNo" TEXT NOT NULL,
    "priorityRank" INTEGER NOT NULL DEFAULT 4,
    "status" TEXT NOT NULL DEFAULT 'waiting',
    "calledAt" TIMESTAMP(3),
    "callCount" INTEGER NOT NULL DEFAULT 0,
    "servedAt" TIMESTAMP(3),
    "estimatedWaitMinutes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PfQueueToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfOrderEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "pharmacyId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "actorId" TEXT,
    "actorName" TEXT,
    "note" TEXT,
    "meta" JSONB,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PfOrderEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfStockReservation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),

    CONSTRAINT "PfStockReservation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfPreparation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "pharmacistId" TEXT NOT NULL,
    "pharmacistName" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "shortages" JSONB NOT NULL DEFAULT '[]',
    "notes" TEXT,

    CONSTRAINT "PfPreparation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfMessageTemplate" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "pharmacyId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en',
    "body" TEXT NOT NULL,
    "metaTemplateName" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PfMessageTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfIntegrationConnection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "apiKeyHash" TEXT,
    "apiKeyPrefix" TEXT,
    "config" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'active',
    "lastEventAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "lastError" TEXT,
    "lastErrorAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PfIntegrationConnection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PfIntegrationEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "direction" TEXT NOT NULL DEFAULT 'inbound',
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'received',
    "prescriptionId" TEXT,
    "orderId" TEXT,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PfIntegrationEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PrescriptionVersion" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "reason" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrescriptionVersion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PfPharmacy_tenantId_hospitalId_active_idx" ON "PfPharmacy"("tenantId", "hospitalId", "active");

CREATE UNIQUE INDEX "PfPharmacy_hospitalId_code_key" ON "PfPharmacy"("hospitalId", "code");

CREATE INDEX "PfQueueCategory_tenantId_pharmacyId_active_idx" ON "PfQueueCategory"("tenantId", "pharmacyId", "active");

CREATE UNIQUE INDEX "PfQueueCategory_pharmacyId_code_key" ON "PfQueueCategory"("pharmacyId", "code");

CREATE INDEX "PfCounter_tenantId_pharmacyId_status_idx" ON "PfCounter"("tenantId", "pharmacyId", "status");

CREATE UNIQUE INDEX "PfCounter_pharmacyId_number_key" ON "PfCounter"("pharmacyId", "number");

CREATE INDEX "PfStaffAssignment_tenantId_userId_idx" ON "PfStaffAssignment"("tenantId", "userId");

CREATE UNIQUE INDEX "PfStaffAssignment_pharmacyId_userId_key" ON "PfStaffAssignment"("pharmacyId", "userId");

CREATE INDEX "PfCollectionSlot_tenantId_pharmacyId_slotDate_idx" ON "PfCollectionSlot"("tenantId", "pharmacyId", "slotDate");

CREATE UNIQUE INDEX "PfCollectionSlot_pharmacyId_slotDate_startTime_key" ON "PfCollectionSlot"("pharmacyId", "slotDate", "startTime");

CREATE UNIQUE INDEX "PfOrder_trackingToken_key" ON "PfOrder"("trackingToken");

CREATE INDEX "PfOrder_tenantId_pharmacyId_status_idx" ON "PfOrder"("tenantId", "pharmacyId", "status");

CREATE INDEX "PfOrder_tenantId_pharmacyId_collectionDate_idx" ON "PfOrder"("tenantId", "pharmacyId", "collectionDate");

CREATE INDEX "PfOrder_tenantId_patientId_createdAt_idx" ON "PfOrder"("tenantId", "patientId", "createdAt");

CREATE INDEX "PfOrder_prescriptionId_idx" ON "PfOrder"("prescriptionId");

CREATE UNIQUE INDEX "PfOrder_tenantId_orderNo_key" ON "PfOrder"("tenantId", "orderNo");

CREATE INDEX "PfOrderItem_tenantId_orderId_idx" ON "PfOrderItem"("tenantId", "orderId");

CREATE INDEX "PfBooking_tenantId_pharmacyId_collectionDate_status_idx" ON "PfBooking"("tenantId", "pharmacyId", "collectionDate", "status");

CREATE INDEX "PfBooking_orderId_idx" ON "PfBooking"("orderId");

CREATE UNIQUE INDEX "PfBooking_tenantId_bookingNo_key" ON "PfBooking"("tenantId", "bookingNo");

CREATE INDEX "PfQueueToken_tenantId_pharmacyId_queueDate_status_priorityR_idx" ON "PfQueueToken"("tenantId", "pharmacyId", "queueDate", "status", "priorityRank");

CREATE INDEX "PfQueueToken_orderId_idx" ON "PfQueueToken"("orderId");

CREATE UNIQUE INDEX "PfQueueToken_pharmacyId_categoryId_queueDate_tokenSeq_key" ON "PfQueueToken"("pharmacyId", "categoryId", "queueDate", "tokenSeq");

CREATE INDEX "PfOrderEvent_orderId_at_idx" ON "PfOrderEvent"("orderId", "at");

CREATE INDEX "PfOrderEvent_tenantId_pharmacyId_at_idx" ON "PfOrderEvent"("tenantId", "pharmacyId", "at");

CREATE INDEX "PfStockReservation_batchId_status_idx" ON "PfStockReservation"("batchId", "status");

CREATE INDEX "PfStockReservation_orderId_status_idx" ON "PfStockReservation"("orderId", "status");

CREATE INDEX "PfStockReservation_tenantId_branchId_status_expiresAt_idx" ON "PfStockReservation"("tenantId", "branchId", "status", "expiresAt");

CREATE INDEX "PfPreparation_orderId_idx" ON "PfPreparation"("orderId");

CREATE UNIQUE INDEX "PfMessageTemplate_pharmacyId_eventType_channel_language_key" ON "PfMessageTemplate"("pharmacyId", "eventType", "channel", "language");

CREATE UNIQUE INDEX "PfIntegrationConnection_apiKeyHash_key" ON "PfIntegrationConnection"("apiKeyHash");

CREATE INDEX "PfIntegrationConnection_tenantId_hospitalId_status_idx" ON "PfIntegrationConnection"("tenantId", "hospitalId", "status");

CREATE INDEX "PfIntegrationEvent_tenantId_status_createdAt_idx" ON "PfIntegrationEvent"("tenantId", "status", "createdAt");

CREATE UNIQUE INDEX "PfIntegrationEvent_connectionId_externalId_key" ON "PfIntegrationEvent"("connectionId", "externalId");

CREATE UNIQUE INDEX "PrescriptionVersion_prescriptionId_version_key" ON "PrescriptionVersion"("prescriptionId", "version");

ALTER TABLE "PfPharmacy" ADD CONSTRAINT "PfPharmacy_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfQueueCategory" ADD CONSTRAINT "PfQueueCategory_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "PfPharmacy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfCounter" ADD CONSTRAINT "PfCounter_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "PfPharmacy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfStaffAssignment" ADD CONSTRAINT "PfStaffAssignment_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "PfPharmacy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfCollectionSlot" ADD CONSTRAINT "PfCollectionSlot_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "PfPharmacy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfOrder" ADD CONSTRAINT "PfOrder_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfOrder" ADD CONSTRAINT "PfOrder_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "PfPharmacy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfOrder" ADD CONSTRAINT "PfOrder_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "PrescriptionOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfOrder" ADD CONSTRAINT "PfOrder_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfOrder" ADD CONSTRAINT "PfOrder_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "PfQueueCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PfOrder" ADD CONSTRAINT "PfOrder_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "PfCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PfOrder" ADD CONSTRAINT "PfOrder_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "HospitalInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PfOrderItem" ADD CONSTRAINT "PfOrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PfOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfBooking" ADD CONSTRAINT "PfBooking_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "PfPharmacy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfBooking" ADD CONSTRAINT "PfBooking_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PfOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfBooking" ADD CONSTRAINT "PfBooking_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfBooking" ADD CONSTRAINT "PfBooking_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "PrescriptionOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfBooking" ADD CONSTRAINT "PfBooking_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "PfCollectionSlot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PfQueueToken" ADD CONSTRAINT "PfQueueToken_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "PfPharmacy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfQueueToken" ADD CONSTRAINT "PfQueueToken_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PfOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfQueueToken" ADD CONSTRAINT "PfQueueToken_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "PfQueueCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfQueueToken" ADD CONSTRAINT "PfQueueToken_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "PfCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PfOrderEvent" ADD CONSTRAINT "PfOrderEvent_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "PfPharmacy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfOrderEvent" ADD CONSTRAINT "PfOrderEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PfOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfStockReservation" ADD CONSTRAINT "PfStockReservation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PfOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfStockReservation" ADD CONSTRAINT "PfStockReservation_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfPreparation" ADD CONSTRAINT "PfPreparation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PfOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfMessageTemplate" ADD CONSTRAINT "PfMessageTemplate_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "PfPharmacy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfIntegrationConnection" ADD CONSTRAINT "PfIntegrationConnection_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PfIntegrationEvent" ADD CONSTRAINT "PfIntegrationEvent_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "PfIntegrationConnection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrescriptionVersion" ADD CONSTRAINT "PrescriptionVersion_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "PrescriptionOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One open order per prescription: cancelled / expired / superseded orders may be followed by a new one.
CREATE UNIQUE INDEX "PfOrder_open_per_prescription_key" ON "PfOrder"("prescriptionId")
  WHERE "status" NOT IN ('cancelled', 'expired', 'superseded', 'no_show');

-- Order history and integration events are append-only.
CREATE TRIGGER pf_order_event_append_only BEFORE UPDATE OR DELETE ON "PfOrderEvent"
  FOR EACH ROW EXECUTE FUNCTION medoro_block_change();
CREATE TRIGGER prescription_version_append_only BEFORE UPDATE OR DELETE ON "PrescriptionVersion"
  FOR EACH ROW EXECUTE FUNCTION medoro_block_change();

-- Live updates: staff dashboards, counter consoles, the display board and patient tracking refresh on commit.
CREATE TRIGGER pforder_notify AFTER INSERT OR UPDATE OR DELETE ON "PfOrder" FOR EACH ROW EXECUTE FUNCTION medoro_notify_change();
CREATE TRIGGER pfqueuetoken_notify AFTER INSERT OR UPDATE OR DELETE ON "PfQueueToken" FOR EACH ROW EXECUTE FUNCTION medoro_notify_change();
CREATE TRIGGER pfbooking_notify AFTER INSERT OR UPDATE OR DELETE ON "PfBooking" FOR EACH ROW EXECUTE FUNCTION medoro_notify_change();
CREATE TRIGGER pfcounter_notify AFTER INSERT OR UPDATE OR DELETE ON "PfCounter" FOR EACH ROW EXECUTE FUNCTION medoro_notify_change();
CREATE TRIGGER pfcollectionslot_notify AFTER INSERT OR UPDATE OR DELETE ON "PfCollectionSlot" FOR EACH ROW EXECUTE FUNCTION medoro_notify_change();
CREATE TRIGGER pforderitem_notify AFTER INSERT OR UPDATE OR DELETE ON "PfOrderItem" FOR EACH ROW EXECUTE FUNCTION medoro_notify_change();

-- Row-level security readiness (policies are generated by src/server/rls.ts during the staged rollout).
ALTER TABLE "PfPharmacy" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfQueueCategory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfStaffAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfCollectionSlot" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfOrderItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfBooking" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfQueueToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfOrderEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfStockReservation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfPreparation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfMessageTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfIntegrationConnection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PfIntegrationEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrescriptionVersion" ENABLE ROW LEVEL SECURITY;
