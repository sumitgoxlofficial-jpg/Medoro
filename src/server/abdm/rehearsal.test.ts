import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { readDocument } from "./documents";
import { sessionToken } from "./session";
import { labDraft } from "./exchange";
import { exampleLab, previewRecord } from "./preview";
import { localManifest, openRehearsal } from "./rehearsal";
import type { HmsCtx } from "@/domain/hms/context";
import sample from "./synthetic-prescription.json";

afterEach(() => { vi.unstubAllEnvs(); });
const actor = { tenantId: "tenant", facilityId: "facility", patientId: "p", clinician: "c", hiu: "h" };
const pair = generateKeyPairSync("ed25519");
function open() {
  vi.stubEnv("ABDM_ENVIRONMENT", "sandbox").stubEnv("ABDM_SANDBOX_SERVICE","true");
  const bytes = localManifest(actor, "Prescription", sample, "context");
  const signature = sign(null, bytes, pair.privateKey);
  let revoked = false;
  return { bytes, signature, channel: openRehearsal(bytes, signature, pair.publicKey, actor, () => !revoked),
    revoke() { revoked = true; } };
}

it("honours reported gateway expiry including time in transit", () => {
  const s = { accessToken: "fake", expiresIn: 1 };
  expect(sessionToken(s, Date.now())()).toBe("fake");
  expect(() => sessionToken(s, Date.now() - 1001)()).toThrow();
  expect(() => sessionToken({ accessToken: "fake" }, Date.now())).toThrow();
});

it("binds each document to a signed actor and prevents replay", () => {
  const { bytes, signature, channel } = open();
  const bad = Buffer.from(bytes);
  bad[0] ^= 1;
  expect(() => openRehearsal(bad,signature,pair.publicKey,actor,()=>true)).toThrow();
  expect(() => channel.send({ ...sample, type: "searchset" })).toThrow();
  const packet = channel.send(sample);
  expect(() => channel.send(sample)).toThrow();
  for (const k of Object.keys(actor)) expect(() => channel.view({ ...actor, [k]: "other" }, packet)).toThrow();
  const [entry] = packet.entries;
  expect(entry.checksum).toBe("bb2e083783a4c5a1807d766d05dfb279115e8f03505980c1a88c889920743a75");
  const corrupt = Buffer.from(entry.content, "base64");
  corrupt[0] ^= 1;
  for (const patch of [{ content: corrupt.toString("base64") }, { checksum: "0".repeat(64) }, { checksum: "0".repeat(32) }, { careContextReference: "other" }])
    expect(() => channel.view(actor, { ...packet, entries: [{ ...entry, ...patch }] })).toThrow();
  expect(() => channel.view(actor, { ...packet, pageCount: 2 })).toThrow();
  expect(() => channel.view(actor, { ...packet, transactionId: "other" })).toThrow();
  expect(channel.view(actor, JSON.parse(JSON.stringify(packet))).kind).toBe("Prescription");
  expect(() => channel.view(actor,packet)).toThrow();
});

it("rechecks revocation at both boundaries", () => {
  const first = open();
  first.revoke();
  expect(() => first.channel.send(sample)).toThrow();
  const second = open();
  const packet = second.channel.send(sample);
  second.revoke();
  expect(() => second.channel.view(actor,packet)).toThrow();
});

it("rejects a mismatched record type and ambiguous patient identity", () => {
  expect(() => readDocument(sample,"Invoice")).toThrow();
  expect(() => readDocument({ ...sample, entry: [...sample.entry, sample.entry[1]] },"Prescription")).toThrow();
});

it("restricts dynamic previews to authorized sandbox clinicians", () => {
  const ctx: HmsCtx = { tenantId: "t", tenantName: "test", userId: "u", userName: "Test",
    role: "Doctor", realRole: "Doctor", hmsPerms: new Set(["hms.patient.view","hms.ehr.sign"]) };
  vi.stubEnv("ABDM_ENVIRONMENT","sandbox").stubEnv("ABDM_SANDBOX_SERVICE","true");
  const lab = previewRecord(ctx, "DiagnosticReport");
  expect(lab.lines.filter(x => x.kind === "Observation").map(x => x.detail)).toEqual(["156 mg/dL", "105 mg/dL"]);
  expect(previewRecord(ctx).title).not.toEqual(previewRecord(ctx).title);
  expect(() => previewRecord({ ...ctx, hmsPerms: new Set() })).toThrow();
  expect(() => previewRecord({ ...ctx, readOnly: true })).toThrow();
  vi.stubEnv("ABDM_ENVIRONMENT","production");
  expect(() => previewRecord(ctx)).toThrow();
});

