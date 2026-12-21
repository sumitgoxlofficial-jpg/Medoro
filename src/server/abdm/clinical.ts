import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { documentProfiles, type DocumentKind } from "./documents";
import { narrative } from "./exchange";
import { fingerprint } from "./vault";

export type ClinicalKind = Exclude<DocumentKind, "Prescription" | "DiagnosticReport">;
const label = z.string().trim().min(1).max(256);
const snomed = z.object({ code: z.string().regex(/^\d{6,18}$/), display: label });
const event = z.union([
  z.object({ kind: z.enum(["OPConsultation","DischargeSummary"]), started: z.date(),
    documentText: z.string().trim().min(1).max(50000) }).strict(),
  z.object({ kind: z.enum(["OPConsultation","DischargeSummary"]), started: z.date(), complaint: snomed, clinicalStatus: z.enum(["active","resolved","inactive"]), summary: label }),
  z.object({ kind: z.literal("Invoice"), medicines: z.array(z.object({
    name: label, cgst: z.number().int().nonnegative().default(0), sgst: z.number().int().nonnegative().default(0),
    totalPaise: z.number().int().positive().max(1e10),
  })).min(1).max(100), totalPaise: z.number().int().positive() }),
  z.object({ kind: z.literal("ImmunizationRecord"), vaccine: snomed, lot: label, administered: z.date() }),
  z.object({ kind: z.literal("WellnessRecord"), breathsPerMinute: z.number().positive().optional(), pulse: z.number().int().positive().optional(), measured: z.date() }),
  z.object({ kind: z.literal("HealthDocumentRecord"), title: label,
    contentType: z.enum(["application/pdf","image/png","image/jpeg"]), data: z.string().max(2800000).pipe(z.base64()) }),
  z.object({ kind: z.literal("HealthDocumentRecord"), title: label, plainText: z.string().trim().min(1).max(50000) }),
]);
const release = z.object({
  tenantId: label, facilityId: label, patientId: label, patientName: label, uhid: label,
  id: label, version: z.number().int().positive(), status: z.literal("final"),
  author: label, registration: label, issued: z.date(), event,
});
const base = "https://nrces.in/ndhm/fhir/r4/";
const scl = "http://snomed.info/sct";
const billing = base + "CodeSystem/ndhm-billing-codes";
const concept = (code: string, display: string, system = scl) => ({ coding: [{ system, code, display }] });
const types = {
  OPConsultation: concept("371530004", "Clinical consultation report"),
  DischargeSummary: concept("373942005", "Discharge summary"),
  ImmunizationRecord: concept("41000179103", "Immunization record"),
  HealthDocumentRecord: concept("419891008", "Record artifact"),
  Invoice: { text: "Invoice Record" }, WellnessRecord: { text: "Wellness Record" },
};
const ref = () => ({ reference: "urn:uuid:" + randomUUID() });
const meta = (name: string) => ({ profile: [base + "StructureDefinition/" + name] });

