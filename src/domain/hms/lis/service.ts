import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { nextSeq, pad } from "@/server/sequence";
import { UserError } from "@/server/action";
import { todayISO } from "@/lib/dates";
import {
  authorizeHms,
  authorizeHospitalScope,
  logPatientAccess,
  requireOrgForTenant,
  type HmsCtx,
} from "../context";
import { dispatchNotificationSafe, queueHmsPatientNotification } from "../notifications";
import { parseAnalyzerMessage } from "./analyzer-adapter";
import {
  acknowledgeCriticalAlertSchema,
  collectSampleSchema,
  createLabTestSchema,
  enterLabResultSchema,
  recordQcRunSchema,
  registerLabOrderSchema,
  updateSampleStageSchema,
  verifyLabResultSchema,
} from "./contracts";

export type RangeSpec = {
  gender: string;
  ageMinDays: number;
  ageMaxDays: number;
  normalLow: number | null;
  normalHigh: number | null;
  normalText: string | null;
  criticalLow: number | null;
  criticalHigh: number | null;
};

export function selectReferenceRange(ranges: readonly RangeSpec[], gender: string, ageDays: number): RangeSpec | null {
  if (!ranges.length) return null;
  const g = gender.toLowerCase();
  const specific = ranges.find(
    (r) => r.gender === g && ageDays >= r.ageMinDays && ageDays <= r.ageMaxDays,
  );
  if (specific) return specific;
  const anyGender = ranges.find(
    (r) => r.gender === "all" && ageDays >= r.ageMinDays && ageDays <= r.ageMaxDays,
  );
  return anyGender ?? ranges[0];
}

export function evaluateNumericFlag(
  value: number | null | undefined,
  range: RangeSpec | null,
): "normal" | "low" | "high" | "critical_low" | "critical_high" {
  if (value == null || !range) return "normal";
  if (range.criticalLow != null && value < range.criticalLow) return "critical_low";
  if (range.criticalHigh != null && value > range.criticalHigh) return "critical_high";
  if (range.normalLow != null && value < range.normalLow) return "low";
  if (range.normalHigh != null && value > range.normalHigh) return "high";
  return "normal";
}

export function formatRangeDisplay(range: RangeSpec | null, unit?: string | null): string {
  if (!range) return "—";
  if (range.normalLow != null && range.normalHigh != null) {
    return `${range.normalLow} – ${range.normalHigh}${unit ? ` ${unit}` : ""}`;
  }
  return range.normalText || "—";
}

export async function createLabTestCatalog(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.hospital.manage", { write: true });
  const i = createLabTestSchema.parse(raw);

  try {
    return await db.$transaction(async (tx) => {
      const org = await requireOrgForTenant(tx, ctx.tenantId);
      const test = await tx.labTestCatalog.create({
        data: {
          tenantId: ctx.tenantId,
          organizationId: org.id,
          testCode: i.testCode,
          testName: i.testName,
          category: i.category,
          sampleType: i.sampleType,
          containerType: i.containerType,
          tatMinutes: i.tatMinutes,
          pricePaise: BigInt(Math.round(i.priceRupees * 100)),
          requiresPathologistVerify: i.requiresPathologistVerify,
          parameters: {
            create: i.parameters.map((p) => ({
              tenantId: ctx.tenantId,
              parameterCode: p.parameterCode,
              parameterName: p.parameterName,
              unit: p.unit || null,
              dataType: p.dataType,
              decimalPlaces: p.decimalPlaces,
              displayOrder: p.displayOrder,
              ranges: {
                create: p.ranges.map((r) => ({
                  tenantId: ctx.tenantId,
                  gender: r.gender,
                  ageMinDays: r.ageMinDays,
                  ageMaxDays: r.ageMaxDays,
                  normalLow: r.normalLow ?? null,
                  normalHigh: r.normalHigh ?? null,
                  normalText: r.normalText || null,
                  criticalLow: r.criticalLow ?? null,
                  criticalHigh: r.criticalHigh ?? null,
                })),
              },
            })),
          },
        },
        include: { parameters: { include: { ranges: true }, orderBy: { displayOrder: "asc" } } },
      });

      await writeAudit(tx, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        userName: ctx.userName,
        action: "Lab test catalogue item created",
        entity: "lab_test_catalog",
        entityId: test.id,
        detail: `${test.testCode} · ${test.testName} (${test.category})`,
        ip: ctx.ip ?? null,
      });
      return test;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new UserError(`Test code ${i.testCode} already exists in catalogue.`);
    }
    throw e;
  }
}

