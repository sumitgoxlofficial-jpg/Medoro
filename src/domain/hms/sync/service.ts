import { createHash } from "node:crypto";
import { z } from "zod";
import { zId } from "@/lib/id";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { UserError } from "@/server/action";
import { authorizeHms, type HmsCtx } from "../context";

export const NODE_TYPES = ["on_premise_server", "cloud_hub", "android_patient", "android_doctor", "android_nurse", "android_staff"] as const;

export const registerSyncNodeSchema = z.object({
  hospitalId: zId().optional().nullable(),
  nodeCode: z.string().trim().min(3).max(60).transform((s) => s.toUpperCase()),
  nodeType: z.enum(NODE_TYPES),
  deviceFingerprint: z.string().trim().min(8).max(160),
  softwareVersion: z.string().trim().min(1).max(40),
});

export const pushSyncBatchSchema = z.object({
  nodeCode: z.string().trim().min(3).max(60).transform((s) => s.toUpperCase()),
  fromCursorSeq: z.number().int().min(0),
  toCursorSeq: z.number().int().min(0),
  conflictPolicy: z.enum(["clinical_append_only", "server_wins", "manual_review"]).default("clinical_append_only"),
  records: z.array(
    z.object({
      entity: z.string().trim().min(2).max(80),
      recordId: z.string().trim().min(2).max(80),
      op: z.enum(["insert", "update"]),
      payload: z.record(z.string(), z.unknown()),
    }),
  ),
});

export function computeSyncPayloadSha256(records: unknown): string {
  return createHash("sha256").update(JSON.stringify(records)).digest("hex");
}

export async function registerSyncNode(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.sync.manage", { write: true });
  const i = registerSyncNodeSchema.parse(raw);

  const node = await db.syncNode.upsert({
    where: { tenantId_nodeCode: { tenantId: ctx.tenantId, nodeCode: i.nodeCode } },
    update: {
      hospitalId: i.hospitalId ?? null,
      nodeType: i.nodeType,
      deviceFingerprint: i.deviceFingerprint,
      softwareVersion: i.softwareVersion,
      lastHeartbeatAt: new Date(),
      status: "active",
    },
    create: {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId ?? null,
      nodeCode: i.nodeCode,
      nodeType: i.nodeType,
      deviceFingerprint: i.deviceFingerprint,
      softwareVersion: i.softwareVersion,
      lastHeartbeatAt: new Date(),
    },
  });

  await writeAudit(db, {
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    action: "hms.sync.node_register",
    entity: "SyncNode",
    entityId: node.id,
    ip: ctx.ip,
    after: { nodeCode: node.nodeCode, nodeType: node.nodeType },
  });

  return node;
}

