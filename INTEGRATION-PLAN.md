# MEDORO private M1 plan

HMS APP-2026-17569 and Pharmacy APP-2026-17570 are private integrators per the owner. Use abdm-gateway and abdm-m1. The goal is to create and verify ABHA identities for authorized staff in each isolated sandbox facility. Exclude government-only demographic creation and benefit lookup, M2, M3 and production.

1. done (2026-12-21, both private case registers) — Map the private M1 journeys for both products against the NHA catalogue.
2. done (2026-12-21, see run log) — Remove fixed identity and OTP inputs and test rejected challenge cleanup and replay in each product.
2a. done (2026-12-21, local simulation in M1-PRIVATE.md) — Add saved-mobile recovery with masked selection, OTP verification and replay tests for both products.
2b. done (2026-12-21, local simulation in M1-PRIVATE.md) — Verify mobile recovery review, retry and duplicate handling in both products.
3. blocked (2026-12-21, missing product credentials and facility settings) — Verify separate NHA credentials, facility mappings, gateway lifetimes and callback authentication with approved synthetic access.
4. pending — Run every applicable HMS case on one build and retain redacted outcomes.
5. pending — Repeat independently for Pharmacy.

Progress 4/7 (57% of preparation steps, not a certification score). [Run log](docs/abdm/M1-PRIVATE.md)

## Additional scope requested for M2 and M3

Use abdm-m2 and abdm-m3 for an isolated synthetic HIP to HIU prescription exchange. The M1 release gates above still apply.
- Done (2026-12-21, [local evidence](docs/abdm/TRANSFER-REHEARSAL.md)) — check the transfer envelope against the live contract and exchange an encrypted synthetic prescription with an independent implementation.
- Blocked — confirm NHA trust material, both roles, HFR mappings, bridge registration and consent signature verification before any gateway data transfer.
- Pending — complete authenticated sandbox runs and capture independent assessment and demonstration decisions.

Additional exchange preparation 1/3 (33%). The remaining steps depend on NHA access.

## Engineering follow-up for both private products

1. Implemented sandbox counter QR generation and queue reconciliation. Test a real wallet scan and acknowledgement with NHA.
2. Exercised eight FHIR document examples in local encrypted transfer. Complete product-specific document generation and official HIP and HIU interoperability testing.
3. Restricted clinician preview to synthetic data with local authorization. Verify the government consent signature and recipient before enabling retrieval.
4. Blocked on confirmed trust anchors, authenticated callbacks, official tests and production approval. See [engineering review](docs/abdm/ENGINEERING-REVIEW.md).

## Scan replay regression

Both private products reproduced a simultaneous cross-counter request ID collision (200 and 503). After serializing by request ID, each test returned 200 and 409 with one durable request and one delivery job. All 64 targeted tests passed against an isolated database. Government wallet verification remains pending.

## Clinical document intake

Limit summaries to authored sections and linked diagnostic observations. Reject mismatched patient references and missing bindings for selected medications, observations, reports, immunizations and invoices. Verified eight example document types through local encrypted transfer and 67 targeted tests. External verification remains pending.

## M3 notification receipts

Key each sandbox receipt to the inbound request and bind its digest to the parsed notification. Commit state and delivery claim together. Retry a failed acknowledgement with its original outbound ID. Expire receipts with consent and suppress delivered replays even after revocation. Live Docs MCP accepted synthetic grant, revocation and acknowledgement bodies. Fresh database migration and 67 tests passed including receipt cleanup and row security. Government signature verification and access remain pending.

## Sandbox facility verification

The administrator's facility check now compares the bridge directory with the gateway service ID lookup. It requires an allowlisted scope and unique HIP mapping. A mismatch, inactive service or unrelated bridge prevents registration. Automatic registration remains restricted to dedicated HIP bridges with verified local callback configuration.

1. In each approved product's sandbox credentials panel, collect the client ID and secret directly into the private Render sandbox service environment. Use ABDM_HMS_CLIENT_ID and ABDM_HMS_CLIENT_SECRET for HMS, ABDM_PHARMACY_CLIENT_ID and ABDM_PHARMACY_CLIENT_SECRET for Pharmacy. Do not enter these in chat or source control.
2. Have the facility manager confirm the HFR facility ID and its HIP and applicable HIU role assignments in the sandbox registry. The gateway lookup verifies existing assignments only. Never use a product application number as the facility ID.
3. Configure ABDM_SANDBOX_FACILITIES and ABDM_HIP_MAP for each approved scope, plus the HMS data flow approval where applicable. Enable sandbox checks on the isolated service only.
4. Run Check facility and bridge. Resolve discrepancies before configuring authenticated callbacks. Use the portal for a shared bridge with an approved routing plan.
5. Capture a signed sandbox exchange and M1 results for each product. This release has only synthetic verification. The live documentation validator accepted session and callback URL request examples. The facility lookup is a GET with no JSON body.

