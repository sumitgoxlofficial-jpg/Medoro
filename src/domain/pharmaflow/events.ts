import type { Prisma } from "@prisma/client";
import { enqueueHmsOutboxEvent } from "@/domain/hms/outbox";
import type { Tx } from "@/server/db";

/** Domain event names published through the transactional outbox (HmsOutboxEvent). */
export const PF_EVENTS = [
  "PRESCRIPTION_FINALIZED",
  "PRESCRIPTION_TRANSMITTED",
  "PRESCRIPTION_RECEIVED",
  "PRESCRIPTION_UPDATED",
  "BOOKING_CREATED",
  "BOOKING_RESCHEDULED",
  "BOOKING_CANCELLED",
  "SLOT_RESERVED",
  "QUEUE_TOKEN_ISSUED",
  "PHARMACY_VERIFIED",
  "CLARIFICATION_REQUESTED",
  "PREPARATION_STARTED",
  "MEDICINE_RESERVED",
  "ORDER_READY",
  "PAYMENT_COMPLETED",
  "PATIENT_ARRIVED",
  "DISPENSING_COMPLETED",
  "INVENTORY_UPDATED",
  "NOTIFICATION_SENT",
  "NOTIFICATION_FAILED",
  "ORDER_CANCELLED",
  "ORDER_NO_SHOW",
  "ORDER_DELAYED",
] as const;
export type PfEvent = (typeof PF_EVENTS)[number];

/** The outbox eventType prefix every PharmaFlow event uses; the dispatcher in jobs.ts routes on it. */
export const PF_OUTBOX_PREFIX = "pharmaflow.";

/**
 * Publishes a PharmaFlow domain event inside the business transaction. The outbox worker delivers it after commit
 * (notifications, integration callbacks, analytics), so a rolled-back transaction never produces a message.
 */
export async function publishPfEvent(
  tx: Tx,
  input: { tenantId: string; hospitalId: string; pharmacyId: string; orderId?: string | null; event: PfEvent; payload?: Record<string, unknown> },
) {
  return enqueueHmsOutboxEvent(tx, {
    tenantId: input.tenantId,
    hospitalId: input.hospitalId,
    aggregateType: input.orderId ? "PfOrder" : "PfPharmacy",
    aggregateId: input.orderId ?? input.pharmacyId,
    eventType: `${PF_OUTBOX_PREFIX}${input.event}`,
    payload: { pharmacyId: input.pharmacyId, orderId: input.orderId ?? null, ...(input.payload ?? {}) } as Prisma.InputJsonValue,
  });
}

/** Appends to the immutable order history. */
export async function recordOrderEvent(
  tx: Tx,
  input: {
    tenantId: string;
    pharmacyId: string;
    orderId: string;
    kind: "order" | "booking" | "queue" | "payment" | "notification" | "integration" | "safety";
    action: string;
    fromStatus?: string | null;
    toStatus?: string | null;
    actorId?: string | null;
    actorName?: string | null;
    note?: string | null;
    meta?: Record<string, unknown>;
  },
) {
  return tx.pfOrderEvent.create({
    data: {
      tenantId: input.tenantId,
      pharmacyId: input.pharmacyId,
      orderId: input.orderId,
      kind: input.kind,
      action: input.action,
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      actorId: input.actorId ?? null,
      actorName: input.actorName ?? null,
      note: input.note ?? null,
      meta: (input.meta ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}
