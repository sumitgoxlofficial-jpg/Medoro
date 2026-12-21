import "server-only";
import { type ClinicalKind, clinicalDraft } from "./clinical";
import { createHash, generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";
import type { HmsCtx } from "@/domain/hms/context";
import { labDraft, prescriptionDraft } from "./exchange";
import { type Actor, localManifest, openRehearsal } from "./rehearsal";

export function previewAllowed(ctx: HmsCtx) {
  return process.env.ABDM_SANDBOX_SERVICE === "true" && process.env.ABDM_ENVIRONMENT === "sandbox" &&
    !ctx.readOnly && ctx.realRole === ctx.role && ctx.hmsPerms.has("hms.patient.view") && ctx.hmsPerms.has("hms.ehr.sign");
}

// This route has no record selector. No patient, NHA or stored grant is accessed.
export function previewRecord(ctx: HmsCtx, kind: "Prescription" | "DiagnosticReport" | ClinicalKind = "Prescription") {
  if (!previewAllowed(ctx)) throw Error("Denied");
  const actor = { tenantId: ctx.tenantId, facilityId: "simulation", clinician: ctx.userId,
    patientId: "synthetic", hiu: "test-viewer" };
  const id = randomUUID();
  const { tenantId, patientId } = actor;
  const rx = kind === "DiagnosticReport" ? previewLab(actor) : kind !== "Prescription"
    ? clinicalDraft(randomBytes(32), actor, exampleClinical(actor, kind)) : prescriptionDraft(randomBytes(32), actor, {
    id, tenantId, patientId, hospitalId: actor.facilityId, rxNo: "DEMO-" + id.slice(0,8),
    signedAt: new Date(), source: "hms", version: 1, isSigned: true, status: "signed",
    cancelledAt: null, supersededById: null,
    patient: { id: patientId, tenantId, fullName: "Test participant", uhid: "DEMO" },
    doctor: { tenantId, fullName: "Test clinician", registrationNo: "TEST" },
    lines: [{ tenantId, prescriptionId: id, medicineName: "Demonstration item", dosage: "Example only",
      frequency: "No clinical use", durationDays: 1, instructions: null }],
  });
  return rehearse(ctx, actor, kind, rx);
}

export function rehearse(ctx: HmsCtx, actor: Actor, kind: "Prescription" | "DiagnosticReport" | ClinicalKind,
  rx: { bundle: unknown; context: string }) {
  if (!previewAllowed(ctx) || actor.clinician !== ctx.userId || actor.tenantId !== ctx.tenantId) throw Error("Denied");
  const pair = generateKeyPairSync("ed25519");
  const bytes = localManifest(actor, kind, rx.bundle, rx.context);
  const channel = openRehearsal(bytes, sign(null, bytes, pair.privateKey), pair.publicKey, actor, () => previewAllowed(ctx));
  return channel.view(actor, channel.send(rx.bundle));
}

export function exampleLab(actor: Actor) {
  const { tenantId, facilityId: hospitalId, patientId } = actor;
  const id = randomUUID(), labOrderId = randomUUID(), verifiedAt = new Date();
  const orderNo = "DEMO-" + id.slice(0,8);
  const items = [["CHOL", 156], ["TG", 105]] as const;
  const source = { id, tenantId, hospitalId, patientId, labOrderId, version: 1, verifiedAt, releasedAt: verifiedAt,
    observedAt: verifiedAt, verifierRegistration: "TEST", verifiedByName: "Test clinician", status: "verified", qcPassed: true,
    patient: { tenantId, id: patientId, fullName: "Test participant", uhid: "DEMO" },
    labOrder: { tenantId, hospitalId, patientId, id: labOrderId, orderNo },
    items: items.map(([parameterCode, valueNumeric]) => ({ tenantId, resultVersionId: id, parameterCode,
      valueNumeric, valueText: String(valueNumeric), unit: "mg/dL", flag: "normal" })),
    reportHash: createHash("sha256").update(JSON.stringify({ orderNo, patientId, version: 1,
      items: items.map(([code, value]) => [code, String(value), "normal"]), verifiedAt: verifiedAt.toISOString() })).digest("hex") };
  const mapping = { panel: { code: "24331-1", display: "Lipid 1996 panel - Serum or Plasma" },
    tests: new Map([
      ["CHOL", { code: "2093-3", display: "Cholesterol [Mass/volume] in Serum or Plasma", unit: "mg/dL" }],
      ["TG", { code: "2571-8", display: "Triglyceride [Mass/volume] in Serum or Plasma", unit: "mg/dL" }],
    ]) };
  return { source, mapping };
}

function previewLab(actor: Actor) {
  const { source, mapping } = exampleLab(actor);
  return labDraft(randomBytes(32), actor, source, mapping);
}

export function exampleClinical(actor: Actor, kind: ClinicalKind) {
  const issued = new Date();
  const event = {
    OPConsultation: { clinicalStatus: "active", started: issued, complaint: { code: "297142003", display: "Foot swelling" }, summary: "Test outpatient assessment" },
    DischargeSummary: { clinicalStatus: "resolved", started: new Date(+issued - 86400000), complaint: { code: "297142003", display: "Foot swelling" }, summary: "Test discharge note" },
    WellnessRecord: { measured: issued, breathsPerMinute: 16 },
    ImmunizationRecord: { administered: issued, lot: "DEMO", vaccine: { code: "1119305005", display: "COVID-19 antigen vaccine" } },
    HealthDocumentRecord: { title: "Test document", plainText: "Synthetic document for testing only." },
    Invoice: { medicines: [{ name: "Test item", totalPaise: 12550 }], totalPaise: 12550 },
  };
  return { ...actor, issued, id: randomUUID(), status: "final", version: 1, patientName: "Test participant",
    uhid: "DEMO", author: kind === "Invoice" ? "Test pharmacy" : "Test clinician", registration: "TEST", event: { kind, ...event[kind] } };
}
