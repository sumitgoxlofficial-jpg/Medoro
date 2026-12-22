import "server-only";
import { createCipheriv, createDecipheriv, createHash, createPublicKey, diffieHellman,
  generateKeyPairSync, hkdfSync, randomBytes } from "node:crypto";
import { z } from "zod";
import sample from "./synthetic-prescription.json";

// Isolated one-document rehearsal. Never attach this codec to a public route
// without verified grants, authenticated peers and durable transaction checks.
const parameters = "Curve25519/32byte random key";
const material = z.object({
  cryptoAlg: z.literal("ECDH"), curve: z.literal("Curve25519"),
  dhPublicKey: z.object({ expiry: z.iso.datetime({ offset: true }), parameters: z.literal(parameters),
    keyValue: z.string().max(2048).pipe(z.base64()) }),
  nonce: z.string().length(44).pipe(z.base64()),
});
const envelope = (checksum: z.ZodString) => z.object({
  transactionId: z.string().min(1), pageNumber: z.literal(0), pageCount: z.literal(1), keyMaterial: material,
  entries: z.tuple([z.object({ content: z.string().max(4_000_024).pipe(z.base64()),
    media: z.literal("application/fhir+json"), checksum,
    careContextReference: z.string().min(1) })]),
});

const push = envelope(z.string().regex(/^[a-f0-9]{32}$/i));
// Intentionally incompatible with the legacy network checksum. Never forward
// a local viewer packet to a data push URL.
export const localEnvelope = envelope(z.string().regex(/^[a-f0-9]{64}$/));

// Encoding rules from shared.concept.fidelius-ecdh-interop. All scalar
// multiplication is native X25519. Point expansion uses only public data.
const p = 2n ** 255n - 19n;
const shift = (486662n + p) / 3n;
const spki = Buffer.from("305b301506072a8648ce3d0201060a2b06010401975501050103420004","hex");
const integer = (v: Buffer) => BigInt("0x" + v.toString("hex"));
const bytes = (n: bigint) => Buffer.from(n.toString(16).padStart(64,"0"), "hex");
const rhs = (u: bigint) => (u ** 3n + 486662n * u ** 2n + u) % p;
function power(x: bigint, exponent: bigint) {
  let r = 1n;
  for (; exponent; exponent >>= 1n) {
    if (exponent & 1n) r = r * x % p;
    x = x * x % p;
  }
  return r;
}
function encodePoint(u: bigint) {
  const square = rhs(u);
  let y = power(square, (p + 3n) / 8n);
  if (y * y % p !== square) y = y * power(2n, (p - 1n) / 4n) % p;
  if (y * y % p !== square) throw Error("Invalid public point");
  return Buffer.concat([spki, bytes((u + shift) % p), bytes(y)]).toString("base64");
}
function peerKey(encoded: string) {
  const der = Buffer.from(encoded, "base64");
  const point = der.subarray(-65);
  const named = der.length === 93 && der.subarray(0,spki.length).equals(spki);
  const explicit = der.length > 93 && der[0] === 0x30 && der.includes(spki.subarray(4,13))
    && der.subarray(-68,-65).equals(Buffer.from([3,66,0]));
  if ((!named && !explicit) || point[0] !== 4) throw Error("Invalid public key");
  const x = integer(point.subarray(1,33)), y = integer(point.subarray(33));
  const u = (x + p - shift) % p;
  if (x >= p || y >= p || rhs(u) !== y * y % p) throw Error("Invalid public point");
  return createPublicKey({ format: "jwk", key: { kty: "OKP", crv: "X25519", x: bytes(u).reverse().toString("base64url") } });
}

