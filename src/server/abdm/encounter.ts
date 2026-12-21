import "server-only";
import type { getEncounterDetail } from "@/domain/hms/encounter/service";
import type { HmsCtx } from "@/domain/hms/context";
import { careEnabled } from "./care";
import { configuration } from "./config";
import { clinicalDraft } from "./clinical";
import { prescriptionDraft } from "./exchange";
import { previewAllowed, rehearse } from "./preview";

type Encounter = Awaited<ReturnType<typeof getEncounterDetail>>;

// Only called after the server's scoped and audited chart read. Never accept
// a browser-supplied encounter, grant or patient selector here.
export function encounterPreview(ctx: HmsCtx, enc: Encounter) {
  if (!previewAllowed(ctx)) return [];
  const { tenantId, hospitalId, patientId, doctor, patient } = enc;
  const scope = { product: "hospital", tenantId, facilityId: hospitalId } as const;
  if (ctx.tenantId !== tenantId || !careEnabled(scope, patientId) || enc.status === "cancelled" ||
      patient.id !== patientId || patient.tenantId !== tenantId || patient.organizationId !== enc.organizationId ||
      patient.status !== "active" || patient.mergedIntoPatientId || doctor.userId !== ctx.userId ||
      doctor.id !== enc.doctorId || doctor.tenantId !== tenantId || doctor.organizationId !== enc.organizationId ||
      doctor.status !== "active" || !doctor.registrationNo || enc.hospital.id !== hospitalId) return [];
  const config = configuration("hospital");
  if (!config.approved || !config.key || !/^[a-f0-9]{64}$/i.test(config.key)) return [];
  const key = Buffer.from(config.key, "hex");
  const actor = { tenantId, facilityId: hospitalId, patientId, clinician: ctx.userId, hiu: "test-viewer" };
  const eligible = (v: Encounter["notes"][number] | Encounter["prescriptions"][number]) =>
    v.isSigned && v.signedBy === ctx.userId && v.signedAt && v.signedAt <= new Date() &&
    v.signedAt >= enc.startedAt && v.tenantId === tenantId && v.hospitalId === hospitalId &&
    v.patientId === patientId && v.encounterId === enc.id && v.doctorId === enc.doctorId &&
    (!doctor.registrationValidUntil || doctor.registrationValidUntil.toISOString().slice(0,10) >= v.signedAt.toISOString().slice(0,10));
  const docs: ReturnType<typeof rehearse>[] = [];
  try {
    for (const order of enc.prescriptions.slice(0, 10)) {
      if (!eligible(order) || order.organizationId !== enc.organizationId || order.amendedAt ||
          order.cancelledAt || order.supersededById || order.source !== "hms" ||
          !["signed","sent_to_pharmacy","received_by_pharmacy","verified","dispensed"].includes(order.status)) continue;
      const draft = prescriptionDraft(key, actor, { ...order, patient, doctor });
      docs.push(rehearse(ctx, actor, "Prescription", draft));
    }
    // getEncounterDetail sorts newest first. Do not fall back to a signed
    // predecessor while an amendment is awaiting review.
    const note = enc.notes[0];
    if (note && eligible(note) && note.authoredBy === ctx.userId &&
        enc.notes.slice(1).every(n => n.version < note.version) && note.signedAt && note.createdAt <= note.signedAt) {
      const source = { ...actor, id: enc.id, version: note.version, status: "final",
        issued: note.signedAt, patientName: patient.fullName, uhid: patient.uhid, author: doctor.fullName,
        registration: doctor.registrationNo };
      if (note.vitalsPulse) {
        const draft = clinicalDraft(key, actor, { ...source,
          event: { kind: "WellnessRecord", measured: note.createdAt, pulse: note.vitalsPulse } });
        docs.push(rehearse(ctx, actor, "WellnessRecord", draft));
      }
      const text = [["Subjective",note.subjective],["Objective",note.objective],["Assessment",note.assessment],["Plan",note.plan]]
        .filter(([, value]) => value?.trim()).map(([heading,value]) => heading + "\n" + value).join("\n\n");
      if (text && enc.status === "signed" && enc.signedBy === ctx.userId && enc.signedAt &&
          enc.signedAt >= note.signedAt && enc.signedAt <= new Date() && enc.encounterType === "opd" &&
          enc.signatureHash && /^[a-f0-9]{64}$/.test(enc.signatureHash)) {
        const draft = clinicalDraft(key, actor, { ...source, issued: enc.signedAt,
          event: { kind: "OPConsultation", started: enc.startedAt, documentText: text } });
        docs.push(rehearse(ctx, actor, "OPConsultation", draft));
      }
    }
    return docs;
  } catch {
    // An invalid document must never block access to the original clinical chart.
    return [];
  } finally { key.fill(0); }
}