## Diagnostic report generation and preview

Generate numeric lab drafts from verified, QC-passed, released versions. Check the existing LIS digest in original item order, verify tenant, patient, hospital and order, and require server-provided test and unit mappings. The release digest covers only the original LIS fields. A real adapter must verify current version, clinician registration, observation time and terminology independently. The sandbox doctor desk uses only a synthetic report and a local signed grant.

76 targeted tests passed. The generated synthetic report passed ABDM validate_fhir and local HL7 R4 validation against ndhm.in 6.5.0 with zero errors and four terminology warnings (two unit checks and two value set checks). Live consent, terminology and government interoperability testing remain pending.

## Six additional FHIR drafts

The sandbox doctor desk now generates and locally encrypts all eight examples. The new normalized generators cover a consultation and discharge with a chief complaint and note, a simple medicine invoice without tax adjustments, one vaccine administration, respiratory rate and a plain-text document attachment. They do not authorize release. Real source adapters must establish ownership, latest final version, issuer, approved mappings and consent. No production patient records are read.

83 targeted tests passed. The six examples passed ABDM validate_fhir. HL7 R4 with ndhm.in 6.5.0 reported zero errors using local currency and media-type code lists derived from hl7.fhir.r4.expansions 4.0.1 and the IANA media-types XML registry. Five terminology warnings remain for vaccine and respiratory-rate coding and units. No online terminology or government interoperability approval is implied.

## Signed Doctor Desk source integration

For an explicitly synthetic hospital fixture in ABDM_CARE_FIXTURES, the audited encounter page can preview signed HMS prescriptions and the newest signed pulse note. It requires sandbox mode, an approved HMS data flow, a valid local key, signing and viewing permissions, and the assigned clinician's own account. No sandbox allowlist was modified. The medication route is included when supplied. Pulse uses note creation time as a proxy for observation time for this simulation only. A production adapter needs a verified observation timestamp. Preview is limited to the ten newest orders and does not release records externally.

84 targeted tests passed against isolated PostgreSQL. Verified unsigned note suppression, release, scope, pending amendment, cancellation and production denial. The synthetic pulse document passed ABDM structural validation and HL7 R4 validation with four terminology warnings. Other clinical adapters and trust verification remain open.

## Pharmacy invoice source

The pharmacy privacy page can show the gross total and item count after an encrypted local round trip. Set ABDM_INVOICE_FIXTURE only to a synthetic sale ID on the isolated sandbox and include its pharmacy, tenant, branch and synthetic customer in ABDM_CARE_FIXTURES. No fixture was configured on Render. The actor needs user administration and sale permissions in the active branch.

Only final domestic consumer sales with reconcilable CGST and SGST are eligible. Discounts, rounding adjustments, IGST, voids, returns, provisional bills, missing licences and anonymous sales are excluded. Product labels come from the current test catalogue. Production release needs verified recipient identity and immutable billing snapshots. This flow never sends an invoice externally.

86 tests passed. A synthetic INR 464 invoice with 414.29 net and 24.85 and 24.86 in CGST and SGST passed ABDM structural validation and HL7 R4 with NRCES 6.5.0 and local terminology snapshots, zero errors and zero warnings.

## Outpatient notes, discharge and laboratory sources

All three previews require designated synthetic patients in ABDM_CARE_FIXTURES, isolated sandbox configuration, approved HMS data flow and appropriate staff permissions. No real chart access or external transmission is enabled by these changes.

- Doctor Desk builds a document reference from the latest signed SOAP note of a signed outpatient visit for its signing clinician. The presence of the HMS signature hash is only a workflow check.
- The inpatient page accepts one server-configured ABDM_DISCHARGE_FIXTURE admission ID. The discharge audit event must identify the attending clinician as approver. The display contains only title and date. Access is logged.
- Laboratory report preview requires a completed sample, verified numeric release, no pending newer version, and the verifying clinician. ABDM_LAB_MAPPING is a server-side JSON object with tenantId, hospitalId, testCatalogId, testCode, panel (LOINC code and display) and tests keyed by parameter code (LOINC code, display and unit). Only one designated mapping is supported. Sample collection is the observation time. The test suite contains a synthetic mapping example.

