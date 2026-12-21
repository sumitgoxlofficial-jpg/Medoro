import "server-only";
import { db } from "@/server/db";
import { authorizeHospitalScope, logPatientAccess, type HmsCtx } from "@/domain/hms/context";
import { careEnabled } from "./care";
import { configuration } from "./config";
import { clinicalDraft } from "./clinical";
import { previewAllowed, rehearse } from "./preview";

// A designated synthetic admission only. Never infer the approver from a display name.
export async function dischargePreview(ctx: HmsCtx, hospitalId: string | null) {
  const id = process.env.ABDM_DISCHARGE_FIXTURE;
  if (!id || !hospitalId || !previewAllowed(ctx) || !ctx.hmsPerms.has("hms.ipd.view") ||
      !ctx.hmsPerms.has("hms.ipd.discharge")) return null;
  const config = configuration("hospital");
  if (!config.approved || !config.key || !/^[a-f0-9]{64}$/i.test(config.key)) return null;
  const key = Buffer.from(config.key, "hex");
  const { tenantId, userId } = ctx;
  const scope = { product: "hospital", tenantId, facilityId: hospitalId } as const;
  try {
    return await db.$transaction(async tx => {
      const where = { id, tenantId, hospitalId, status: "discharged", hospital: { active: true, tenantId },
        attendingDoctor: { tenantId, userId, status: "active" }, patient: { tenantId, status: "active", mergedIntoPatientId: null } };
      const row = await tx.ipdAdmission.findFirst({ where, select: { patientId: true, departmentId: true } });
      if (!row || !careEnabled(scope, row.patientId)) return null;
      const access = await authorizeHospitalScope(tx, ctx, { ...row, hospitalId, perm: "hms.patient.view" });
      if (access.via === "break_glass") return null;
      const approvals = await tx.auditEvent.findMany({ where: { tenantId, entity: "IpdAdmission", entityId: id,
        action: "hms.ipd.discharge" }, select: { userId: true }, take: 2 });
      if (approvals.length !== 1 || approvals[0].userId !== userId) return null;
      const data = await tx.ipdAdmission.findFirstOrThrow({ where: { ...where, ...row }, select: {
        version: true, organizationId: true, admittedAt: true, dischargedAt: true, dischargeSummary: true,
        patient: { select: { fullName: true, uhid: true, organizationId: true } },
        attendingDoctor: { select: { fullName: true, registrationNo: true, registrationValidUntil: true, organizationId: true } },
      } });
      const doctor = data.attendingDoctor;
      if (!data.dischargedAt || !data.dischargeSummary?.trim() || data.patient.organizationId !== data.organizationId ||
          doctor.organizationId !== data.organizationId || (doctor.registrationValidUntil &&
          doctor.registrationValidUntil.toISOString().slice(0,10) < data.dischargedAt.toISOString().slice(0,10))) return null;
      const actor = { tenantId, facilityId: hospitalId, patientId: row.patientId, clinician: userId, hiu: "test-viewer" };
      const draft = clinicalDraft(key, actor, { ...actor, id, version: data.version, status: "final",
        issued: data.dischargedAt, patientName: data.patient.fullName, uhid: data.patient.uhid,
        author: doctor.fullName, registration: doctor.registrationNo,
        event: { kind: "DischargeSummary", started: data.admittedAt, documentText: data.dischargeSummary } });
      const doc = rehearse(ctx, actor, "DischargeSummary", draft);
      await logPatientAccess(tx, { tenantId, hospitalId, patientId: row.patientId, userId, userName: ctx.userName,
        resource: "abdm_discharge_preview", resourceId: id, accessType: "view", ip: ctx.ip });
      return { title: doc.title, date: doc.date };
    }, { isolationLevel: "RepeatableRead" });
  } catch { return null; }
  finally { key.fill(0); }
}
