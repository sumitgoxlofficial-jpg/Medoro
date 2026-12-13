import { db, type Tx } from "@/server/db";
import type { Prisma } from "@prisma/client";
import { log } from "@/server/log";

export async function enqueueHmsOutboxEvent(
  tx: Tx,
  input: {
    tenantId: string;
    hospitalId?: string | null;
    aggregateType: string;
    aggregateId: string;
    eventType: string;
    payload: Prisma.InputJsonValue;
  },
) {
  return tx.hmsOutboxEvent.create({
    data: {
      tenantId: input.tenantId,
      hospitalId: input.hospitalId ?? null,
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      eventType: input.eventType,
      payloadJson: input.payload,
      status: "pending",
      nextRetryAt: new Date(),
    },
  });
}

export async function hmsOutboxTick(now = new Date()) {
  const pending = await db.hmsOutboxEvent.findMany({
    where: {
      status: "pending",
      nextRetryAt: { lte: now },
      attempts: { lt: 5 },
    },
    orderBy: { createdAt: "asc" },
    take: 40,
  });

  let dispatched = 0;
  let failed = 0;

  for (const evt of pending) {
    try {
      const payload = (evt.payloadJson ?? {}) as Record<string, unknown>;
      if (evt.eventType === "hms.notification.dispatch" && typeof payload.notificationId === "string") {
        const { dispatchHmsNotification } = await import("./notifications");
        await dispatchHmsNotification(payload.notificationId);
      } else if (evt.eventType.startsWith("pharmaflow.")) {
        const { dispatchPfOutbox } = await import("@/domain/pharmaflow/jobs");
        await dispatchPfOutbox(evt);
      }
      await db.hmsOutboxEvent.update({
        where: { id: evt.id },
        data: {
          status: "dispatched",
          dispatchedAt: new Date(),
          attempts: { increment: 1 },
          lastError: null,
        },
      });
      dispatched++;
    } catch (e) {
      const nextAttempts = evt.attempts + 1;
      const errMsg = e instanceof Error ? e.message.slice(0, 300) : "Outbox processing failed";
      const backoffMs = Math.min(30 * 60_000, Math.pow(2, nextAttempts) * 15_000);
      await db.hmsOutboxEvent.update({
        where: { id: evt.id },
        data: {
          status: nextAttempts >= 5 ? "failed" : "pending",
          attempts: nextAttempts,
          nextRetryAt: new Date(Date.now() + backoffMs),
          lastError: errMsg,
        },
      });
      log.warn("HMS outbox event retry scheduled", { id: evt.id, eventType: evt.eventType, errMsg });
      failed++;
    }
  }

  return { scanned: pending.length, dispatched, failed };
}
