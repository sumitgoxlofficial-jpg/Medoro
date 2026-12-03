import { createHash } from "node:crypto";
import { z } from "zod";
import { zId } from "@/lib/id";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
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
  if (!node) throw new Error("Sync node not registered or revoked.");

  const sha = computeSyncPayloadSha256(i.records);
  // Enforce clinical safety: signed/append-only records cannot be mutated via offline update
  const appendOnlyEntities = new Set(["PatientRecordAccessLog", "LabSampleEvent", "ControlledMedicineLog", "NursingRecord", "BirthDeathRecord"]);
  const hasViolation = i.records.some((r) => appendOnlyEntities.has(r.entity) && r.op === "update");

  return db.$transaction(async (tx) => {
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

    return batch;
  });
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
