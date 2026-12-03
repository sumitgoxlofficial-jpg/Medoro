import { createHash } from "node:crypto";

/**
 * Medoro HMS Hybrid Cloud-Sync Worker (runs on On-Premise Hospital Server LAN).
 * Computes SHA-256 payload digests and pushes delta batches to Cloud Management Hub.
 */
export function buildSignedDeltaBatch(nodeCode, fromCursorSeq, toCursorSeq, records) {
  const payloadSha256 = createHash("sha256").update(JSON.stringify(records)).digest("hex");
  return {
    kind: "push",
    nodeCode,
    fromCursorSeq,
    toCursorSeq,
    conflictPolicy: "clinical_append_only",
    payloadSha256,
    records,
  };
}
