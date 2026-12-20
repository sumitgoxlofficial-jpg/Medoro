import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { fingerprint } from "./vault";

const id = z.string().trim().min(1);
const instant = z.iso.datetime({ offset: true });
const recordScope = z.object({
  product: z.enum(["hospital", "pharmacy"]), tenantId: id, facilityId: id, patientId: id,
  hip: id, hiu: id, purpose: id, careContext: id, hiType: id, occurredAt: instant,
});

// Internal normalized input only. A trusted adapter must validate the issuer and signature
// and resolve the current grant from storage before each use. Never accept a client grant.
const grantSchema = recordScope.omit({ occurredAt: true, careContext: true, hiType: true }).extend({
  artefactId: id, status: z.literal("GRANTED"), accessMode: z.literal("VIEW"),
  revokedAt: z.null(), from: instant, to: instant, validFrom: instant, expiresAt: instant, eraseAt: instant,
  careContexts: z.array(id).nonempty(), hiTypes: z.array(id).nonempty(),
});

export function permitsView(grant: unknown, record: unknown, now = Date.now()) {
  const g = grantSchema.safeParse(grant).data;
  const r = recordScope.safeParse(record).data;
  if (!g || !r) return false;
  return (["product", "tenantId", "facilityId", "patientId", "hip", "hiu", "purpose"] as const)
    .every(k => g[k] === r[k]) && g.careContexts.includes(r.careContext) && g.hiTypes.includes(r.hiType)
    && Date.parse(g.validFrom) <= now && now < Math.min(Date.parse(g.expiresAt), Date.parse(g.eraseAt))
    && Date.parse(g.from) <= Date.parse(r.occurredAt) && Date.parse(r.occurredAt) <= Math.min(now, Date.parse(g.to));
}

const prescription = z.object({
  tenantId: id, hospitalId: id, patientId: id, id, rxNo: id, version: z.number().int().positive(),
  source: z.literal("hms"), isSigned: z.literal(true), signedAt: z.date(), cancelledAt: z.null(), supersededById: z.null(),
  status: z.enum(["signed", "sent_to_pharmacy", "received_by_pharmacy", "verified", "dispensed"]),
  patient: z.object({ id, tenantId: id, fullName: id, uhid: id }),
  doctor: z.object({ tenantId: id, fullName: id, registrationNo: id }),
  lines: z.array(z.object({ tenantId: id, prescriptionId: id, medicineName: id, dosage: id,
    frequency: id, durationDays: z.number().int().positive(), instructions: z.string().nullable() })).nonempty(),
});

const profile = "https://nrces.in/ndhm/fhir/r4/StructureDefinition/";
const code = { coding: [{ system: "http://snomed.info/sct", code: "440545006", display: "Prescription record" }] };
const urn = () => "urn:uuid:" + randomUUID();

const identifierType = (code: string, display: string) => ({
  coding: [{ system: "http://terminology.hl7.org/CodeSystem/v2-0203", code, display }],
});

