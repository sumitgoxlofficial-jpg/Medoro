# MEDORO ABDM release audit

**Decision** — keep actual government exchange disabled. The software release and government certification are separate decisions. All evidence below is internal. Neither product tracker contains an NHA decision or verified government test result. The signed-in dashboard was inaccessible at review time.

| Item | Evidence and outstanding work |
|---|---|
| Government API credentials | As of 2026-12-24 the Render sandbox has a client ID and secret set for HMS (APP-2026-17569) and none for Pharmacy (APP-2026-17570). No gateway session from it has succeeded. The 2026-12-22 login returned 403, consistent with ABDM's firewall refusing the Singapore host, so the HMS credentials remain unverified. Move to a host ABDM accepts (see the [onboarding guide](PRODUCTION_ONBOARDING_GUIDE.md#isolated-sandbox)), then verify the session. |
| Callback | The dedicated HIP bridge registration and M2 link-token receiver have simulated coverage. Confirm NHA signing profile and trust anchor before activation. The current administrator action only registers an empty dedicated single-HIP bridge. If no facility exists yet, complete the initial bridge setup through NHA before using it. Never overwrite a shared URL. |
| Healthcare facility | No verified HFR registration, facility role or mapping in the deployment. The authorized facility manager must establish the facility and roles. Map IDs to local test facilities and verify via bridge-services. |
| ABHA creation | Opt-in, synthetic OTP enrollment, existing account, optional communication mobile verification and separate local linking tested. No live test identity or NHA confirmation. Complete remaining applicable M1 cases including live OTP resend checks, demographic flows and profile management. |
| Scan and Share | Signed profile intake, transactional sandbox queue and on-share adapter for pre-registered synthetic fixtures only. New registration, staff review, counter UI, durable redelivery and live PHR confirmation remain open. |
| M1 government testing | Reconcile each product's private cases. Run approved synthetic identities through the sandbox and retain redacted evidence. No government runs recorded. |
| M2 sharing | Token generation and synthetic care-context linking with signed callback checks implemented. Complete real record mapping, change notifications, signed FHIR validation, consent callbacks, authorized encrypted transfer and acknowledgement reconciliation. |
| M3 retrieval | Synthetic HIU consent initiation, polling, notifications, acknowledgements, revocation and expiry checks implemented. Sandbox fetch checks the returned scope. Complete signed artefact validation, encrypted data request and receipt, decryption, clinician view and live revocation tests. |
| Internal security | 60 focused checks passed on isolated PostgreSQL including simulated ABDM, security and PharmaFlow tests. Added scheduled clearance of expired encrypted link tokens with tests for replay, idempotency and preservation of verified identity. Verify scheduling and retention in hosting. |
| Independent audit | No verified certificate. Confirm precise product/platform scope and staging equivalence with an empanelled auditor. Obtain functional and security reports, functional certificate and valid Safe to Host coverage. |
| Government demonstration | Rehearsal plan available. Integration team demonstration, agency tests, signed undertaking, exit submission and committee presentation outstanding. |
| Production certification | No verified decision or production client IDs. Keep the sandbox gateway and credentials separate. A future approved production adapter and controlled release are required. |

## Evidence limits

The repository records 37 mandatory M1 cases per product. Two mandatory resend cases now have simulated coverage for both products. HMS lists 17 unstarted, one simulated revisit lookup, 15 in development and two with matching logic only. Pharmacy lists 20 unstarted and 15 in development. These are engineering baselines, subject to product applicability. They do not measure NHA acceptance.

