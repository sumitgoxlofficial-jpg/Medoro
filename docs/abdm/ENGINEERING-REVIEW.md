# MEDORO sandbox engineering review

## Verification scope

- Targeted Vitest suite covered 63 tests including callback concurrency, replay, expired sessions and authorization. Scan delivery uses a database lease. A repeat request can retry after failure. The lease requires the included migration.
- The counter QR and queue require an isolated sandbox and configured test identity. Check a real sandbox wallet against each counter, verify the acknowledgement in the wallet and reconcile one registration per token. Unknown identities cannot create patients.
- Local encrypted round trips used ABDM examples for Prescription, DiagnosticReport, DischargeSummary, HealthDocumentRecord, ImmunizationRecord, Invoice, OPConsultation and WellnessRecord. The reader extracts a limited summary. These checks do not certify full FHIR conformance or generate every document from clinical data.
- The doctor desk preview generates a synthetic prescription. Its local signature and encryption exercise access checks only. Never trust this signer for an external consent.

## Release gates

1. For HMS and Pharmacy separately, verify credentials and facility mappings, register callback URLs and confirm gateway authentication. Execute M1 including returning patient, demographic, ABHA address and Scan and Share scenarios.
2. Resolve the outbound Scan and Share success schema with NHA. The Docs MCP validator accepted the incoming example but required an error object for a successful on-share response. The implementation omits the error on success. Do not fabricate a failure to satisfy validation.
3. Complete authorized dynamic HIP delivery beyond the fixed wire fixture, including the approved checksum procedure and product-specific profiles. Verify with an independent receiver.
4. Confirm consent signing format and trusted keys with NHA. Verify actual consent, scope, expiry and revocation before HIU retrieval, decryption and clinician display. Keep real records unavailable until verified.
5. Record independent security assessment, demonstration and NHA approval for each applicable milestone. Production exchange remains disabled. Use separate production credentials and approved configuration only after approval.

Never attach secrets, OTPs, Aadhaar numbers or patient data to evidence.
