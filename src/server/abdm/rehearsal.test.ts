import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { readDocument } from "./documents";
import { sessionToken } from "./session";
import { previewPrescription } from "./preview";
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
  const corrupt = Buffer.from(packet.content);
  corrupt[0] ^= 1;
  expect(() => channel.view(actor, { ...packet, content: corrupt })).toThrow();
  expect(() => channel.view(actor, { ...packet, transactionId: "other" })).toThrow();
  expect(channel.view(actor, packet).kind).toBe("Prescription");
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
  expect(previewPrescription(ctx).title).not.toEqual(previewPrescription(ctx).title);
  expect(() => previewPrescription({ ...ctx, hmsPerms: new Set() })).toThrow();
  expect(() => previewPrescription({ ...ctx, readOnly: true })).toThrow();
  vi.stubEnv("ABDM_ENVIRONMENT","production");
  expect(() => previewPrescription(ctx)).toThrow();
});