The two narrative examples passed ABDM structural and local HL7 R4 checks with NRCES 6.5.0 and cached terminology lists. 86 targeted tests passed on isolated PostgreSQL. Test fixture configuration, production source validation, government signatures and interoperability remain separate. Immunization history lacks structured administration information. Uploaded documents lack verified release metadata.

## Patient chart review for the two remaining source types

This is a one-time, local sandbox check. The patient chart requires an approved HMS data flow, sandbox key, designated synthetic patient in ABDM_CARE_FIXTURES, scoped viewing and signing privileges, and an active clinician profile at the hospital. Emergency override access is excluded. There is no persistence of new vaccine details, permanent release approval, government consent or external transmission.

- ImmunizationRecord uses a signed, current immunization history entry. Configure ABDM_TEST_VACCINES on the sandbox server as an array of vetted SNOMED CT code and display pairs. The history title must exactly match a unique display. The signer must verify the lot and administration time in India against the test source. A stored onset date must agree. Do not infer a completed vaccination from a history label alone.
- HealthDocumentRecord supports a reviewed PDF, JPEG or PNG up to 2,000,000 bytes in medical reports, external records and referral letters. The check binds the clinician, patient, facility and source metadata, then verifies stored byte count, file signature and SHA-256 storage key. It does not provide malware scanning. Identity and consent documents are excluded.
- The form returns only completion status. Successful checks log source access. Local FHIR validation on synthetic vaccination and PNG examples reported zero structural errors, with one offline vaccine terminology warning. No Render test fixtures were provisioned.

## Read-only gateway setup check

For either private product, verify sandbox login and inspect linked roles before facility selection. Never submit patient data, change bridge settings or grant exchange permissions. Require a time-limited operator request on the isolated Render service, consume once across restarts and expose only safe summaries. Validate with synthetic sessions, missing or mismatched URLs, disabled bridges, denied login, replay and environment isolation tests.

Render operator procedure — set ABDM_SETUP_CHECK to hospital or pharmacy followed by a colon and the current 13-digit Unix time in milliseconds. Deploy the isolated sandbox within 30 minutes. The startup check claims that request once in PostgreSQL. Review "ABDM setup check" in Render logs. Session status indicates no authenticated directory read. A directory status indicates session creation succeeded but the directory was unavailable. Active counts cannot establish which facility belongs to a tenant. A matching URL cannot establish delivery. Clear the setting after verification. An expired request is inert. No callback, patient flow or production access is enabled.

Local checks — 61 ABDM unit tests passed, including 12 setup tests. The live gateway session schema accepted the synthetic request. No live clinical record or patient identifier was used.

## Dynamic single-document sandbox transfers

Exercise the documented M2 transfer envelope across the existing local viewer workflows. Keep these in process with synthetic inputs, local signatures, one delivery, no network destination and no grant of real consent. Bind the exact packet to the locally approved transaction. Require AES-GCM authentication and signed SHA-256 content digest independently of the legacy interoperability checksum. Test scope, tampering, revocation, dynamic examples and replay.

81 scoped unit and database tests passed on isolated PostgreSQL. The live M2 validate_request tool accepted the generated encrypted synthetic DiagnosticReport with zero schema errors. A schema pass does not verify interoperability, CM signature verification, or external delivery.

Security review revision — the accepted synthetic network example above was validated before the CodeQL review. The final local viewer uses a deliberately separate SHA-256 envelope and authenticated manifest metadata. Only the fixed public interoperability test vector uses the precomputed legacy field. No dynamic network dispatch is implemented. The local format is not evidence of live ABDM interoperability.

HMS deployment test — session request returned HTTP 403. No facility list was read. The revised diagnostic reports a locally generated request ID, response format and recognized ABDM error code when present. It never logs raw responses. Resolve the access issue before a fresh check.

## Paired HIP notification test

Scope the M2 consent notification handler to the existing single synthetic M3 fixture, linked prescription, active grant references and authenticated facility. Acknowledge receipt only. Never release records or treat receipt as CM signature verification. Stop the paired fetch on revocation or expiry. Store keyed receipts, no plaintext consent. Test mismatched scopes, unsolicited notifications, failed delivery, replay, revocation and duplicate handling against isolated PostgreSQL.