export async function listLabTestCatalog(ctx: HmsCtx) {
  authorizeHms(ctx, "hms.lis.view");
  return db.labTestCatalog.findMany({
    where: { tenantId: ctx.tenantId, active: true },
    include: { parameters: { include: { ranges: true }, orderBy: { displayOrder: "asc" } } },
    orderBy: [{ category: "asc" }, { testName: "asc" }],
  });
}

export async function registerDirectLabOrder(ctx: HmsCtx, raw: unknown) {
  const i = registerLabOrderSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.lis.order", hospitalId: i.hospitalId, patientId: i.patientId, write: true });

  return db.$transaction(async (tx) => {
    const org = await requireOrgForTenant(tx, ctx.tenantId);
    const pat = await tx.patient.findFirst({ where: { id: i.patientId, tenantId: ctx.tenantId, status: "active" } });
    if (!pat) throw new UserError("Active patient not found.");

    const catalog = i.testCatalogId
      ? await tx.labTestCatalog.findFirst({ where: { id: i.testCatalogId, tenantId: ctx.tenantId } })
      : await tx.labTestCatalog.findFirst({
          where: { organizationId: org.id, testCode: i.testCode.toUpperCase() },
        });

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `LABORD:${org.id}:${year}`);
    const orderNo = `LAB-${year}-${pad(seq, 6)}`;

    const order = await tx.labOrderRequest.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: org.id,
        hospitalId: i.hospitalId,
        patientId: pat.id,
        testCatalogId: catalog?.id ?? null,
        orderNo,
        testCode: catalog?.testCode ?? i.testCode.toUpperCase(),
        testName: catalog?.testName ?? i.testName ?? i.testCode.toUpperCase(),
        labSection: catalog?.category ?? null,
        priority: i.priority,
        clinicalIndication: i.clinicalIndication || null,
        registeredAt: new Date(),
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Lab order registered",
      entity: "lab_order_request",
      entityId: order.id,
      detail: `${orderNo} · ${pat.uhid} · ${order.testName}`,
      ip: ctx.ip ?? null,
    });
    return order;
  });
}

export async function collectLabSample(ctx: HmsCtx, raw: unknown) {
  const i = collectSampleSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.lis.collect", hospitalId: i.hospitalId, patientId: i.patientId, write: true });

  return db.$transaction(async (tx) => {
    const org = await requireOrgForTenant(tx, ctx.tenantId);
    const orders = await tx.labOrderRequest.findMany({
      where: {
        id: { in: i.orderIds },
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        patientId: i.patientId,
        status: "ordered",
      },
      include: { testCatalog: true },
    });
    if (orders.length !== i.orderIds.length) {
      throw new UserError("One or more lab orders are invalid or already have a sample collected.");
    }

    const year = todayISO().slice(0, 4);
    const seq = await nextSeq(tx, ctx.tenantId, `SMP:${org.code}:${year}`);
    const accessionNo = `SMP-${year}-${pad(seq, 6)}`;
    const barcode = `MEDLAB${year.slice(2)}${pad(seq, 8)}`;
    const labSection = i.labSection || orders[0].labSection || orders[0].testCatalog?.category || "biochemistry";

    const sample = await tx.labSample.create({
      data: {
        tenantId: ctx.tenantId,
        organizationId: org.id,
        hospitalId: i.hospitalId,
        patientId: i.patientId,
        accessionNo,
        barcode,
        sampleType: i.sampleType,
        containerType: i.containerType,
        labSection,
        status: "collected",
        collectedBy: ctx.userId,
        collectedByName: ctx.userName,
        events: {
          create: {
            tenantId: ctx.tenantId,
            eventType: "collected",
            location: "Phlebotomy / Sample Collection Desk",
            actorId: ctx.userId,
            actorName: ctx.userName,
            note: i.notes || `${i.sampleType} in ${i.containerType}`,
          },
        },
      },
    });

    await tx.labOrderRequest.updateMany({
      where: { id: { in: i.orderIds } },
      data: { sampleId: sample.id, status: "sample_collected", labSection, registeredAt: new Date() },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Lab sample collected & barcoded",
      entity: "lab_sample",
      entityId: sample.id,
      detail: `${accessionNo} (${barcode}) · ${orders.length} order(s) → ${labSection}`,
      ip: ctx.ip ?? null,
    });
    return sample;
  });
}

