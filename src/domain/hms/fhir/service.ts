import { db } from "@/server/db";
import { UserError } from "@/server/action";
import { authorizeHospitalScope, logPatientAccess, type HmsCtx } from "../context";

export function toFhirPatientResource(p: {
  id: string;
  uhid: string;
  fullName: string;
  gender: string;
  dob: Date | null;
  phone: string | null;
  email: string | null;
  abhaNumber: string | null;
  status: string;
}) {
  return {
    resourceType: "Patient",
    id: p.id,
    active: p.status === "active",
    identifier: [
      { system: "https://medoro.in/fhir/uhid", value: p.uhid },
      ...(p.abhaNumber ? [{ system: "https://healthid.ndhm.gov.in", value: p.abhaNumber }] : []),
    ],
    name: [{ text: p.fullName }],
    gender: p.gender === "male" || p.gender === "female" || p.gender === "other" ? p.gender : "unknown",
    ...(p.dob ? { birthDate: p.dob.toISOString().slice(0, 10) } : {}),
    telecom: [
      ...(p.phone ? [{ system: "phone", value: p.phone }] : []),
      ...(p.email ? [{ system: "email", value: p.email }] : []),
    ],
  };
}

/** Consent types that cover handing a patient's record to an external system. */
export const EXPORT_CONSENT_TYPES = ["data_sharing", "abdm_health_record"] as const;

/**
 * A FHIR bundle leaves the hospital's own records, so it needs an active, unexpired, unrevoked consent for data sharing
 * (or an unexpired emergency break-glass grant held by this user for this patient).
 */