## Sandbox counter acknowledgement recovery

Allow an authorized facility manager to retry one pending Scan and Share reply. Rebuild the recipient from the exact server-side synthetic fixture, never a browser-supplied identity. Reuse the same delivery lease, outbound ID and queue token. Confirm expiry, counter isolation and concurrent replay in PostgreSQL.

## Verification and deployment notes

- Paired HIP receipt requires ABDM_HIP_NOTICE_ENABLED=true alongside the existing isolated HIU fixture, linked care context, active grant references and pinned gateway authentication. Only an already-known grant can be matched. An out-of-order notification requires redelivery. This interface never authorizes clinical transfer. The CM signing profile remains unverified.
- On the test counter board, Retry pending scan is visible only for pending tokens. It retries the oldest unexpired, unclaimed reply for the selected facility and checks the configured profile against its keyed digest. No raw scan profile is saved. The server checks administrator privileges and applies the existing probe rate limit.
- Official schema validation passed for the HIP notification, outgoing acknowledgement and session request. The Scan and Register success schema requires an error object despite the description explicitly making it optional. The validator rejects omission and null. Leave the sandbox scan switch off pending clarification and wallet testing.
- Local PostgreSQL testing covered failed acknowledgements, replay with changed data, revocation, expiry, unauthorized retry and changes to scan profiles. No production data or live patient calls. Render blocked the diagnostic build due to exhausted pipeline minutes. The operator check was switched back off.

## M2 linked care context updates

Add a manual update notification for the existing synthetic prescription in either sandbox product. Require an explicit test action, authenticated subject binding, active provider and a receipt for the original care link. Correlate the signed callback by response.requestId and enforce a short deadline. Exercise duplicate, wrong provider, rejected, retried, expired and successful deliveries in the isolated database. Keep this off by default. No health document is transmitted.

The isolated test database applied the additive migration. All 87 scoped tests passed. The live ABDM validator accepted both synthetic M2 context update examples. Set ABDM_CONTEXT_UPDATE_ENABLED=true only on an isolated, configured sandbox with a confirmed care link and gateway authentication. The operator confirms one simulated change. The notification includes the original references, test address, provider, type and timestamp. A 202 from the gateway is pending until the correlated callback arrives. No official wallet or live record delivery is claimed.

## Patient-initiated sandbox linking

For a single pre-approved synthetic identity per deployment, handle wallet discovery of an unlinked prescription, initiation and confirmation. Require the configured HIP and HIU, verified address and number, a current verified identity and unchanged local mobile. Pin delivery to a configured test mobile, never a callback destination. Never persist OTPs. Check scope, duplicate and conflicting callbacks, concurrency, expiry, failed delivery and unlink in disposable PostgreSQL. Keep disabled by default and separate from clinical data exchange.

Keep ABDM_WALLET_ENABLED off until a single-instance sandbox has an approved SMS provider and test handset. Configure ABDM_WALLET_FIXTURE as one server-side JSON object with product (hospital or pharmacy), tenantId, facilityId, subjectId, hip, hiu, mobile (10 digits), gender and yearOfBirth. Match the scoped care fixture and callback HIP mapping. Use synthetic identities only. Enabling this feature can send SMS. A restart loses the in-memory verifier. Wait for the five-minute discovery window to expire before restarting discovery. A failed SMS attempt holds the delivery lease for up to one minute.

The ABDM Docs validator accepted the six synthetic request bodies for discovery, initiation, confirmation and their replies. Test actual delivery, wallet verification and callbacks separately with NHA.

## M3 consent retention
Keep the original request window for scope checks. Shorten the local session lifetime to the earliest fetched grant deadline, including when another grant allows longer retention. Verify cleanup of the session secrets and associated receipts. Keep retrieval disabled for unverified signatures.
The migration applied on disposable PostgreSQL. Both grant replies preserved the earlier deadline. All 90 scoped tests passed. ABDM Docs validated the synthetic fetch callback. No live records exchanged.

## Paired HIP and HIU grant lifetime
Apply a shorter HIP grant deadline to the paired synthetic session. Reject undelivered grant retries after revocation or expiry while preserving idempotent receipts for delivered notifications. Verify both stop sources and cleanup with mocked network calls.
All 90 scoped tests passed on isolated PostgreSQL. The official validator accepted the synthetic HIP grant. No live gateway exchange.