export async function updateLabSampleStage(ctx: HmsCtx, raw: unknown) {
  const i = updateSampleStageSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.lis.collect", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const sample = await tx.labSample.findFirst({ where: { id: i.sampleId, hospitalId: i.hospitalId, tenantId: ctx.tenantId } });
    if (!sample) throw new UserError("Lab sample not found.");

    const now = new Date();
    let nextSampleStatus = sample.status;
    let nextOrderStatus: string | null = null;
    let eventType = i.action as string;

    if (i.action === "route") {
      eventType = "routed";
    } else if (i.action === "receive") {
      nextSampleStatus = "received_in_lab";
      nextOrderStatus = "received_in_lab";
      eventType = "received";
    } else if (i.action === "process") {
      nextSampleStatus = "in_processing";
      nextOrderStatus = "processing";
      eventType = "processing";
    } else if (i.action === "reject") {
      if (!i.rejectionReason.trim()) throw new UserError("Provide a rejection reason.");
      nextSampleStatus = "rejected";
      nextOrderStatus = "ordered"; // Re-open for fresh sample collection
      eventType = "rejected";
    }

    const updated = await tx.labSample.update({
      where: { id: sample.id },
      data: {
        status: nextSampleStatus,
        ...(i.action === "receive" ? { receivedBy: ctx.userId, receivedByName: ctx.userName, receivedAt: now } : {}),
        ...(i.action === "reject" ? { rejectionReason: i.rejectionReason } : {}),
      },
    });

    await tx.labSampleEvent.create({
      data: {
        tenantId: ctx.tenantId,
        sampleId: sample.id,
        eventType,
        location: i.location || sample.labSection || "Central Laboratory",
        actorId: ctx.userId,
        actorName: ctx.userName,
        note: i.action === "reject" ? i.rejectionReason : i.note || null,
      },
    });

    if (nextOrderStatus) {
      await tx.labOrderRequest.updateMany({
        where: { sampleId: sample.id, tenantId: ctx.tenantId, status: { not: "verified" } },
        data: { status: nextOrderStatus, ...(i.action === "reject" ? { sampleId: null } : {}) },
      });
    }

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: `Lab sample ${eventType}`,
      entity: "lab_sample",
      entityId: sample.id,
      detail: `${sample.accessionNo} · ${i.location || sample.labSection || ""}`,
      ip: ctx.ip ?? null,
    });
    return updated;
  });
}

export async function recordLabQcRun(ctx: HmsCtx, raw: unknown) {
  const i = recordQcRunSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.lis.enter", hospitalId: i.hospitalId, write: true });

  const zScore = Number(((i.measuredValue - i.targetMean) / i.targetSd).toFixed(2));
  const passed = Math.abs(zScore) <= 2.0;

  return db.$transaction(async (tx) => {
    const qc = await tx.labQcRun.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        labSection: i.labSection,
        analyzerName: i.analyzerName,
        controlLotNo: i.controlLotNo,
        level: i.level,
        testCode: i.testCode,
        measuredValue: i.measuredValue,
        targetMean: i.targetMean,
        targetSd: i.targetSd,
        zScore,
        passed,
        performedBy: ctx.userId,
        performedName: ctx.userName,
        notes: i.notes || null,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: passed ? "Lab QC passed" : "Lab QC failed",
      entity: "lab_qc_run",
      entityId: qc.id,
      detail: `${i.labSection} · ${i.testCode} · z=${zScore}`,
      ip: ctx.ip ?? null,
    });
    return qc;
  });
}

