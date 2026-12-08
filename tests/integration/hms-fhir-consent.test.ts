import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { toHmsCtx, type HmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { registerPatient, grantPatientConsent, revokePatientConsent } from "@/domain/hms/patient/service";
import { exportPatientFhirR4Bundle } from "@/domain/hms/fhir/service";
import { hit, RULES } from "@/server/ratelimit";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

describe("FHIR export consent gate (audit S-10) and PHI API throttle (audit S-07)", () => {
  let owner: HmsCtx;
  let hospitalId: string;
  let patientId: string;

  beforeAll(async () => {
    await resetDb();
    await makePharmacy();
    owner = toHmsCtx(await ctxFor("Owner"));
    hospitalId = (await bootstrapHospitalOrg(owner, { orgCode: "FHR", orgName: "Fhir Org", firstHospital: { code: "F1", name: "F One", bedCapacity: 5 } })).hospital.id;
    patientId = (await registerPatient(owner, { hospitalId, firstName: "Meera", lastName: "Nair", phone: "9810000001", gender: "female" })).id;
  });

  it("blocks export with no consent, allows it with data-sharing consent, blocks again after revocation", async () => {
    await expect(exportPatientFhirR4Bundle(owner, patientId)).rejects.toThrow(/no active data-sharing consent/i);

    // A treatment consent is not consent to share the record externally.
    await grantPatientConsent(owner, { patientId, hospitalId, consentType: "general_treatment", grantedByName: "Meera Nair", purpose: "Treatment" });
    await expect(exportPatientFhirR4Bundle(owner, patientId)).rejects.toThrow(/no active data-sharing consent/i);

    const c = await grantPatientConsent(owner, { patientId, hospitalId, consentType: "data_sharing", grantedByName: "Meera Nair", purpose: "Share with referral hospital" });
    const bundle = (await exportPatientFhirR4Bundle(owner, patientId)) as { resourceType: string };
    expect(bundle.resourceType).toBe("Bundle");

    await revokePatientConsent(owner, { consentId: c.id, hospitalId, revokedReason: "Patient withdrew consent" });
    await expect(exportPatientFhirR4Bundle(owner, patientId)).rejects.toThrow(/no active data-sharing consent/i);
  });

  it("an expired consent does not count", async () => {
    await db.patientConsent.updateMany({ where: { patientId, consentType: "general_treatment" }, data: { status: "revoked" } });
    const c = await grantPatientConsent(owner, { patientId, hospitalId, consentType: "abdm_health_record", grantedByName: "Meera Nair", purpose: "ABDM link" });
    await db.patientConsent.update({ where: { id: c.id }, data: { expiresAt: new Date(Date.now() - 3600_000) } });
    await expect(exportPatientFhirR4Bundle(owner, patientId)).rejects.toThrow(/no active data-sharing consent/i);
  });

  it("the per-user clinical API bucket blocks the request after its limit and is scoped per user", async () => {
    const limit = RULES.hmsExport.limit;
    let last = await hit("hmsExport", "t:userA");
    for (let n = 1; n < limit; n++) last = await hit("hmsExport", "t:userA");
    expect(last.ok).toBe(true);
    expect((await hit("hmsExport", "t:userA")).ok).toBe(false);
    expect((await hit("hmsExport", "t:userB")).ok).toBe(true);
  });
});