export async function pushSyncBatch(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.sync.manage", { write: true });
  const i = pushSyncBatchSchema.parse(raw);

  const node = await db.syncNode.findFirst({
    where: { tenantId: ctx.tenantId, nodeCode: i.nodeCode, status: "active" },
  });
  if (!node) throw new UserError("Sync node not registered or revoked.");

  const sha = computeSyncPayloadSha256(i.records);
  // Enforce clinical safety: signed/append-only records cannot be mutated via offline update
  const appendOnlyEntities = new Set(["PatientRecordAccessLog", "LabSampleEvent", "ControlledMedicineLog", "NursingRecord", "BirthDeathRecord", "HospitalPayment"]);
  const hasViolation = i.records.some((r) => appendOnlyEntities.has(r.entity) && r.op === "update");

  return db.$transaction(async (tx) => {
    let appliedCount = 0;
    let skippedCount = 0;

    if (!hasViolation) {
      for (const rec of i.records) {
        if ((rec.entity === "ServiceRequestTicket" || rec.entity === "HospitalServiceTicket") && rec.op === "update") {
          const nextStatus = typeof rec.payload.status === "string" ? rec.payload.status : undefined;
          const res = await tx.hospitalServiceTicket.updateMany({
            where: { id: rec.recordId, tenantId: ctx.tenantId },
            data: {
              ...(nextStatus ? { status: nextStatus } : {}),
              ...(nextStatus === "completed" || nextStatus === "closed" ? { completedAt: new Date() } : {}),
            },
          });
          if (res.count > 0) appliedCount++;
          else skippedCount++;
        } else if (rec.entity === "HospitalBed" && rec.op === "update") {
          const nextStatus = typeof rec.payload.status === "string" ? rec.payload.status : undefined;
          if (nextStatus && ["available", "cleaning", "maintenance", "reserved", "isolated"].includes(nextStatus)) {
            const res = await tx.hospitalBed.updateMany({
              where: { id: rec.recordId, tenantId: ctx.tenantId },
              data: { status: nextStatus, version: { increment: 1 } },
            });
            if (res.count > 0) appliedCount++;
            else skippedCount++;
          } else {
            skippedCount++;
          }
        } else if (rec.entity === "OpdQueueToken" && rec.op === "update") {
          const nextStatus = typeof rec.payload.status === "string" ? rec.payload.status : undefined;
          if (nextStatus && ["called", "in_consultation", "completed", "no_show", "cancelled"].includes(nextStatus)) {
            const res = await tx.opdQueueToken.updateMany({
              where: { id: rec.recordId, tenantId: ctx.tenantId },
              data: { status: nextStatus },
            });
            if (res.count > 0) appliedCount++;
            else skippedCount++;
          } else {
            skippedCount++;
          }
        } else {
          skippedCount++;
        }
      }
    }

    const batch = await tx.hybridSyncBatch.create({
      data: {
        tenantId: ctx.tenantId,
        nodeId: node.id,
        direction: "push",
        fromCursorSeq: BigInt(i.fromCursorSeq),
        toCursorSeq: BigInt(i.toCursorSeq),
        recordCount: i.records.length,
        conflictPolicy: i.conflictPolicy,
        payloadSha256: sha,
        status: hasViolation ? "conflict_flagged" : "applied",
      },
    });

    await tx.syncNode.update({
      where: { id: node.id },
      data: {
        lastCursorSeq: BigInt(Math.max(Number(node.lastCursorSeq), i.toCursorSeq)),
        lastHeartbeatAt: new Date(),
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "hms.sync.batch_push",
      entity: "HybridSyncBatch",
      entityId: batch.id,
      detail: `${node.nodeCode} · ${i.records.length} records (${appliedCount} applied, ${skippedCount} deferred) · ${batch.status}`,
      ip: ctx.ip ?? null,
    });

    return { ...batch, appliedCount, skippedCount };
  });
}

export async function pullSyncDelta(
  ctx: HmsCtx,
  opts: { nodeCode: string; sinceIso?: string; limit?: number },
) {
  authorizeHms(ctx, "hms.sync.manage");
  const nodeCode = opts.nodeCode.trim().toUpperCase();
  const node = await db.syncNode.findFirst({
    where: { tenantId: ctx.tenantId, nodeCode, status: "active" },
  });
  if (!node) throw new UserError("Sync node not registered or revoked.");

  const since = opts.sinceIso ? new Date(opts.sinceIso) : new Date(Date.now() - 24 * 3600_000);
  if (Number.isNaN(since.getTime())) throw new UserError("Invalid sinceIso timestamp.");
  const take = Math.min(Math.max(opts.limit ?? 50, 1), 100);
  const hospitalFilter = node.hospitalId ? { hospitalId: node.hospitalId } : {};

  const [patients, appointments, admissions, labOrders, invoices] = await Promise.all([
    db.patient.findMany({
      where: {
        tenantId: ctx.tenantId,
        ...(node.hospitalId ? { registeredHospitalId: node.hospitalId } : {}),
        updatedAt: { gte: since },
      },
      select: { id: true, uhid: true, fullName: true, status: true, updatedAt: true },
      orderBy: { updatedAt: "asc" },
      take,
    }),
    db.opdAppointment.findMany({
      where: { tenantId: ctx.tenantId, ...hospitalFilter, updatedAt: { gte: since } },
      select: { id: true, appointmentNo: true, hospitalId: true, patientId: true, status: true, updatedAt: true },
      orderBy: { updatedAt: "asc" },
      take,
    }),
    db.ipdAdmission.findMany({
      where: { tenantId: ctx.tenantId, ...hospitalFilter, admittedAt: { gte: since } },
      select: { id: true, ipdNo: true, hospitalId: true, patientId: true, status: true, currentBedId: true, admittedAt: true },
      orderBy: { admittedAt: "asc" },
      take,
    }),
    db.labOrderRequest.findMany({
      where: { tenantId: ctx.tenantId, ...hospitalFilter, createdAt: { gte: since } },
      select: { id: true, orderNo: true, hospitalId: true, patientId: true, status: true, createdAt: true },
      orderBy: { createdAt: "asc" },
      take,
    }),
    db.hospitalInvoice.findMany({
      where: { tenantId: ctx.tenantId, ...hospitalFilter, createdAt: { gte: since } },
      select: { id: true, invoiceNo: true, hospitalId: true, patientId: true, status: true, createdAt: true },
      orderBy: { createdAt: "asc" },
      take,
    }),
  ]);

  const deltas = { patients, appointments, admissions, labOrders, invoices };
  const recordCount = patients.length + appointments.length + admissions.length + labOrders.length + invoices.length;
  const payloadSha256 = computeSyncPayloadSha256(deltas);

  await db.$transaction(async (tx) => {
    await tx.hybridSyncBatch.create({
      data: {
        tenantId: ctx.tenantId,
        nodeId: node.id,
        direction: "pull",
        fromCursorSeq: node.lastCursorSeq,
        toCursorSeq: node.lastCursorSeq,
        recordCount,
        conflictPolicy: "server_wins",
        payloadSha256,
        status: "applied",
      },
    });
    await tx.syncNode.update({
      where: { id: node.id },
      data: { lastHeartbeatAt: new Date() },
    });
  });

  return {
    nodeCode: node.nodeCode,
    syncedAt: new Date().toISOString(),
    cursorSeq: Number(node.lastCursorSeq),
    recordCount,
    payloadSha256,
    deltas,
  };
}

export async function getSyncOverview(ctx: HmsCtx) {
  authorizeHms(ctx, "hms.sync.manage");
  const [nodes, batches] = await Promise.all([
    db.syncNode.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { lastHeartbeatAt: "desc" },
      include: { hospital: { select: { code: true, name: true } } },
    }),
    db.hybridSyncBatch.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { syncedAt: "desc" },
      take: 50,
      include: { node: { select: { nodeCode: true, nodeType: true } } },
    }),
  ]);
  return { nodes, batches };
}