async function saveLabResultInternal(
  ctx: HmsCtx,
  i: ReturnType<typeof enterLabResultSchema.parse>,
  source: "manual" | "analyzer",
) {
  return db.$transaction(async (tx) => {
    const order = await tx.labOrderRequest.findFirst({
      where: { id: i.labOrderId, hospitalId: i.hospitalId, tenantId: ctx.tenantId },
      include: {
        patient: { select: { id: true, uhid: true, dob: true, ageYears: true, gender: true } },
        testCatalog: { include: { parameters: { include: { ranges: true } } } },
      },
    });
    if (!order) throw new UserError("Lab order not found.");

    const ageDays = order.patient.dob
      ? Math.max(0, Math.floor((Date.now() - order.patient.dob.getTime()) / 86400_000))
      : (order.patient.ageYears ?? 30) * 365;

    const latest = await tx.labResultVersion.findFirst({
      where: { labOrderId: order.id, tenantId: ctx.tenantId },
      orderBy: { version: "desc" },
    });

    if (latest?.status === "verified" && (!i.amendmentReason || i.amendmentReason.length < 5)) {
      throw new UserError("Verified report is immutable. Provide an amendment reason (min 5 characters) to issue an amended version.");
    }

    const catalogParams = order.testCatalog?.parameters ?? [];
    const preparedItems = i.items.map((item) => {
      const param =
        catalogParams.find((p) => p.id === item.parameterId) ??
        catalogParams.find((p) => p.parameterCode === item.parameterCode);
      const range = param ? selectReferenceRange(param.ranges, order.patient.gender, ageDays) : null;
      const flag = item.flagOverride ?? evaluateNumericFlag(item.valueNumeric, range);
      return {
        tenantId: ctx.tenantId,
        parameterId: param?.id ?? item.parameterId ?? null,
        parameterCode: item.parameterCode,
        parameterName: item.parameterName,
        valueNumeric: item.valueNumeric ?? null,
        valueText: item.valueText || (item.valueNumeric != null ? String(item.valueNumeric) : ""),
        unit: item.unit || param?.unit || null,
        refRangeDisplay: formatRangeDisplay(range, item.unit || param?.unit),
        flag,
        source,
      };
    });

    const hasCriticalValue = preparedItems.some((x) => x.flag === "critical_low" || x.flag === "critical_high");

    let resultVersion;
    if (latest && latest.status !== "verified") {
      await tx.labResultItem.deleteMany({ where: { resultVersionId: latest.id } });
      resultVersion = await tx.labResultVersion.update({
        where: { id: latest.id },
        data: {
          status: "pending_verification",
          qcPassed: i.qcPassed,
          qcNotes: i.qcNotes || null,
          hasCriticalValue,
          enteredBy: ctx.userId,
          enteredByName: ctx.userName,
          enteredAt: new Date(),
          items: { create: preparedItems },
        },
        include: { items: true },
      });
    } else {
      const nextVer = (latest?.version ?? 0) + 1;
      resultVersion = await tx.labResultVersion.create({
        data: {
          tenantId: ctx.tenantId,
          organizationId: order.organizationId,
          hospitalId: order.hospitalId,
          labOrderId: order.id,
          patientId: order.patientId,
          sampleId: order.sampleId,
          version: nextVer,
          supersedesId: latest?.id ?? null,
          status: "pending_verification",
          qcPassed: i.qcPassed,
          qcNotes: i.qcNotes || null,
          hasCriticalValue,
          enteredBy: ctx.userId,
          enteredByName: ctx.userName,
          amendmentReason: latest ? i.amendmentReason : null,
          items: { create: preparedItems },
        },
        include: { items: true },
      });
    }

    // Create critical value alerts for any critical result
    for (const item of preparedItems) {
      if (item.flag === "critical_low" || item.flag === "critical_high") {
        await tx.labCriticalAlert.create({
          data: {
            tenantId: ctx.tenantId,
            hospitalId: order.hospitalId,
            labOrderId: order.id,
            resultVersionId: resultVersion.id,
            patientId: order.patientId,
            parameterName: item.parameterName,
            observedValue: `${item.valueText}${item.unit ? ` ${item.unit}` : ""}`,
            flag: item.flag,
          },
        });
      }
    }

    await tx.labOrderRequest.update({
      where: { id: order.id },
      data: { status: "pending_verification" },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: source === "analyzer" ? "Analyzer lab results staged" : "Lab results entered",
      entity: "lab_result_version",
      entityId: resultVersion.id,
      detail: `${order.orderNo} v${resultVersion.version}${hasCriticalValue ? " · CRITICAL ALERT" : ""}`,
      ip: ctx.ip ?? null,
    });

    return resultVersion;
  });
}

