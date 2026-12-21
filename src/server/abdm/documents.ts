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
const section = z.object({
  entry: z.array(reference).max(1000).optional(),
  section: z.array(z.unknown()).max(1000).optional(),
});
const concept = z.object({ text: text.optional(), coding: z.array(z.object({ display: text.optional() })).optional() });
const details = z.object({
  code: concept.optional(), vaccineCode: concept.optional(), type: concept.optional(),
  conclusion: text.optional(), occurrenceDateTime: text.optional(),
  totalGross: z.object({ value: z.number(), currency: text }).optional(),
  medicationCodeableConcept: z.object({ text: text.optional() }).optional(),
  dosageInstruction: z.array(z.object({ text: text.optional() })).optional(),
  valueQuantity: z.object({ value: z.number(), unit: text.optional() }).optional(),
  note: z.array(z.object({ text })).optional(),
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
  // Only show section entries and their explicitly linked diagnostic results.
  // A bundle may contain supporting resources outside the authored summary.
  const selected = new Set<string>();
  function include(id: string, result = false) {
    const item = items.get(id);
    if (!item || (result && item.resourceType !== "Observation")) throw Error("Invalid clinical reference");
    if (selected.has(id)) return;
    selected.add(id);
    if (item.resourceType === "DiagnosticReport" && item.result !== undefined) {
      for (const r of z.array(reference).max(1000).parse(item.result)) include(r.reference, true);
    }
  }
  const pending = z.array(z.unknown()).max(1000).parse(parsed.entry[0].resource.section).reverse();
  let count = 0;
  while (pending.length) {
    if (++count > 1000) throw Error("Too many sections");
    const part = section.parse(pending.pop());
    for (const ref of part.entry ?? []) include(ref.reference);
    if (part.section) pending.push(...part.section.reverse());
  }
  for (const { resource } of parsed.entry.slice(1)) {
    for (const ref of [resource.subject, resource.patient, resource.beneficiary]) {
      if (ref !== undefined && reference.parse(ref).reference !== c.subject.reference)
        throw Error("Conflicting subject");
    }
  }
  for (const id of selected) {
    const resource = items.get(id)!;
    const kind = resource.resourceType;
    if (["Patient","Practitioner","Organization","Binary","Composition"].includes(kind)) continue;
    if ((["DiagnosticReport","Observation","MedicationRequest","Invoice"].includes(kind) && !resource.subject) ||
        (["Immunization","ImmunizationRecommendation"].includes(kind) && !resource.patient))
      throw Error("Missing patient reference");
    const d = details.safeParse(resource).data;
    const label = kind === "Immunization" ? d?.vaccineCode : ["Invoice","DocumentReference"].includes(kind) ? d?.type : d?.code;
    const gross = kind === "Invoice" && d?.totalGross;
    const extra = gross ? [gross.value, gross.currency].join(" ") :
      kind === "Immunization" ? d?.occurrenceDateTime : kind === "DiagnosticReport" ? d?.conclusion :
      kind === "Condition" ? d?.note?.[0]?.text : undefined;
    lines.push({ kind,
      label: d?.medicationCodeableConcept?.text || label?.text || label?.coding?.[0]?.display || kind,
      detail: extra || d?.dosageInstruction?.[0]?.text || (d?.valueQuantity ? [d.valueQuantity.value,d.valueQuantity.unit].join(" ") : d?.status || "") });
  }
  if (expected === "Prescription" && !lines.some(l => l.kind === "MedicationRequest")) throw Error("Empty prescription");
  return { title: c.title, date: c.date, kind: expected, subject: c.subject.reference, lines };
}