export function ephemeral(expiry: Date) {
  if (!(expiry.getTime() > Date.now())) throw Error("Expired transfer");
  const pair = generateKeyPairSync("x25519");
  const u = integer(Buffer.from(pair.publicKey.export({ format: "jwk" }).x!, "base64url").reverse());
  const nonce = randomBytes(32);
  const keyMaterial = material.parse({ cryptoAlg: "ECDH", curve: "Curve25519", nonce: nonce.toString("base64"),
    dhPublicKey: { expiry: expiry.toISOString(), parameters, keyValue: encodePoint(u) } });
  const deadline = expiry.getTime();
  function derive(input: unknown) {
    const peer = material.parse(input);
    if (Date.now() >= Math.min(deadline, Date.parse(peer.dhPublicKey.expiry))) throw Error("Expired transfer");
    const mixed = Buffer.from(peer.nonce, "base64");
    if (mixed.length !== 32 || nonce.equals(mixed)) throw Error("Invalid nonce");
    for (let i = 0; i < 32; i++) mixed[i] ^= nonce[i];
    const raw = diffieHellman({ privateKey: pair.privateKey, publicKey: peerKey(peer.dhPublicKey.keyValue) });
    const secret = bytes((integer(raw.reverse()) + shift) % p);
    raw.fill(0);
    try {
      return { key: Buffer.from(hkdfSync("sha256", secret, mixed.subarray(0,20), Buffer.alloc(0), 32)), iv: mixed.subarray(20) };
    } finally { secret.fill(0); }
  }
  return { keyMaterial, derive };
}

// Fixed public interoperability vector, independent of the dynamic sandbox viewer.
const wireChecksum = "65b8daf485ca43bd6114cd50580777ec";
const digest = "bb2e083783a4c5a1807d766d05dfb279115e8f03505980c1a88c889920743a75";
function requireSample(v: Buffer) {
  if (createHash("sha256").update(v).digest("hex") !== digest) throw Error("Unknown document");
}
export const exampleContext = sample.identifier.value.split("-")[0];
export function sealExample(transactionId: string, recipient: unknown, expiry: Date) {
  const sender = ephemeral(expiry);
  const { key, iv } = sender.derive(recipient);
  try {
    const plain = Buffer.from(JSON.stringify(sample));
    requireSample(plain);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const content = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]).toString("base64");
    return push.parse({ transactionId, pageNumber: 0, pageCount: 1, keyMaterial: sender.keyMaterial,
      entries: [{ careContextReference: exampleContext, media: "application/fhir+json", checksum: wireChecksum, content }] });
  } finally { key.fill(0); }
}

export function prescriptionReceiver(transactionId: string, context: string, expiry: Date) {
  const receiver = ephemeral(expiry);
  let consumed = false;
  return { keyMaterial: receiver.keyMaterial, receive(input: unknown): unknown {
    const packet = push.parse(input);
    const [entry] = packet.entries;
    if (consumed || transactionId !== packet.transactionId || entry.careContextReference !== context)
      throw Error("Unexpected transfer");
    const data = Buffer.from(entry.content,"base64");
    if (data.length <= 16) throw Error("Missing ciphertext");
    const { key, iv } = receiver.derive(packet.keyMaterial);
    try {
      const cipher = createDecipheriv("aes-256-gcm", key, iv);
      cipher.setAuthTag(data.subarray(-16));
      const plain = Buffer.concat([cipher.update(data.subarray(0,-16)), cipher.final()]);
      requireSample(plain);
      if (wireChecksum !== entry.checksum.toLowerCase()) throw Error("Checksum mismatch");
      const result: unknown = JSON.parse(plain.toString("utf8"));
      const bundle = z.object({ resourceType: z.literal("Bundle"), type: z.literal("document"),
        identifier: z.object({ system: z.literal("https://medoro.in/fhir/prescription"), value: z.string() }),
        entry: z.array(z.object({ resource: z.object({ resourceType: z.string() }) })).min(1)
      }).parse(result);
      if (!bundle.identifier.value.startsWith(context + "-") ||
          bundle.entry[0].resource.resourceType !== "Composition" ||
          !bundle.entry.some(e => e.resource.resourceType === "MedicationRequest")) throw Error("Unexpected document");
      consumed = true;
      return result;
    } finally { key.fill(0); }
  } };
}