export async function enterLabResults(ctx: HmsCtx, raw: unknown) {
  const i = enterLabResultSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.lis.enter", hospitalId: i.hospitalId, write: true });
  return saveLabResultInternal(ctx, i, "manual");
}

export async function ingestAnalyzerPayload(ctx: HmsCtx, hospitalId: string, rawMessage: string) {
  await authorizeHospitalScope(db, ctx, { perm: "hms.lis.enter", hospitalId, write: true });
  const parsed = parseAnalyzerMessage(rawMessage);

  const sample = await db.labSample.findFirst({
    where: {
      tenantId: ctx.tenantId,
      hospitalId,
      OR: [{ accessionNo: parsed.accessionOrBarcode }, { barcode: parsed.accessionOrBarcode }],
    },
    include: { orders: true },
  });
  if (!sample || sample.orders.length === 0) {
    throw new UserError(`No sample/orders matched analyzer ID "${parsed.accessionOrBarcode}".`);
  }

  await db.labSampleEvent.create({
    data: {
      tenantId: ctx.tenantId,
      sampleId: sample.id,
      eventType: "analyzer_ingested",
      location: parsed.analyzerName,
      actorId: ctx.userId,
      actorName: ctx.userName,
      note: `Parsed ${parsed.observations.length} ${parsed.protocol} observation(s)`,
    },
  });

  const targetOrder = sample.orders[0];
  return saveLabResultInternal(
    ctx,
    enterLabResultSchema.parse({
      labOrderId: targetOrder.id,
      hospitalId,
      qcPassed: true,
      qcNotes: `Staged from ${parsed.analyzerName} (${parsed.protocol})`,
      items: parsed.observations.map((o) => ({
        parameterCode: o.parameterCode,
        parameterName: o.parameterName,
        valueNumeric: o.valueNumeric,
        valueText: o.valueText,
        unit: o.unit,
      })),
    }),
    "analyzer",
  );
}

export async function verifyAndReleaseLabResult(ctx: HmsCtx, raw: unknown) {
  const i = verifyLabResultSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.lis.verify", hospitalId: i.hospitalId, write: true });

  let notifId: string | null = null;
  const verifiedOut = await db.$transaction(async (tx) => {
    const rv = await tx.labResultVersion.findFirst({
      where: { id: i.resultVersionId, hospitalId: i.hospitalId, tenantId: ctx.tenantId },
      include: { items: true, labOrder: true, patient: { select: { id: true, uhid: true, phone: true, email: true } } },
    });
    if (!rv) throw new UserError("Lab result version not found.");
    if (rv.status === "verified") throw new UserError("Lab report is already verified and released.");
    if (!rv.qcPassed) throw new UserError("Cannot verify and release lab report while QC has not passed.");

    const now = new Date();
    const reportHash = createHash("sha256")
      .update(
        JSON.stringify({
          orderNo: rv.labOrder.orderNo,
          patientId: rv.patientId,
          version: rv.version,
          items: rv.items.map((x) => [x.parameterCode, x.valueText, x.flag]),
          verifiedAt: now.toISOString(),
        }),
      )
      .digest("hex");

    const verified = await tx.labResultVersion.update({
      where: { id: rv.id },
      data: {
        status: "verified",
        reportHash,
        verifiedBy: ctx.userId,
        verifiedByName: ctx.userName,
        verifiedAt: now,
        releasedAt: now,
      },
      include: { items: true },
    });

    await tx.labOrderRequest.update({
      where: { id: rv.labOrderId },
      data: { status: "verified" },
    });
    if (rv.sampleId) {
      await tx.labSample.update({ where: { id: rv.sampleId }, data: { status: "completed" } });
    }

    const notif = await queueHmsPatientNotification(tx, {
      tenantId: ctx.tenantId,
      hospitalId: rv.hospitalId,
      patientId: rv.patientId,
      email: rv.patient.email,
      phone: rv.patient.phone,
      eventType: "lab_report_ready",
      message: `Lab report for ${rv.labOrder.testName} (${rv.labOrder.orderNo} v${rv.version}) is verified and ready.`,
    });
    notifId = notif?.id ?? null;

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: rv.hospitalId,
      patientId: rv.patientId,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "edit",
      resource: "document",
      resourceId: verified.id,
      reason: `Pathologist verified lab report ${rv.labOrder.orderNo} v${rv.version}`,
      ip: ctx.ip ?? null,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Lab report verified & released",
      entity: "lab_result_version",
      entityId: verified.id,
      detail: `${rv.labOrder.orderNo} v${rv.version} · sha256:${reportHash.slice(0, 12)}`,
      ip: ctx.ip ?? null,
    });

    return verified;
  });
  await dispatchNotificationSafe(notifId);
  return verifiedOut;
}