// Input is a normalized release from a trusted adapter. No client upload or network access.
export function clinicalDraft(key: Buffer, scope: { tenantId: string; patientId: string; facilityId: string }, raw: unknown) {
  const r = release.parse(raw);
  const e = r.event;
  if (key.length !== 32 || r.tenantId !== scope.tenantId || r.patientId !== scope.patientId ||
      r.facilityId !== scope.facilityId || r.issued.getTime() > Date.now()) throw Error("Invalid release");
  const context = fingerprint(key, r.tenantId, r.facilityId, r.patientId, e.kind, r.id);
  const date = r.issued.toISOString();
  const subject = ref(), author = ref();
  const entries: { fullUrl: string; resource: Record<string, unknown> }[] = [];
  function add(resourceType: string, fields: object, description: string, target = ref()) {
    entries.push({ fullUrl: target.reference, resource: {
      resourceType, meta: meta(resourceType), text: narrative(description), ...fields,
    } });
    return { ...target, type: resourceType };
  }
  add("Patient", { name: [{ text: r.patientName }], identifier: [e.kind === "Invoice" ? {
    system: "https://medoro.in/fhir/pharmacy-patient", value: r.uhid,
    type: concept("PI","Patient internal identifier","http://terminology.hl7.org/CodeSystem/v2-0203"),
  } : { system: "https://medoro.in/fhir/uhid",
    type: concept("MR","Medical record number","http://terminology.hl7.org/CodeSystem/v2-0203"), value: r.uhid }] }, r.patientName, subject);
  if (e.kind === "Invoice") {
    add("Organization", { name: r.author, identifier: [{
      type: concept("PRN","Provider number","http://terminology.hl7.org/CodeSystem/v2-0203"),
      system: "https://medoro.in/fhir/pharmacy-licence", value: r.registration }] }, r.author, author);
  } else add("Practitioner", { name: [{ text: r.author }], identifier: [{
    type: concept("MD","Medical License number","http://terminology.hl7.org/CodeSystem/v2-0203"), value: r.registration }] }, r.author, author);
  function when(time: Date) {
    if (time > r.issued) throw Error("Event after release");
    return time.toISOString();
  }
  let encounter, sectionCode, item, title: string;
  switch (e.kind) {
    case "OPConsultation":
    case "DischargeSummary": {
      const inpatient = e.kind === "DischargeSummary";
      title = inpatient ? "Discharge summary" : "Clinical consultation report";
      encounter = add("Encounter", { status: "finished", subject, period: { start: when(e.started), end: date },
        class: { system: "http://terminology.hl7.org/CodeSystem/v3-ActCode", code: inpatient ? "IMP" : "AMB" } }, title);
      if ("documentText" in e) {
        sectionCode = types[e.kind];
        item = add("DocumentReference", { subject, status: "current", docStatus: "final", type: { text: title },
          date, author: [author], content: [{ attachment: { contentType: "text/plain",
            data: Buffer.from(e.documentText, "utf8").toString("base64"), title } }] }, title);
        break;
      }
      sectionCode = concept("422843007","Chief complaint section");
      item = add("Condition", { subject, encounter, code: concept(e.complaint.code, e.complaint.display),
        clinicalStatus: concept(e.clinicalStatus, e.clinicalStatus[0].toUpperCase() + e.clinicalStatus.slice(1), "http://terminology.hl7.org/CodeSystem/condition-clinical"),
        recordedDate: date, note: [{ text: e.summary }] }, e.complaint.display + " — " + e.summary);
      break;
    }
    case "WellnessRecord": {
      if ((e.pulse === undefined) === (e.breathsPerMinute === undefined)) throw Error("Expected one measurement");
      const value = e.pulse ?? e.breathsPerMinute;
      const unit = e.pulse ? "beats/minute" : "breaths/minute";
      title = "Vital Signs";
      item = add("Observation", { subject, status: "final", performer: [author], effectiveDateTime: when(e.measured),
        category: [concept("vital-signs", "Vital Signs", "http://terminology.hl7.org/CodeSystem/observation-category")],
        code: e.pulse ? concept("8867-4","Heart rate","http://loinc.org") : concept("9279-1","Respiratory rate","http://loinc.org"),
        valueQuantity: { value, unit, system: "http://unitsofmeasure.org", code: "/min" },
      }, value + " " + unit);
      break;
    }
    case "ImmunizationRecord":
      title = "Immunization record";
      sectionCode = types.ImmunizationRecord;
      item = add("Immunization", { patient: subject, status: "completed", occurrenceDateTime: when(e.administered),
        lotNumber: e.lot, vaccineCode: concept(e.vaccine.code, e.vaccine.display) }, e.vaccine.display);
      break;
    case "HealthDocumentRecord":
      title = e.title;
      item = add("DocumentReference", { subject, status: "current", docStatus: "final", type: { text: title },
        content: [{ attachment: "data" in e ? { contentType: e.contentType, data: e.data, title } :
          { contentType: "text/plain", data: Buffer.from(e.plainText).toString("base64"), title } }] }, title);
      break;
    case "Invoice": {
      title = "Pharmacy Invoice Details";
      if (e.medicines.reduce((sum, x) => sum + x.totalPaise, 0) !== e.totalPaise) throw Error("Invoice mismatch");
      const money = (value: number) => ({ value: value / 100, currency: "INR" });
      const component = (type: string, code: string, display: string, paise: number) => ({
        type, code: concept(code, display, base + "CodeSystem/ndhm-price-components"), amount: money(paise),
      });
      let net = 0;
      const lineItem = e.medicines.map((line, i) => {
        const baseAmount = line.totalPaise - line.cgst - line.sgst;
        if (baseAmount <= 0) throw Error("Invalid tax split");
        net += baseAmount;
        return { sequence: i + 1, chargeItemCodeableConcept: { text: line.name },
          priceComponent: [component("base","01","Rate",baseAmount),
            ...(line.cgst ? [component("tax","03","CGST",line.cgst)] : []),
            ...(line.sgst ? [component("tax","04","SGST",line.sgst)] : [])] };
      });
      item = add("Invoice", { subject, status: "issued", date, identifier: [{ value: context }],
        type: concept("01","Pharmacy",billing), lineItem, totalNet: money(net), totalGross: money(e.totalPaise) }, title);
      break;
    }
  }
  const composition = { resourceType: "Composition", meta: meta(documentProfiles[e.kind]), status: "final",
    text: narrative(title), title, type: types[e.kind], date, subject, author: [author], encounter,
    section: [{ title: "complaint" in e ? "Chief complaints" : title, code: sectionCode, entry: [item] }] };
  return { context, bundle: { resourceType: "Bundle", type: "document", timestamp: date,
    meta: { ...meta("DocumentBundle"), versionId: String(r.version) },
    identifier: { system: "https://medoro.in/fhir/document", value: context + "-" + r.version },
    entry: [{ fullUrl: ref().reference, resource: composition }, ...entries] } };
}
