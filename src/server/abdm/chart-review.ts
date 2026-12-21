import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { ALLOWED, readDocument, sniff } from "@/server/storage";
import { authorizeHospitalScope, logPatientAccess, type HmsCtx } from "@/domain/hms/context";
import type { getPatientChart } from "@/domain/hms/patient/service";
import { configuration } from "./config";
import { careEnabled } from "./care";
import { clinicalDraft } from "./clinical";
import { previewAllowed, rehearse } from "./preview";
import { fingerprint } from "./vault";

type Chart = Awaited<ReturnType<typeof getPatientChart>>;
const formats = ["application/pdf", "image/jpeg", "image/png"];
const categories = ["medical_report", "external_record", "referral_letter"];
const maxBytes = 2_000_000;
const vaccine = z.object({ code: z.string().regex(/^\d{6,18}$/), display: z.string().trim().min(1).max(160) });
function settings(ctx: HmsCtx, hospitalId: string, patientId: string) {
  if (!previewAllowed(ctx) || !careEnabled({ product: "hospital", tenantId: ctx.tenantId, facilityId: hospitalId }, patientId)) return null;
  const cfg = configuration("hospital");
  if (!cfg.approved || !cfg.key || !/^[a-f0-9]{64}$/i.test(cfg.key)) return null;
  const key = Buffer.from(cfg.key, "hex");
  const token = (...parts: string[]) => fingerprint(key, "chart-review", ctx.tenantId, ctx.userId, hospitalId, patientId, ...parts);
  return { key, token };
}
function catalogue() {
  try {
    return z.array(vaccine).max(200).parse(JSON.parse(process.env.ABDM_TEST_VACCINES || "[]"));
  } catch { return []; }
}
function match(title: string) {
  const found = catalogue().filter(v => v.display === title);
  return found.length === 1 ? found[0] : null;
}

export function reviewOptions(ctx: HmsCtx, chart: Chart, hospitalId: string) {
  const p = chart.patient;
  const cfg = settings(ctx, hospitalId, p.id);
  if (!cfg || chart.accessVia === "break_glass" || p.status !== "active" || p.tenantId !== ctx.tenantId) return [];
  const options: { id: string; label: string; proof: string; kind: "vaccine" | "file" }[] = [];
  for (const h of p.medicalHistories) {
    if (h.hospitalId !== hospitalId || h.entryType !== "immunization" || !h.isSigned || !h.signedAt ||
        h.signedBy !== ctx.userId || h.status === "inactive" || p.medicalHistories.some(n => n.supersedesId === h.id)) continue;
    const v = match(h.title);
    if (v) options.push({ id: h.id, kind: "vaccine", label: v.display + " · SNOMED CT " + v.code,
      proof: cfg.token("vaccine", h.id, h.signedAt.toISOString(), v.code, v.display) });
  }
  for (const d of p.documents) {
    if (d.hospitalId === hospitalId && !d.deletedAt && formats.includes(d.mimeType) && categories.includes(d.category) &&
        d.sizeBytes > 0 && d.sizeBytes <= maxBytes)
      options.push({ id: d.id, kind: "file", label: d.title,
        proof: cfg.token("file", d.id, d.fileKey, d.title, d.mimeType, d.category) });
  }
  return options;
}

export async function reviewSource(ctx: HmsCtx, raw: unknown) {
  const input = z.object({ patientId: z.uuid(), hospitalId: z.uuid(), id: z.uuid(), confirmed: z.literal("yes"),
    kind: z.enum(["vaccine","file"]), proof: z.string().length(64), lot: z.string().optional(), time: z.string().optional() }).parse(raw);
  const { patientId, hospitalId, id } = input;
  const { tenantId, userId } = ctx;
  const cfg = settings(ctx, hospitalId, patientId);
  if (!cfg) throw Error("Disabled");
  for (const perm of ["hms.patient.view","hms.ehr.sign"] as const) {
    const access = await authorizeHospitalScope(db, ctx, { perm, hospitalId, patientId, write: perm === "hms.ehr.sign" });
    if (access.via === "break_glass") throw Error("Denied");
  }
  const hospital = await db.hospital.findFirstOrThrow({ where: { tenantId, id: hospitalId, active: true }, select: { organizationId: true } });
  const org = { tenantId, organizationId: hospital.organizationId };
  const patient = await db.patient.findFirstOrThrow({ where: { ...org, id: patientId, status: "active", mergedIntoPatientId: null },
    select: { fullName: true, uhid: true } });
  const doctor = await db.doctorProfile.findFirstOrThrow({ where: { ...org, userId, primaryHospitalId: hospitalId, status: "active" },
    select: { fullName: true, registrationNo: true, registrationValidUntil: true } });
  const issued = new Date();
  if (doctor.registrationValidUntil && doctor.registrationValidUntil.toISOString().slice(0,10) < issued.toISOString().slice(0,10))
    throw Error("Registration expired");
  const where = { ...org, hospitalId, patientId, id };
  let event, version = 1;
  if (input.kind === "vaccine") {
    const h = await db.patientMedicalHistory.findFirstOrThrow({ where: { ...where, entryType: "immunization",
      isSigned: true, signedBy: userId, status: { not: "inactive" } } });
    const v = match(h.title);
    if (!v || !h.signedAt || h.signedAt > issued ||
        cfg.token("vaccine", id, h.signedAt.toISOString(), v.code, v.display) !== input.proof ||
        await db.patientMedicalHistory.count({ where: { tenantId, supersedesId: id } })) throw Error("Stale source");
    const time = z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/).parse(input.time);
    const administered = new Date(z.iso.datetime({ offset: true }).parse(time + ":00+05:30"));
    if (administered > h.signedAt || (h.onsetDate && h.onsetDate.toISOString().slice(0,10) !== time.slice(0,10)))
      throw Error("Inconsistent date");
    version = h.version;
    event = { kind: "ImmunizationRecord" as const, administered, vaccine: v,
      lot: z.string().trim().regex(/^[A-Za-z0-9._/-]{1,64}$/).parse(input.lot) };
  } else {
    const d = await db.patientDocument.findFirstOrThrow({ where: { ...where, deletedAt: null,
      category: { in: categories }, mimeType: { in: formats }, sizeBytes: { gt: 0, lte: maxBytes } } });
    if (!d.fileKey.startsWith(tenantId + "/scans/") || d.uploadedAt > issued ||
        cfg.token("file", id, d.fileKey, d.title, d.mimeType, d.category) !== input.proof) throw Error("Stale document");
    const bytes = await readDocument(d.fileKey);
    const mime = sniff(bytes);
    if (!mime || mime !== d.mimeType || bytes.length !== d.sizeBytes ||
        d.fileKey !== tenantId + "/scans/" + createHash("sha256").update(bytes).digest("hex") + "." + ALLOWED[mime])
      throw Error("File mismatch");
    event = { kind: "HealthDocumentRecord" as const, title: d.title, contentType: mime, data: bytes.toString("base64") };
  }
  const actor = { tenantId, facilityId: hospitalId, patientId, clinician: userId, hiu: "test-viewer" };
  const draft = clinicalDraft(cfg.key, actor, { ...actor, id, version, status: "final", issued,
    patientName: patient.fullName, uhid: patient.uhid, author: doctor.fullName, registration: doctor.registrationNo, event });
  const doc = rehearse(ctx, actor, event.kind, draft);
  await logPatientAccess(db, { tenantId, hospitalId, patientId, userId, userName: ctx.userName, accessType: "view",
    resource: "abdm_review_" + input.kind, resourceId: id, ip: ctx.ip });
  return doc.kind;
}
