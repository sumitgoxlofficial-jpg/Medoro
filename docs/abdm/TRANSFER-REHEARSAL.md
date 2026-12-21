# M2 and M3 transfer rehearsal · 21 December 2026

## Scope

One fixed synthetic HMS prescription built from a simulated signed record, one transaction and one page. This server-only module has no HTTP route, signing authority, persistent keys or clinical authorization. Pharmacy participation and supported health information types remain subject to portal confirmation. Do not use the rehearsal as an authorization decision.

## Evidence

- Live ABDM catalogue 2026.09.16. Consulted shared.concept.fidelius-ecdh-interop, m2_post_v3_hip_health_information_request, m3_post_data_flow_v3_health_information_request and m2_post_health_information_transfer. The live validate_request tool returned valid with zero errors for a generated encrypted transfer. No patient or private key material was submitted.
- Independent local interoperability check. A separate Bouncy Castle 1.83 Curve25519 peer with Python cryptography HKDF-SHA256 and AESGCM decrypted the Node output, matched the wire checksum and parsed the synthetic FHIR document. In reverse, Node recovered the original document. Both directions passed with named and explicit curve parameters. This is an engineering check, not an independent audit.
- Run pnpm exec vitest run src/server/abdm/transfer.test.ts to repeat the Node checks. The wider isolated suite passed 57 tests across 12 files. Targeted TypeScript and ESLint passed.
- The receiver rejects mismatched transaction and context, wrong key, expired material, altered ciphertext, incorrect checksum, unsupported batches and repeated consumption. A new ephemeral sender is used for each document. The wire checksum is precomputed for this public fixture only. SHA-256 pins the exact allowed document. Arbitrary documents are rejected. Integrity relies on the GCM tag.

## Release conditions

Confirm the page convention, checksum format, signature requirements and key encodings with an authorized peer. The local fixture assumes zero-based pages and hexadecimal checksum. Review the codec independently before clinical use. Verify FHIR profiles independently of structural checks. Require trusted callback authentication, validated consent signatures and live scope and revocation checks before any transfer or display. Bind transaction metadata via the authenticated workflow. Enforce destination restrictions, durable idempotency, key expiry and erasure. Demonstrate gateway acknowledgements and final status notifications in the approved sandbox.

For the demonstration record masked transaction references, UTC times, build identifiers, consent outcome, transfer count, integrity result and final acknowledgement. Do not retain keys, payloads, tokens or patient information in the run log. Obtain separate functional and security assessments before submitting the exit application.
