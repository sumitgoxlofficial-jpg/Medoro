import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { authorizeHospitalScope, type HmsCtx } from "@/domain/hms/context";
import type { getLabReportVersion } from "@/domain/hms/lis/service";
import { configuration } from "./config";
import { careEnabled } from "./care";
import { labDraft } from "./exchange";
import { previewAllowed, rehearse } from "./preview";

const label = z.string().trim().min(1).max(256);
const code = z.object({ code: z.string().regex(/^\d{1,7}-\d$/), display: label });
const mapping = z.object({
  tenantId: label, hospitalId: label, testCatalogId: label, testCode: label,
  panel: code, tests: z.record(label, code.extend({ unit: label })),
});

// Accept only the server-side result of the scoped, audited laboratory report read.
export async function labPreview(ctx: HmsCtx, rv: Awaited<ReturnType<typeof getLabReportVersion>>) {
  const { hospitalId, tenantId, patientId, sample, labOrder } = rv;
  if (!previewAllowed(ctx) || !ctx.hmsPerms.has("hms.lis.view") || !ctx.hmsPerms.has("hms.lis.verify") ||
      tenantId !== ctx.tenantId || rv.verifiedBy !== ctx.userId || !rv.verifiedAt || !rv.releasedAt ||
      !careEnabled({ product: "hospital", tenantId, facilityId: hospitalId }, patientId) ||
      !sample || sample.status !== "completed" || sample.id !== rv.sampleId || sample.id !== labOrder.sampleId ||
      sample.tenantId !== tenantId || sample.hospitalId !== hospitalId || sample.patientId !== patientId ||
      sample.organizationId !== rv.organizationId || labOrder.organizationId !== rv.organizationId ||
      rv.patient.organizationId !== rv.organizationId || rv.patient.status !== "active" || rv.patient.mergedIntoPatientId ||
      labOrder.status !== "verified" || !labOrder.testCatalogId || !rv.hospital.active) return null;
  const config = configuration("hospital");
  if (!config.approved || !config.key || !/^[a-f0-9]{64}$/i.test(config.key)) return null;
  const key = Buffer.from(config.key, "hex");
  try {
    const m = mapping.parse(JSON.parse(process.env.ABDM_LAB_MAPPING || "null"));
    if (m.tenantId !== tenantId || m.hospitalId !== hospitalId || m.testCatalogId !== labOrder.testCatalogId ||
        m.testCode !== labOrder.testCode) return null;
    const access = await authorizeHospitalScope(db, ctx, { hospitalId, patientId, perm: "hms.lis.verify" });
    if (access.via === "break_glass") return null;
    const verifier = await db.doctorProfile.findFirst({ where: { tenantId, userId: ctx.userId, status: "active",
      organizationId: rv.organizationId, primaryHospitalId: hospitalId }, select: { registrationNo: true, registrationValidUntil: true } });
    if (!verifier || (verifier.registrationValidUntil &&
        verifier.registrationValidUntil.toISOString().slice(0,10) < rv.verifiedAt.toISOString().slice(0,10))) return null;
    const actor = { tenantId, facilityId: hospitalId, patientId, clinician: ctx.userId, hiu: "test-viewer" };
    const draft = labDraft(key, actor, { ...rv, observedAt: sample.collectedAt, verifierRegistration: verifier.registrationNo },
      { panel: m.panel, tests: new Map(Object.entries(m.tests)) });
    const versions = await db.labResultVersion.findMany({ where: { tenantId, labOrderId: rv.labOrderId, version: { gte: rv.version } },
      select: { id: true, reportHash: true }, take: 2 });
    if (versions.length !== 1 || versions[0].id !== rv.id || versions[0].reportHash !== rv.reportHash) return null;
    const doc = rehearse(ctx, actor, "DiagnosticReport", draft);
    return { title: doc.title, observations: doc.lines.filter(line => line.kind === "Observation").length };
  } catch { return null; }
  finally { key.fill(0); }
}
