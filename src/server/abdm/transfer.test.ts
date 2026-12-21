import { randomUUID } from "node:crypto";
import { it, expect } from "vitest";
import sample from "./synthetic-prescription.json";
import { prescriptionReceiver, sealExample, exampleContext } from "./transfer";

function setup() {
  const id = randomUUID();
  const expiry = new Date(Date.now() + 60000);
  const receiver = prescriptionReceiver(id, exampleContext, expiry);
  const packet = sealExample(id, receiver.keyMaterial, expiry);
  return { id, expiry, receiver, packet };
}

it("uses fresh HIP material and accepts exactly one matching prescription", () => {
  const { id, expiry, receiver, packet } = setup();
  const again = sealExample(id, receiver.keyMaterial, expiry);
  expect(again.keyMaterial.nonce).not.toBe(packet.keyMaterial.nonce);
  expect(again.keyMaterial.dhPublicKey.keyValue).not.toBe(packet.keyMaterial.dhPublicKey.keyValue);
  expect(JSON.stringify(packet)).not.toContain("MedicationRequest");
  expect(receiver.receive(packet)).toEqual(sample);
  expect(() => receiver.receive(packet)).toThrow();
  expect(() => receiver.receive(again)).toThrow();
});

it("rejects misrouted, altered, expired and malformed packets before accepting the original", () => {
  const { packet, receiver, expiry, id } = setup();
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
  expect(() => sealExample(id, expired, expiry)).toThrow();
  expect(() => prescriptionReceiver(id, exampleContext, new Date(0))).toThrow();
  expect(() => prescriptionReceiver(id, exampleContext, expiry).receive(packet)).toThrow();
  expect(receiver.receive(packet)).toEqual(sample);
});

it("checks the document context even when the outer routing fields match", () => {
  const { packet, id, expiry } = setup();
  const other = prescriptionReceiver(id, "other", expiry);
  const altered = sealExample(id, other.keyMaterial, expiry);
  altered.entries[0].careContextReference = "other";
  expect(() => other.receive(altered)).toThrow("Unexpected document");
  expect(packet.entries[0].careContextReference).toBe(exampleContext);
});