// FHIR narratives are XHTML. All clinical strings must be rendered as text nodes.
function narrative(...lines: string[]) {
  const html = lines.map(line => "<p>" + line.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;") + "</p>").join("");
  return { status: "generated", div: '<div xmlns="http://www.w3.org/1999/xhtml">' + html + "</div>" };
}

// Local draft only. No network transport or implicit permission to release this bundle.
export function prescriptionDraft(key: Buffer, scope: { tenantId: string; facilityId: string; patientId: string }, source: unknown) {
  const rx = prescription.parse(source);
  if (scope.tenantId !== rx.tenantId || rx.hospitalId !== scope.facilityId || rx.patientId !== scope.patientId ||
      rx.patient.id !== rx.patientId || rx.patient.tenantId !== rx.tenantId || rx.doctor.tenantId !== rx.tenantId ||
      rx.lines.some(line => line.tenantId !== rx.tenantId || line.prescriptionId !== rx.id)) throw new Error("Mismatched prescription");
  const context = fingerprint(key, "hospital", rx.tenantId, rx.hospitalId, rx.patientId, "Prescription", rx.id);
  const subject = { reference: urn() };
  const author = { reference: urn() };
  const date = rx.signedAt.toISOString();
  const directions = rx.lines.map(line => [line.dosage, line.frequency, line.durationDays + " days", line.instructions]
    .filter(Boolean).join(" · "));
  const summaries = rx.lines.map((line, i) => line.medicineName + " — " + directions[i]);
  const orders = rx.lines.map((line, i) => ({
    fullUrl: urn(),
    resource: {
      resourceType: "MedicationRequest", meta: { profile: [profile + "MedicationRequest"] },
      text: narrative(summaries[i]), status: rx.status === "dispensed" ? "completed" : "active", intent: "order",
      subject, requester: author, authoredOn: date, medicationCodeableConcept: { text: line.medicineName },
      dosageInstruction: [{ text: directions[i] }],
    },
  }));
  return {
    context, hiType: "Prescription", occurredAt: date,
    bundle: {
      resourceType: "Bundle", type: "document", timestamp: date,
      meta: { versionId: String(rx.version), profile: [profile + "DocumentBundle"] },
      identifier: { system: "https://medoro.in/fhir/prescription", value: context + "-" + rx.version },
      entry: [
        { fullUrl: urn(), resource: {
          resourceType: "Composition", meta: { profile: [profile + "PrescriptionRecord"] }, status: "final",
          text: narrative("Prescription " + rx.rxNo, rx.patient.fullName, rx.doctor.fullName, date, ...summaries),
          title: "Prescription " + rx.rxNo, type: code, date, subject, author: [author],
          section: [{ code, entry: orders.map(o => ({ reference: o.fullUrl, type: "MedicationRequest" })) }],
        } },
        { fullUrl: subject.reference, resource: { resourceType: "Patient", meta: { profile: [profile + "Patient"] },
          text: narrative(rx.patient.fullName, rx.patient.uhid), name: [{ text: rx.patient.fullName }],
          identifier: [{ type: identifierType("MR", "Medical record number"),
            system: "https://medoro.in/fhir/uhid", value: rx.patient.uhid }] } },
        { fullUrl: author.reference, resource: { resourceType: "Practitioner", meta: { profile: [profile + "Practitioner"] },
          text: narrative(rx.doctor.fullName, rx.doctor.registrationNo), name: [{ text: rx.doctor.fullName }],
          identifier: [{ type: identifierType("MD", "Medical License number"), value: rx.doctor.registrationNo }] } },
        ...orders,
      ],
    },
  };
}

// Only the narrow single-provider prescription flow is represented. A draft is
// never a grant. The caller must resolve both parties from trusted configuration.
const consentInput = z.strictObject({
  tenantId: id, product: z.enum(["hospital", "pharmacy"]), facilityId: id, patientId: id,
  address: z.string().regex(/^[a-z0-9._-]{1,64}@sbx$/), hip: id, hiu: id,
  requester: z.strictObject({ name: id, identifier: z.strictObject({ type: id, value: id, system: z.url({ protocol: /^https$/ }) }) }),
  purposeUri: z.url({ protocol: /^https$/ }),
  patientReference: id, contexts: z.array(id).nonempty(),
  from: instant, to: instant, eraseAt: instant,
});

export function consentRequestDraft(source: unknown, now = Date.now()) {
  const i = consentInput.parse(source);
  if (!(Date.parse(i.from) <= Date.parse(i.to) && Date.parse(i.to) <= now && now < Date.parse(i.eraseAt))) {
    throw new Error("Invalid consent window");
  }
  const contexts = [...new Set(i.contexts)];
  return {
    owner: { tenantId: i.tenantId, product: i.product, facilityId: i.facilityId, patientId: i.patientId },
    body: { consent: {
      purpose: { text: "Care Management", code: "CAREMGT", refUri: i.purposeUri },
      patient: { id: i.address }, hip: { id: i.hip }, hiu: { id: i.hiu }, requester: i.requester,
      careContexts: contexts.map(careContextReference => ({ patientReference: i.patientReference, careContextReference })),
      hiTypes: ["Prescription"], permission: {
        accessMode: "VIEW", dateRange: { from: i.from, to: i.to }, dataEraseAt: i.eraseAt,
        frequency: { unit: "HOUR", value: 1, repeats: 0 },
      },
    } },
  };
}
