import { UserError } from "@/server/action";
import type { ExternalPrescriptionInput } from "./contracts";

type Res = { resourceType?: string; id?: string; [k: string]: unknown };

/**
 * Converts a FHIR R4 Bundle (Patient, Practitioner, MedicationRequest[], optional Medication) into the connector's
 * prescription input. Only the fields PharmaFlow needs are read; anything else is ignored, nothing is invented.
 */
export function fhirBundleToPrescription(bundle: unknown): ExternalPrescriptionInput {
  const b = bundle as { resourceType?: string; id?: string; entry?: { resource?: Res }[] };
  if (b?.resourceType !== "Bundle" || !Array.isArray(b.entry)) throw new UserError("Expected a FHIR R4 Bundle with entries.");
  const res = b.entry.map((e) => e.resource).filter((r): r is Res => !!r);
  const patient = res.find((r) => r.resourceType === "Patient");
  const practitioner = res.find((r) => r.resourceType === "Practitioner");
  const requests = res.filter((r) => r.resourceType === "MedicationRequest");
  const medications = res.filter((r) => r.resourceType === "Medication");
  if (!patient) throw new UserError("Bundle has no Patient resource.");
  if (!requests.length) throw new UserError("Bundle has no MedicationRequest resources.");
  const ident = (r: Res, systemHint?: string) => { const ids = (r.identifier as { system?: string; value?: string }[] | undefined) ?? []; return (systemHint ? ids.find((i) => i.system?.toLowerCase().includes(systemHint)) : ids[0])?.value ?? ids[0]?.value; };
  const humanName = (r: Res) => { const n = (r.name as { text?: string; given?: string[]; family?: string }[] | undefined)?.[0]; return n?.text ?? ([...(n?.given ?? []), n?.family].filter(Boolean).join(" ") || undefined); };
  const uhid = ident(patient, "uhid") ?? ident(patient, "mrn") ?? ident(patient);
  if (!uhid) throw new UserError("Patient resource has no identifier (UHID).");
  const reg = practitioner ? ident(practitioner, "nmc") ?? ident(practitioner, "registration") ?? ident(practitioner) : undefined;
  if (!reg) throw new UserError("Practitioner resource has no registration identifier.");
  const phone = (patient.telecom as { system?: string; value?: string }[] | undefined)?.find((t) => t.system === "phone")?.value;
  const gender = patient.gender as "male" | "female" | "other" | "unknown" | undefined;
  const lines = requests.map((mr) => {
    const cc = mr.medicationCodeableConcept as { text?: string; coding?: { display?: string }[] } | undefined;
    const ref = (mr.medicationReference as { reference?: string } | undefined)?.reference;
    const med = ref ? medications.find((m) => `Medication/${m.id}` === ref) : undefined;
    const medCc = med?.code as { text?: string; coding?: { display?: string }[] } | undefined;
    const name = cc?.text ?? cc?.coding?.[0]?.display ?? medCc?.text ?? medCc?.coding?.[0]?.display;
    if (!name) throw new UserError(`MedicationRequest ${mr.id ?? ""} has no medication name.`);
    const di = (mr.dosageInstruction as { text?: string; timing?: { code?: { text?: string }; repeat?: { frequency?: number; period?: number; periodUnit?: string } }; route?: { text?: string; coding?: { display?: string }[] }; doseAndRate?: { doseQuantity?: { value?: number; unit?: string } }[] }[] | undefined)?.[0];
    const dr = mr.dispenseRequest as { quantity?: { value?: number }; expectedSupplyDuration?: { value?: number; unit?: string }; numberOfRepeatsAllowed?: number } | undefined;
    const dose = di?.doseAndRate?.[0]?.doseQuantity;
    const freq = di?.timing?.code?.text ?? (di?.timing?.repeat?.frequency ? `${di.timing.repeat.frequency}x per ${di.timing.repeat.period ?? 1} ${di.timing.repeat.periodUnit ?? "d"}` : undefined);
    return {
      medicineName: name,
      dosage: dose?.value ? `${dose.value} ${dose.unit ?? ""}`.trim() : di?.text ?? "as directed",
      frequency: freq ?? di?.text ?? "as directed",
      route: di?.route?.text ?? di?.route?.coding?.[0]?.display ?? "oral",
      durationDays: dr?.expectedSupplyDuration?.value ? Math.max(1, Math.round(dr.expectedSupplyDuration.value)) : 1,
      quantity: dr?.quantity?.value ? Math.max(1, Math.round(dr.quantity.value)) : 1,
      instructions: di?.text,
      refills: dr?.numberOfRepeatsAllowed ?? 0,
    };
  });
  const authored = requests[0].authoredOn as string | undefined;
  return {
    externalId: (b.id as string | undefined) ?? (requests[0].id as string | undefined) ?? `${uhid}-${authored ?? Date.now()}`,
    patient: { uhid, fullName: humanName(patient), phone, gender, dob: typeof patient.birthDate === "string" ? patient.birthDate : undefined },
    doctor: { registrationNo: reg, fullName: practitioner ? humanName(practitioner) : undefined },
    prescribedAt: authored && /T/.test(authored) ? authored : undefined,
    lines: lines.map((l) => ({ ...l, route: l.route, durationDays: l.durationDays, quantity: l.quantity, refills: l.refills })),
    version: 1,
  };
}

/** A FHIR R4 MedicationDispense for a completed order (export to the hospital HMIS). */
export function orderToMedicationDispense(o: { id: string; orderNo: string; status: string; dispensedAt: Date | null; prescription: { rxNo: string }; patient: { uhid: string }; items: { medicineName: string; dispensedQty: number; unit: string }[] }) {
  return {
    resourceType: "Bundle", type: "collection",
    entry: o.items.filter((i) => i.dispensedQty > 0).map((i, idx) => ({
      resource: {
        resourceType: "MedicationDispense", id: `${o.id}-${idx}`, status: o.status === "dispensed" ? "completed" : "in-progress",
        medicationCodeableConcept: { text: i.medicineName }, subject: { identifier: { value: o.patient.uhid } },
        authorizingPrescription: [{ identifier: { value: o.prescription.rxNo } }], quantity: { value: i.dispensedQty, unit: i.unit },
        whenHandedOver: o.dispensedAt?.toISOString(), identifier: [{ system: "urn:medoro:pharmaflow:order", value: o.orderNo }],
      },
    })),
  };
}
