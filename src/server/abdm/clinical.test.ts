import { afterEach, expect, it, vi } from "vitest";
import type { HmsCtx } from "@/domain/hms/context";
import { clinicalDraft } from "./clinical";
import { exampleClinical, previewRecord } from "./preview";

const actor = { tenantId: "demo", facilityId: "test", patientId: "example", hiu: "demo", clinician: "doctor" };
const ctx: HmsCtx = { tenantId: "demo", tenantName: "Test", userId: "doctor", userName: "Test",
  role: "Doctor", realRole: "Doctor", hmsPerms: new Set(["hms.patient.view","hms.ehr.sign"]) };
afterEach(() => { vi.unstubAllEnvs(); });

it.each([
  ["OPConsultation","Test outpatient assessment"], ["DischargeSummary","Test discharge note"],
  ["ImmunizationRecord","COVID-19 antigen vaccine"], ["Invoice","125.5 INR"],
  ["WellnessRecord","16 breaths/minute"], ["HealthDocumentRecord","Test document"],
] as const)("round trips %s under a scoped local grant", (kind, expected) => {
  vi.stubEnv("ABDM_ENVIRONMENT","sandbox").stubEnv("ABDM_SANDBOX_SERVICE","true");
  const result = previewRecord(ctx, kind);
  expect(result.kind).toBe(kind);
  expect(JSON.stringify(result.lines)).toContain(expected);
  expect(JSON.stringify(result)).not.toContain("attachment");
  expect(() => previewRecord({ ...ctx, readOnly: true }, kind)).toThrow();
  vi.stubEnv("ABDM_ENVIRONMENT","production");
  expect(() => previewRecord(ctx, kind)).toThrow();
});

it("binds drafts to a final release and reconciles paise totals", () => {
  const input = exampleClinical(actor,"Invoice");
  const draft = (change: object) => clinicalDraft(Buffer.alloc(32), actor, { ...input, ...change });
  expect(draft({}).context).toBe(draft({ version: 2 }).context);
  for (const change of [{ patientId: "other" }, { tenantId: "other" }, { facilityId: "other" },
    { status: "draft" }, { issued: new Date(Date.now()+60000) }, { event: { ...input.event, totalPaise: 1 } },
    { event: { kind: "WellnessRecord", measured: new Date(Date.now()+60000), breathsPerMinute: 12 } }])
    expect(() => draft(change)).toThrow();
});

it("identifies the pharmacy issuer and separates tax from the net amount", () => {
  const input = exampleClinical(actor, "Invoice");
  const draft = (cgst: number) => clinicalDraft(Buffer.alloc(32), actor, { ...input,
    event: { kind: "Invoice", totalPaise: 46400, medicines: [{ name: "Test", totalPaise: 46400, cgst, sgst: 2486 }] } });
  const { entry } = draft(2485).bundle;
  expect(entry[2].resource).toMatchObject({ resourceType: "Organization", name: "Test pharmacy" });
  expect(entry[3].resource).toMatchObject({ resourceType: "Invoice", totalNet: { value: 414.29 }, totalGross: { value: 464 },
    lineItem: [{ priceComponent: [{ amount: { value: 414.29 } }, { amount: { value: 24.85 } }, { amount: { value: 24.86 } }] }] });
  expect(() => draft(46400)).toThrow();
});