See [HMS](HMS.csv), [Pharmacy](Pharmacy.csv), [rehearsal and submission sequence](NHA_SUBMISSION_CHECKLIST.md), [callback safeguards](LINK_CALLBACK.md), [NHA exit guide](https://docs.abdm.gov.in/docs/hiecm/v3/getting-started/going-live) and [support](https://sandboxsupport.abdm.gov.in/). Do not put secrets or identifiable patient data in the trackers.

## Controlled Scan and Share rehearsal

Follow the [NHA API guide](https://docs.abdm.gov.in/docs/hiecm/v3/api/scan-and-register/). Use only the isolated sandbox with approved synthetic profiles. Confirm bearer trust settings, the dedicated HIP mapping, facility allowlist, gateway credentials and expiry units with NHA first. Keep the feature disabled when any are uncertain.

The callback is POST /api/v3/hip/patient/share. ABDM_SCAN_FIXTURES is a JSON array of synthetic objects with hip, counter, patient (local test reference), name, gender, mobile, number and address (sandbox ABHA address). Use one unique fixture per beneficiary per counter. The handler requires ABDM_SCAN_ENABLED=true and ABDM_SCAN_EXPIRY_UNIT=minutes. Never use production identities or real patient details.

Verify rejection of wrong HIP and mismatched profiles. Scan twice at one counter and once at a second. Check one reused token followed by a distinct token. HTTP 200 confirms receipt only. AbdmScan.delivered records gateway HTTP 202. A failed delivery requires replay of the original request with fresh authentication and timestamp before expiry. Verify actual token display in the PHR app independently. Retain only redacted evidence. Disable the feature after rehearsal.

## M2 synthetic prescription link

Use the [HIP linking request](https://docs.abdm.gov.in/docs/hiecm/v3/api/m2/endpoints/m2-abdm-hip-initiated-linking-hip/01-m2-post-hip-v3-link-carecontext) and [confirmation contract](https://docs.abdm.gov.in/docs/hiecm/v3/api/m2/endpoints/m2-callbacks/02-m2-post-v3-link-on-carecontext). Keep ABDM_CARE_FIXTURES unset outside an approved synthetic rehearsal. In the isolated sandbox, list only authorized test subjects as comma-separated product:tenantId:facilityId:localSubjectId values. Confirm the HIP, role, Prescription type, test ABHA, callback signing settings and consent first. Use a fresh link token issued for the mapped HIP. Previous receipts without a facility binding cannot authorize this flow.

Refresh M2 status after token generation, consent to linking the synthetic reference, then refresh again. A 202 only starts the request. The signed callback at /api/v3/link/on_carecontext must confirm the link within five minutes. Check the PHR and reconcile uncertain responses before retrying. Local unlink removes local state only. A synthetic reference does not demonstrate delivery of a FHIR document or authorization for retrieval.

## M3 consent rehearsal

Follow the [NHA HIU API](https://docs.abdm.gov.in/docs/hiecm/v3/api/m3). This is a synthetic consent lifecycle only. No health information is requested or displayed. Confirm HIU eligibility, requester identity, issuer, audience, key, callback paths and gateway credentials with NHA before enabling. Never put credentials or patient data into the repository or evidence.

Use one pre-approved sandbox subject already linked through the M2 test workflow. ABDM_HIU_FIXTURE is unset by default. Its JSON object contains product, tenantId, facilityId, actorId, subjectId, hip, hiu, purposeUri and requester. The requester object contains name and identifier with type, value and HTTPS system. Match the operator, subject, HIP and local IDs to the existing test facility. Only the mapped account may initiate or check a request. Keep the mapping unchanged during the test.

The optional consentManagerId in ABDM_HIU_FIXTURE pins the expected consent document issuer ID. The synthetic default is sbx. Confirm the assigned value before initiating a request. Changing the fixture invalidates in-flight correlations. The callback rejects creation before the request or updates in the future with five minutes of clock tolerance. These checks do not verify the document signature.

1. Refresh link and consent status. Confirm the synthetic prescription reference was linked within the last day. Opt in and submit once. The request is limited to viewing one prescription for care management with a one-day lookback and one-day erasure deadline.
2. Verify HTTP 202 leaves the request pending. Check the signed on-init callback before polling. Reconcile an unconfirmed request in the gateway before retrying.
3. Compare the PHR decision with the notification and acknowledgement. Check a separate denied request and a grant followed by revocation. A late grant must never reverse revocation. The displayed grant is informational. It cannot authorize any record access.
4. Verify cleanup after 24 hours and on local unlink. Local deletion cannot revoke an external consent. Confirm the expiry cleanup schedule and erase test data after the run.
5. Capture redacted timestamps, outcome and test-case IDs per product. Do not include identifiers, access tokens, OTPs, or raw callback bodies.

The callbacks are POST /api/v3/hiu/consent/request/on-init, /api/v3/hiu/consent/request/on-status and /api/v3/hiu/consent/request/notify. If a notification acknowledgement fails, the decision remains recorded and a repeated matching notification can be acknowledged again. No unattended retry worker is configured.

### M3 grant receipts and remaining retrieval steps

A new grant replaces the encrypted polling ID with an encrypted, sorted set of consent artefact IDs. Reordering is allowed. Empty, repeated or conflicting IDs fail. Revocation, denial, expiry cleanup and local unlink remove the ciphertext. A grant recorded before this change with no retained IDs needs reconciliation with the consent manager. Never infer permission from the displayed status.

Use the sandbox to rehearse [artefact fetch and the signed response](https://docs.abdm.gov.in/docs/hiecm/v3/api/m3/endpoints/m3-callbacks/04-m3-post-v3-hiu-consent-on-fetch). The callback checks scope and correlation. The consent signature remains unverified, so clinical access stays blocked. Confirm the trust anchor and signed representation, verify the signature and recheck revocation before requesting or displaying any data. Encrypted transfer, clinical display and live evidence remain outstanding.

## ABHA API access and M1 resend evidence

NHA [sandbox access](https://docs.abdm.gov.in/docs/hiecm/v3/getting-started/sandbox) says credentials are issued inside the approved portal. Open each registered product and check Credentials & environment before requesting another application. Store credentials in the corresponding sandbox service secrets. Test the gateway session with X-CM-ID sbx. A successful session confirms sandbox authentication only. For callback flows confirm the bridge base URL and trust settings. Verify facility registration and roles separately before record exchange. See [milestones](https://docs.abdm.gov.in/docs/hiecm/v3/milestones) and [sandbox exit](https://docs.abdm.gov.in/docs/hiecm/v3/getting-started/going-live).

The [M1 cases](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1) CRT_ABHA_106 and VRFY_ABHA_405 require a visible counter, a 60-second delay, at most two resends and a 30-minute limit message. CRT_ABHA_112_FA covers communication mobile resends. On each product, use assigned synthetic identities, confirm the countdown, rotate the challenge twice and verify only the latest challenge works. Check the third request is blocked, including from another tab. Confirm actual SMS delivery, gateway transaction handling, rejection of superseded OTP values and recovery after the wait in the official sandbox. Local simulation cannot prove these gateway behaviours. Do not capture codes or Aadhaar numbers in evidence.

### M1 preferred address selection

[CRT_ABHA_112](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_112) covers suggested and custom addresses after new enrollment. Verify both products using an authorized synthetic account. Check at least three distinct available suggestions, custom validation, a taken address, continuing without changing the address and confirming a preferred choice. Suggestions come from ABDM. If fewer than three valid suggestions arrive, report that gap instead of manufacturing choices. The UI lists the sandbox suffix and validates the entire length. The claim sends only the local part. A new local link still requires separate verification.

The simulated tests exercise the suggestion and claim calls, a duplicate response, invalid names, wrong-session and replay rejection, and the skip option. Confirm gateway transaction continuity, actual conflict responses and the preferred address in the sandbox profile before recording external success. Existing enrollments bypass the new-address step.

### Returning patients and programme eligibility

For [CRT_ABHA_116](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_116) use the standard HMS registration dialog at an approved sandbox hospital. Verify a synthetic patient through the ABHA workflow first. Enter the same name, mobile, gender, exact date of birth and ABHA number. Supply the existing UHID when known. Choose **Open matching UHID** and confirm the same chart opens. Record the encounter separately against that chart. The lookup creates neither a registration nor an encounter. A QR scan or self-reported number alone cannot verify a link.

Try another facility, a withdrawn link and one changed demographic at a time. Confirm that no chart opens and no new patient is created. Review possible duplicates before issuing a distinct UHID. The current scope excludes age-only records, automatic encounter creation and Pharmacy customers. Verify those cases and product applicability with NHA. Local tests do not establish official completion.

NHA's [demographic authentication route](https://docs.abdm.gov.in/docs/hiecm/v3/api/m1/endpoints/m1-benefit-create-abha-via-demo-auth/01-m1-post-v3-enrollment-enrol-byaadhaar-demo-auth-benefit-c-d5c7c3) is for eligible government programme integrations. The official documentation catalogue entry hiecm.flow.m1-create-abha-demographic-auth specifies prior approval and an assigned Benefit-Name. No such approval was verified for either product. Confirm the applicability of CRT_ABHA_301 through CRT_ABHA_308 separately with NHA. Do not mark those cases exempt or passed without written confirmation. Do not collect real Aadhaar details for this sandbox.

### Validation through the ABDM documentation connector

The public [ABDM documentation service](https://docs.abdm.gov.in/mcp) exposes schema and FHIR validation. It does not expose private product credentials, testing decisions or submission actions. These results are internal preflight evidence only.

| Check | Result and scope |
|---|---|
| ABDM catalogue 2026.09.16, validate request | Synthetic examples matching the gateway templates for m1_post_v3_enrollment_request_otp_aadhaar_otp, m1_post_v3_enrollment_enrol_byaadhaar_otp and m1_post_v3_enrollment_enrol_abha_address_create_abha_aadhaar_otp returned valid with no schema errors. Headers, encryption interoperability and SMS delivery need live testing. |
| ABDM validate FHIR, Prescription | No structural findings for the synthetic prescription generated by prescriptionDraft. |
| HL7 6.3.11, FHIR 4.0.1, ndhm.in 6.5.0 | Before the correction, 3 profile errors and 4 missing narrative warnings. After adding identifier types, profiles and escaped XHTML, 0 errors and 0 warnings on the same synthetic case. |

The HL7 run used cached packages and disabled remote terminology checks. Three informational findings remain. Two concern unresolved SNOMED CT terminology and one concerns the recommended FHIR document type value set. Confirm code bindings with a licensed terminology service before formal evaluation. No clinical record exchange or NHA test case has been approved by these checks.

Reproduce with the synthetic signed HMS prescription fixture in src/server/abdm/abdm.test.ts. Serialize only the returned bundle to rx.json. Run the documentation connector validate tool with kind fhir and record_type Prescription, then run the pinned validator locally.

```sh
java -jar validator_cli.jar rx.json -version 4.0.1 -ig ndhm.in#6.5.0 -tx n/a -output report.json
```
