import "server-only";
import { z } from "zod";

const base = "https://nrces.in/ndhm/fhir/r4/StructureDefinition/";
export const documentProfiles = {
  Prescription: "PrescriptionRecord", DiagnosticReport: "DiagnosticReportRecord",
  DischargeSummary: "DischargeSummaryRecord", HealthDocumentRecord: "HealthDocumentRecord",
  ImmunizationRecord: "ImmunizationRecord", Invoice: "InvoiceRecord",
  OPConsultation: "OPConsultRecord", WellnessRecord: "WellnessRecord",
} as const;
export type DocumentKind = keyof typeof documentProfiles;
const text = z.string().trim().min(1).max(512);
const reference = z.object({ reference: text });
const bundle = z.object({
  resourceType: z.literal("Bundle"), type: z.literal("document"), meta: z.object({ profile: z.array(text) }),
  entry: z.array(z.object({ fullUrl: text, resource: z.looseObject({ resourceType: text }) })).min(2).max(1000),
});
const composition = z.object({
  resourceType: z.literal("Composition"), status: z.literal("final"), title: text,
  date: z.iso.datetime({ offset: true }), subject: reference,
  meta: z.object({ profile: z.array(text) }), author: z.array(reference).min(1),
});
const details = z.object({
  code: z.object({ text: text.optional(), coding: z.array(z.object({ display: text.optional() })).optional() }).optional(),
  medicationCodeableConcept: z.object({ text: text.optional() }).optional(),
  dosageInstruction: z.array(z.object({ text: text.optional() })).optional(),
  valueQuantity: z.object({ value: z.number(), unit: text.optional() }).optional(),
  status: text.optional(),
});

// Structural intake only. Project plain text without rendering XHTML,
// resolving external resources, showing attachments or following links.
export function readDocument(raw: unknown, expected: DocumentKind) {
  const parsed = bundle.parse(raw);
  if (!parsed.meta.profile.includes(base + "DocumentBundle")) throw Error("Document profile mismatch");
  const items = new Map(parsed.entry.map(e => [e.fullUrl, e.resource]));
  const c = composition.parse(parsed.entry[0].resource);
  if (items.size !== parsed.entry.length || !c.meta.profile.includes(base + documentProfiles[expected]) ||
      parsed.entry.filter(e => e.resource.resourceType === "Patient").length !== 1 ||
      items.get(c.subject.reference)?.resourceType !== "Patient" ||
      c.author.some(a => !items.has(a.reference))) throw Error("Document identity mismatch");
  const lines: { kind: string; label: string; detail: string }[] = [];
  for (const { resource } of parsed.entry.slice(1)) {
    if (resource.subject && reference.parse(resource.subject).reference !== c.subject.reference)
      throw Error("Conflicting subject");
    if (["Patient","Practitioner","Organization","Binary"].includes(resource.resourceType)) continue;
    const d = details.safeParse(resource).data;
    lines.push({ kind: resource.resourceType,
      label: d?.medicationCodeableConcept?.text || d?.code?.text || d?.code?.coding?.[0]?.display || resource.resourceType,
      detail: d?.dosageInstruction?.[0]?.text || (d?.valueQuantity ? [d.valueQuantity.value,d.valueQuantity.unit].join(" ") : d?.status || "") });
  }
  if (expected === "Prescription" && !lines.some(l => l.kind === "MedicationRequest")) throw Error("Empty prescription");
  return { title: c.title, date: c.date, kind: expected, subject: c.subject.reference, lines };
}
