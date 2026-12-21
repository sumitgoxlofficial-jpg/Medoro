import "server-only";
import { generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";
import type { HmsCtx } from "@/domain/hms/context";
import { prescriptionDraft } from "./exchange";
import { localManifest, openRehearsal } from "./rehearsal";

export function previewAllowed(ctx: HmsCtx) {
  return process.env.ABDM_SANDBOX_SERVICE === "true" && process.env.ABDM_ENVIRONMENT === "sandbox" &&
    !ctx.readOnly && ctx.realRole === ctx.role && ctx.hmsPerms.has("hms.patient.view") && ctx.hmsPerms.has("hms.ehr.sign");
}

// This route has no record selector. No patient, NHA or stored grant is accessed.
export function previewPrescription(ctx: HmsCtx) {
  if (!previewAllowed(ctx)) throw Error("Denied");
  const actor = { tenantId: ctx.tenantId, facilityId: "simulation", clinician: ctx.userId,
    patientId: "synthetic", hiu: "test-viewer" };
  const id = randomUUID();
  const { tenantId, patientId } = actor;
  const rx = prescriptionDraft(randomBytes(32), actor, {
    id, tenantId, patientId, hospitalId: actor.facilityId, rxNo: "DEMO-" + id.slice(0,8),
    signedAt: new Date(), source: "hms", version: 1, isSigned: true, status: "signed",
    cancelledAt: null, supersededById: null,
    patient: { id: patientId, tenantId, fullName: "Test participant", uhid: "DEMO" },
    doctor: { tenantId, fullName: "Test clinician", registrationNo: "TEST" },
    lines: [{ tenantId, prescriptionId: id, medicineName: "Demonstration item", dosage: "Example only",
      frequency: "No clinical use", durationDays: 1, instructions: null }],
  });
  const pair = generateKeyPairSync("ed25519");
  const bytes = localManifest(actor, "Prescription", rx.bundle, rx.context);
  const channel = openRehearsal(bytes, sign(null, bytes, pair.privateKey), pair.publicKey, actor, () => previewAllowed(ctx));
  return channel.view(actor, channel.send(rx.bundle));
}