it("limits summaries to authored entries and checks patient references", () => {
  const extra = { fullUrl: "urn:uuid:extra", resource: { resourceType: "Observation", code: { text: "Unlisted" } } };
  const bundle = { ...sample, entry: [...sample.entry, extra] };
  expect(readDocument(bundle, "Prescription").lines).toEqual(readDocument(sample, "Prescription").lines);
  for (const field of ["patient", "subject", "beneficiary"]) {
    const other = { ...extra, resource: { ...extra.resource, [field]: { reference: "other" } } };
    expect(() => readDocument({ ...sample, entry: [...sample.entry, other] }, "Prescription")).toThrow("Conflicting subject");
  }
});

it("follows nested diagnostic results once and rejects missing or wrong target types", () => {
  const [first, patient, author, medication] = sample.entry;
  const subject = { reference: patient.fullUrl };
  const result = { fullUrl: "urn:uuid:result", resource: { resourceType: "Observation", subject,
    code: { text: "Example" }, valueQuantity: { value: 4, unit: "mmol/L" } } };
  function document(reference: string) {
    const report = { fullUrl: "urn:uuid:report", resource: { resourceType: "DiagnosticReport", subject, result: [{ reference }] } };
    const section = [{ section: [{ entry: [medication, report, result].map(r => ({ reference: r.fullUrl })) }] }];
    return { ...sample, entry: [{ ...first, resource: { ...first.resource, section } }, patient, author, medication, report, result] };
  }
  const lines = readDocument(document(result.fullUrl), "Prescription").lines;
  expect(lines.filter(l => l.kind === "Observation")).toEqual([{ kind: "Observation", label: "Example", detail: "4 mmol/L" }]);
  for (const ref of ["missing", patient.fullUrl, medication.fullUrl])
    expect(() => readDocument(document(ref), "Prescription")).toThrow("Invalid clinical reference");
});

it("rejects a medication with no patient binding", () => {
  const [first, patient, author, medication] = sample.entry;
  const unbound = { ...medication, resource: { ...medication.resource, subject: undefined } };
  expect(() => readDocument({ ...sample, entry: [first, patient, author, unbound] }, "Prescription"))
    .toThrow("Missing patient reference");
});

it("checks release integrity, scope, QC and coding before generating a diagnostic report", () => {
  const { source, mapping } = exampleLab(actor);
  const draft = (change: object) => labDraft(Buffer.alloc(32), actor, { ...source, ...change }, mapping);
  const report = draft({});
  expect(report.context).toBe(draft({}).context);
  expect(report.bundle.meta.versionId).toBe("1");
  for (const change of [{ status: "draft" }, { qcPassed: false }, { patientId: "wrong" }, { hospitalId: "wrong" },
    { tenantId: "wrong" }, { version: 2 }, { verifierRegistration: "" }, { observedAt: new Date(Date.now() + 60000) }, { releasedAt: null }, { reportHash: "a".repeat(64) },
    { labOrder: { ...source.labOrder, patientId: "wrong" } }]) expect(() => draft(change)).toThrow();
  for (const change of [{ valueNumeric: 0 }, { valueText: "99" }, { unit: "mmol/L" }, { flag: "high" },
    { resultVersionId: "other" }, { tenantId: "wrong" }])
    expect(() => draft({ items: [{ ...source.items[0], ...change }, source.items[1]] })).toThrow();
  mapping.tests.clear();
  expect(() => draft({})).toThrow();
});

it("round-trips a fresh diagnostic report through the single-page envelope", () => {
  vi.stubEnv("ABDM_ENVIRONMENT", "sandbox").stubEnv("ABDM_SANDBOX_SERVICE", "true");
  const { source, mapping } = exampleLab(actor);
  const { bundle, context } = labDraft(Buffer.alloc(32), actor, source, mapping);
  const bytes = localManifest(actor, "DiagnosticReport", bundle, context);
  const openChannel = () => openRehearsal(bytes, sign(null, bytes, pair.privateKey), pair.publicKey, actor, () => true);
  const channel = openChannel();
  const packet = channel.send(bundle);
  expect(packet.entries[0].careContextReference).toBe(context);
  expect(JSON.stringify(packet)).not.toContain("DiagnosticReport");
  const other = openChannel();
  const different = other.send(bundle);
  expect(different.entries[0].content).not.toBe(packet.entries[0].content);
  expect(() => channel.view(actor, different)).toThrow();
  expect(channel.view(actor, JSON.parse(JSON.stringify(packet))).kind).toBe("DiagnosticReport");
});
