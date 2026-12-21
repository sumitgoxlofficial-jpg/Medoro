import { randomBytes, randomUUID } from "node:crypto";
import { it, expect } from "vitest";
import { prescriptionDraft } from "./exchange";
import { prescriptionReceiver, sealPrescription } from "./transfer";

function setup() {
  const key = randomBytes(32);
  const owner = { tenantId: "t", patientId: "p", facilityId: "h" };
  const rx = { ...owner, hospitalId: "h", id: "rx", rxNo: "R1", version: 1, source: "hms", isSigned: true,
    signedAt: new Date(), status: "signed", cancelledAt: null, supersededById: null,
    patient: { tenantId: "t", id: "p", fullName: "Patient", uhid: "U1" },
    doctor: { tenantId: "t", fullName: "Doctor", registrationNo: "R" },
    lines: [{ tenantId: "t", prescriptionId: "rx", medicineName: "Test", dosage: "one", frequency: "daily", durationDays: 1, instructions: null }] };
  const draft = prescriptionDraft(key, owner, rx);
  const id = randomUUID();
  const expiry = new Date(Date.now() + 60000);
  const receiver = prescriptionReceiver(id, draft.context, expiry);
  const packet = sealPrescription(draft, id, receiver.keyMaterial, expiry);
  return { draft, id, expiry, receiver, packet };
}

it("uses fresh HIP material and accepts exactly one matching prescription", () => {
  const { draft, id, expiry, receiver, packet } = setup();
  const again = sealPrescription(draft, id, receiver.keyMaterial, expiry);
  expect(again.keyMaterial.nonce).not.toBe(packet.keyMaterial.nonce);
  expect(again.keyMaterial.dhPublicKey.keyValue).not.toBe(packet.keyMaterial.dhPublicKey.keyValue);
  expect(JSON.stringify(packet)).not.toContain("MedicationRequest");
  expect(receiver.receive(packet)).toEqual(draft.bundle);
  expect(() => receiver.receive(packet)).toThrow();
  expect(() => receiver.receive(again)).toThrow();
});

it("rejects misrouted, altered, expired and malformed packets before accepting the original", () => {
  const { packet, receiver, draft, expiry, id } = setup();
  const [entry] = packet.entries;
  const damaged = Buffer.from(entry.content, "base64");
  damaged[0] ^= 1;
  const peer = packet.keyMaterial;
  const expired = { ...peer, dhPublicKey: { ...peer.dhPublicKey, expiry: new Date(0).toISOString() } };
  for (const change of [
    { transactionId: randomUUID() }, { pageCount: 2 }, { entries: [entry,entry] },
    { entries: [{ ...entry, careContextReference: "wrong" }] },
    { entries: [{ ...entry, checksum: "0".repeat(32) }] },
    { entries: [{ ...entry, content: damaged.toString("base64") }] },
    { keyMaterial: expired }, { keyMaterial: { ...peer, nonce: receiver.keyMaterial.nonce } },
    { keyMaterial: { ...peer, dhPublicKey: { ...peer.dhPublicKey, keyValue: Buffer.alloc(93).toString("base64") } } },
  ]) expect(() => receiver.receive({ ...packet, ...change })).toThrow();
  expect(() => sealPrescription(draft, id, expired, expiry)).toThrow();
  expect(() => prescriptionReceiver(id, draft.context, new Date(0))).toThrow();
  expect(() => prescriptionReceiver(id, draft.context, expiry).receive(packet)).toThrow();
  expect(receiver.receive(packet)).toEqual(draft.bundle);
});

it("checks the document context even when the outer routing fields match", () => {
  const { packet, id, expiry, draft } = setup();
  const other = prescriptionReceiver(id, "other", expiry);
  const altered = sealPrescription(draft, id, other.keyMaterial, expiry);
  altered.entries[0].careContextReference = "other";
  expect(() => other.receive(altered)).toThrow("Unexpected document");
  expect(packet.entries[0].careContextReference).toBe(draft.context);
});