async function requireExportConsent(ctx: HmsCtx, patientId: string, hospitalId: string) {
  const now = new Date();
  const consent = await db.patientConsent.findFirst({
    where: {
      tenantId: ctx.tenantId,
      patientId,
      consentType: { in: [...EXPORT_CONSENT_TYPES] },
      status: "granted",
      revokedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    select: { id: true },
  });
  if (consent) return;
  const bg = await db.breakGlassAccess.findFirst({
    where: { tenantId: ctx.tenantId, hospitalId, userId: ctx.userId, patientId, revokedAt: null, expiresAt: { gt: now } },
    select: { id: true },
  });
  if (bg) return;
  throw new UserError("Export blocked: no active data-sharing consent is recorded for this patient. Record consent first, or use an emergency break-glass grant.");
}

export async function exportPatientFhirR4Bundle(ctx: HmsCtx, patientId: string) {
  const pat = await db.patient.findFirst({
    where: { id: patientId, tenantId: ctx.tenantId },
    include: {
      encounters: {
        orderBy: { startedAt: "desc" },
        take: 15,
        include: {
          doctor: { select: { fullName: true, registrationNo: true } },
          diagnoses: true,
        },
      },
      prescriptions: {
        orderBy: { createdAt: "desc" },
        take: 15,
        include: { lines: true, doctor: { select: { fullName: true } } },
      },
      labResults: {
        where: { status: "verified" },
        orderBy: { enteredAt: "desc" },
        take: 20,
        include: {
          labOrder: { select: { orderNo: true, testCode: true, testName: true } },
          items: true,
        },
      },
    },
  });

  if (!pat) throw new UserError("Patient record not found.");
  await authorizeHospitalScope(db, ctx, {
    perm: "hms.patient.view",
    hospitalId: pat.registeredHospitalId,
    patientId: pat.id,
  });

  await requireExportConsent(ctx, pat.id, pat.registeredHospitalId);

  await logPatientAccess(db, {
    tenantId: ctx.tenantId,
    hospitalId: pat.registeredHospitalId,
    patientId: pat.id,
    userId: ctx.userId,
    userName: ctx.userName,
    accessType: "export",
    resource: "fhir_r4_bundle",
    resourceId: pat.id,
    reason: "Exported HL7 FHIR R4 patient clinical bundle",
    ip: ctx.ip ?? null,
  });

  const entries: { fullUrl: string; resource: Record<string, unknown> }[] = [
    { fullUrl: `urn:uuid:patient-${pat.id}`, resource: toFhirPatientResource(pat) },
  ];

  for (const enc of pat.encounters) {
    entries.push({
      fullUrl: `urn:uuid:encounter-${enc.id}`,
      resource: {
        resourceType: "Encounter",
        id: enc.id,
        status: enc.status === "signed" ? "finished" : "in-progress",
        class: { code: enc.encounterType === "emergency" ? "EMER" : "AMB" },
        identifier: [{ system: "https://medoro.in/fhir/encounter", value: enc.encounterNo }],
        subject: { reference: `urn:uuid:patient-${pat.id}` },
        participant: [{ individual: { display: `Dr ${enc.doctor.fullName} (${enc.doctor.registrationNo})` } }],
        period: { start: enc.startedAt.toISOString(), ...(enc.endedAt ? { end: enc.endedAt.toISOString() } : {}) },
      },
    });
    for (const d of enc.diagnoses) {
      entries.push({
        fullUrl: `urn:uuid:condition-${d.id}`,
        resource: {
          resourceType: "Condition",
          id: d.id,
          verificationStatus: { coding: [{ code: d.diagnosisType === "final" ? "confirmed" : "provisional" }] },
          code: {
            coding: d.icdCode
              ? [{ system: d.codingSystem === "SNOMED-CT" ? "http://snomed.info/sct" : "http://hl7.org/fhir/sid/icd-10", code: d.icdCode, display: d.description }]
              : [],
            text: d.description,
          },
          subject: { reference: `urn:uuid:patient-${pat.id}` },
          encounter: { reference: `urn:uuid:encounter-${enc.id}` },
        },
      });
    }
  }

  for (const rx of pat.prescriptions) {
    for (const line of rx.lines) {
      entries.push({
        fullUrl: `urn:uuid:medreq-${line.id}`,
        resource: {
          resourceType: "MedicationRequest",
          id: line.id,
          status: rx.status === "dispensed" ? "completed" : "active",
          intent: "order",
          medicationCodeableConcept: { text: line.medicineName },
          subject: { reference: `urn:uuid:patient-${pat.id}` },
          requester: { display: `Dr ${rx.doctor.fullName}` },
          dosageInstruction: [{ text: `${line.dosage} ${line.frequency} for ${line.durationDays} days` }],
        },
      });
    }
  }

  for (const res of pat.labResults) {
    const obsRefs: { reference: string }[] = [];
    for (const item of res.items) {
      const obsRef = `urn:uuid:obs-${item.id}`;
      obsRefs.push({ reference: obsRef });
      entries.push({
        fullUrl: obsRef,
        resource: {
          resourceType: "Observation",
          id: item.id,
          status: "final",
          code: { text: item.parameterName, coding: [{ system: "http://loinc.org", code: item.parameterCode, display: item.parameterName }] },
          subject: { reference: `urn:uuid:patient-${pat.id}` },
          effectiveDateTime: res.enteredAt.toISOString(),
          ...(item.valueNumeric !== null
            ? { valueQuantity: { value: item.valueNumeric, unit: item.unit ?? "" } }
            : { valueString: item.valueText ?? "" }),
        },
      });
    }
    entries.push({
      fullUrl: `urn:uuid:diagreport-${res.id}`,
      resource: {
        resourceType: "DiagnosticReport",
        id: res.id,
        status: "final",
        code: { text: res.labOrder.testName, coding: [{ code: res.labOrder.testCode, display: res.labOrder.testName }] },
        subject: { reference: `urn:uuid:patient-${pat.id}` },
        issued: (res.verifiedAt ?? res.enteredAt).toISOString(),
        result: obsRefs,
      },
    });
  }

  return {
    resourceType: "Bundle",
    type: "collection",
    timestamp: new Date().toISOString(),
    total: entries.length,
    entry: entries,
  };
}
