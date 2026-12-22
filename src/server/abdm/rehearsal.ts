import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomUUID, verify, type KeyObject } from "node:crypto";
import { z } from "zod";
import { ephemeral, push } from "./transfer";
import { documentProfiles, readDocument } from "./documents";
import { permitsView } from "./exchange";

// Local detached signature over an exact, synthetic authorization. This is
// separate from the CM signature and cannot authorize a gateway call.
const id = z.string().min(1).max(256);
const manifest = z.object({
  domain: z.literal("medoro-local-rehearsal-v1"), transactionId: z.uuid(), clinician: id,
  subject: id, digest: z.string().regex(/^[a-f0-9]{64}$/),
  record: z.object({ product: z.enum(["hospital","pharmacy"]), tenantId: id, facilityId: id, patientId: id,
    hip: id, hiu: id, purpose: id, careContext: id, hiType: z.enum(Object.keys(documentProfiles) as (keyof typeof documentProfiles)[]),
    occurredAt: z.iso.datetime({ offset: true }) }),
  grant: z.object({ artefactId: id, expiresAt: z.iso.datetime({ offset: true }), eraseAt: z.iso.datetime({ offset: true }) }).passthrough(),
});
export type Actor = { product?: "hospital" | "pharmacy"; tenantId: string; facilityId: string; clinician: string; patientId: string; hiu: string };
const hash = (v: Buffer) => createHash("sha256").update(v).digest("hex");
export function localManifest(actor: Actor, kind: keyof typeof documentProfiles, document: unknown, context: string) {
  const summary = readDocument(document, kind);
  const now = Date.now();
  const record = { product: actor.product ?? "hospital", tenantId: actor.tenantId, facilityId: actor.facilityId,
    patientId: actor.patientId, hip: "synthetic-provider", hiu: actor.hiu, purpose: "CAREMGT",
    careContext: context, hiType: kind, occurredAt: summary.date };
  const expiry = new Date(now + 60000).toISOString();
  return Buffer.from(JSON.stringify({ domain: "medoro-local-rehearsal-v1", transactionId: randomUUID(),
    clinician: actor.clinician, subject: summary.subject, digest: hash(Buffer.from(JSON.stringify(document))), record,
    grant: { ...record, artefactId: randomUUID(), status: "GRANTED", revokedAt: null, accessMode: "VIEW",
      from: summary.date, to: summary.date, validFrom: new Date(now).toISOString(), expiresAt: expiry,
      eraseAt: expiry, careContexts: [context], hiTypes: [kind] } }));
}

// In-process HIP/HIU test transport. No client-provided key, URL or grant.
export function openRehearsal(bytes: Buffer, signature: Buffer, trustedKey: KeyObject, actor: Actor,
  current: (artefactId: string) => boolean) {
  if (process.env.ABDM_ENVIRONMENT !== "sandbox" || process.env.ABDM_SANDBOX_SERVICE !== "true" ||
      bytes.length > 16384 || trustedKey.type !== "public" || trustedKey.asymmetricKeyType !== "ed25519" ||
      !verify(null, bytes, trustedKey, signature)) throw Error("Untrusted rehearsal");
  const m = manifest.parse(JSON.parse(bytes.toString("utf8")));
  function check(who: Actor) {
    const r = m.record;
    if ((who.product ?? "hospital") !== r.product || who.clinician !== m.clinician || who.tenantId !== r.tenantId || who.patientId !== r.patientId ||
        who.facilityId !== r.facilityId || who.hiu !== r.hiu || !current(m.grant.artefactId) ||
        !permitsView(m.grant, r)) throw Error("Access denied");
  }
  check(actor);
  const expiry = new Date(Math.min(Date.parse(m.grant.expiresAt), Date.parse(m.grant.eraseAt)));
  const recipient = ephemeral(expiry);
  // M2 specifies the plaintext MD5 field for interoperability only. Never use
  // it to authorize or authenticate a document. The signed digest is SHA-256.
  const checksum = (raw: Buffer) => createHash("md5").update(raw).digest("hex");
  const packetHash = (packet: unknown) => hash(Buffer.from(JSON.stringify(packet)));
  let dispatched: string | undefined;
  let consumed = false;
  return {
    send(document: unknown) {
      check(actor);
      const raw = Buffer.from(JSON.stringify(document));
      if (dispatched || raw.length > 3_000_000 || hash(raw) !== m.digest) throw Error("Unexpected document");
      const summary = readDocument(document, m.record.hiType);
      if (summary.subject !== m.subject || summary.date !== m.record.occurredAt) throw Error("Wrong subject or time");
      const sender = ephemeral(expiry);
      const { key, iv } = sender.derive(recipient.keyMaterial);
      try {
        const cipher = createCipheriv("aes-256-gcm", key, iv);
        const content = Buffer.concat([cipher.update(raw), cipher.final(), cipher.getAuthTag()]);
        const packet = push.parse({ transactionId: m.transactionId, pageNumber: 0, pageCount: 1,
          keyMaterial: sender.keyMaterial, entries: [{ careContextReference: m.record.careContext,
            media: "application/fhir+json", checksum: checksum(raw), content: content.toString("base64") }] });
        dispatched = packetHash(packet);
        return packet;
      } finally { key.fill(0); raw.fill(0); }
    },
    view(who: Actor, input: unknown) {
      check(who);
      if (!dispatched || consumed) throw Error("Unexpected transfer");
      const packet = push.parse(input);
      const [entry] = packet.entries;
      if (packet.transactionId !== m.transactionId || entry.careContextReference !== m.record.careContext ||
          packetHash(packet) !== dispatched) throw Error("Unexpected transfer");
      const content = Buffer.from(entry.content, "base64");
      if (content.length <= 16 || content.length > 3_000_016) throw Error("Unexpected size");
      const { key, iv } = recipient.derive(packet.keyMaterial);
      try {
        const cipher = createDecipheriv("aes-256-gcm", key, iv);
        cipher.setAuthTag(content.subarray(-16));
        const raw = Buffer.concat([cipher.update(content.subarray(0,-16)), cipher.final()]);
        try {
          if (hash(raw) !== m.digest || checksum(raw) !== entry.checksum) throw Error("Document mismatch");
          const summary = readDocument(JSON.parse(raw.toString("utf8")), m.record.hiType);
          check(who);
          consumed = true;
          return summary;
        } finally { raw.fill(0); }
      } finally { key.fill(0); }
    },
  };
}