export async function acknowledgeCriticalAlert(ctx: HmsCtx, raw: unknown) {
  const i = acknowledgeCriticalAlertSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.lis.verify", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const alert = await tx.labCriticalAlert.findFirst({ where: { id: i.alertId, hospitalId: i.hospitalId, tenantId: ctx.tenantId } });
    if (!alert) throw new UserError("Critical alert not found.");
    const updated = await tx.labCriticalAlert.update({
      where: { id: alert.id },
      data: {
        notifiedTo: i.notifiedTo,
        acknowledgedBy: ctx.userId,
        acknowledgedByName: ctx.userName,
        acknowledgedAt: new Date(),
        acknowledgementNote: i.acknowledgementNote,
      },
    });
    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Lab critical alert acknowledged",
      entity: "lab_critical_alert",
      entityId: alert.id,
      detail: `${alert.parameterName}=${alert.observedValue} → notified ${i.notifiedTo}`,
      ip: ctx.ip ?? null,
    });
    return updated;
  });
}

export async function getLisOverview(ctx: HmsCtx, hospitalId?: string) {
  authorizeHms(ctx, "hms.lis.view");
  const [catalog, orders, samples, qcRuns, criticalAlerts] = await Promise.all([
    listLabTestCatalog(ctx),
    db.labOrderRequest.findMany({
      where: { tenantId: ctx.tenantId, ...(hospitalId ? { hospitalId } : {}) },
      include: {
        patient: { select: { id: true, uhid: true, fullName: true, gender: true } },
        doctor: { select: { id: true, fullName: true } },
        sample: { select: { id: true, accessionNo: true, barcode: true, status: true } },
        results: { include: { items: true }, orderBy: { version: "desc" } },
      },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
    db.labSample.findMany({
      where: { tenantId: ctx.tenantId, ...(hospitalId ? { hospitalId } : {}) },
      include: {
        patient: { select: { uhid: true, fullName: true } },
        events: { orderBy: { at: "desc" }, take: 5 },
      },
      orderBy: { collectedAt: "desc" },
      take: 100,
    }),
    db.labQcRun.findMany({
      where: { tenantId: ctx.tenantId, ...(hospitalId ? { hospitalId } : {}) },
      orderBy: { performedAt: "desc" },
      take: 50,
    }),
    db.labCriticalAlert.findMany({
      where: { tenantId: ctx.tenantId, ...(hospitalId ? { hospitalId } : {}) },
      include: { patient: { select: { uhid: true, fullName: true } }, labOrder: { select: { orderNo: true, testName: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return { catalog, orders, samples, qcRuns, criticalAlerts };
}

export async function getLabReportVersion(ctx: HmsCtx, resultVersionId: string) {
  const rv = await db.labResultVersion.findFirst({
    where: { id: resultVersionId, tenantId: ctx.tenantId },
    include: {
      hospital: true,
      patient: true,
      sample: { include: { events: { orderBy: { at: "asc" } } } },
      labOrder: { include: { doctor: true } },
      items: true,
    },
  });
  if (!rv) throw new UserError("Lab report not found.");
  await authorizeHospitalScope(db, ctx, { perm: "hms.lis.view", hospitalId: rv.hospitalId, patientId: rv.patientId });
  await logPatientAccess(db, {
    tenantId: ctx.tenantId,
    hospitalId: rv.hospitalId,
    patientId: rv.patientId,
    userId: ctx.userId,
    userName: ctx.userName,
    accessType: "view",
    resource: "document",
    resourceId: rv.id,
    ip: ctx.ip ?? null,
  });
  return rv;
}
