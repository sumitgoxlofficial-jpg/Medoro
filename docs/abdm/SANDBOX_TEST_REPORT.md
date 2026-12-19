# Sandbox test report

| Product | M1 | M2 | M3 | Live transactions |
| --- | --- | --- | --- | --- |
| Medoro Pharmacy · APP-2026-17570 | Partial, locally tested | Blocked for evaluation | Blocked for evaluation | None |
| Medoro HMS · APP-2026-17569 | Partial, locally tested | Blocked for evaluation | Blocked for evaluation | None |

No NHA client credentials were available. The authenticated portal required sign-in. Public endpoints and examples were reviewed without sending patient data. No real OTP, ABHA creation, callback, record exchange, submission or decision occurred.

## Reproduce local checks

Use an empty disposable PostgreSQL database with DATABASE_URL and TEST_DATABASE_URL pointing to the same test instance. Integration helpers truncate tables. Use a separate database for Playwright.

1. Install the frozen lockfile, generate Prisma Client and deploy migrations to the disposable database.
2. Run `pnpm test abdm abha-qr src/env-check.test.ts tests/integration/security.test.ts`. Gateway tests intercept fetch and generate an ephemeral RSA key. Database tests substitute a local login adapter. These exercise envelope authentication, mobile, number and address OTP contracts, account selection, session binding, concurrent replay, permissions, expiry, erasure on withdrawal and operator scope.
3. Run `NEXT_OUTPUT=standalone pnpm build` and `pnpm test:e2e --trace off e2e/abdm.spec.ts` with the CI setup variables. The browser test checks the disabled Pharmacy panel, request validation and cross-origin denial. CAPTURE_ABDM=1 saves a screenshot of only that panel.
4. Review [validation results](FINAL_IMPLEMENTATION_REPORT.md). No local result establishes NHA conformance.

## Demonstration script for authorized sandbox users

- Pharmacy — sign in as a permitted operator. Show regular billing without ABHA. Open Suppliers & customers, then Customers. Save a synthetic customer and reopen Edit. Check the sandbox link. Obtain voluntary consent, choose a supported mobile OTP lookup, enter the assigned test ABHA number and verify. Check Privacy & data for local counts. Remove the local link and confirm the sale history remains unchanged.
- HMS — register a synthetic patient without ABHA and confirm a UHID exists. Reopen the chart under the registered hospital. Demonstrate that manual identifiers remain self-reported. Repeat the OTP flow with the assigned number and the matching patient name. Verify an unauthorized hospital cannot start or complete it. Check Hospital Admin.
- Both — test cancellation, wrong OTP, reused code, expired challenge, incorrect product, disabled flow, account mismatch and duplicate link. Capture only redacted results. If the outcome is uncertain, check status before requesting another code. Never replay a consumed verification.
- M2 rehearsal — generate the signed prescription fixture locally. Confirm unsigned orders, inconsistent ownership and ordinary retail bills cannot become documents. Once available, validate the final clinical document against the applicable NRCeS guide, link it through the approved HIP flow and reconcile transfer acknowledgement.
- M3 rehearsal — exercise the local scope gate against expired, revoked and mismatched grants. Once available, demonstrate authenticated consent issuance, range-limited retrieval, decryption, provenance, viewing and revocation in the clinician workflow.

## FHIR validation record

The local draft uses DocumentBundle and PrescriptionRecord canonical URLs and SNOMED CT 440545006 from the [NRCeS R4 guide v6.5.0](https://nrces.in/ndhm/fhir/r4/). Tests check composition ordering, internal references, stable care context and ownership. Full terminology, cardinality, narrative, signatures, profile validation and NHA transfer validation are outstanding. No external validation report is available.

## Local cancellation verification

The targeted run of `vitest run abdm abha-qr src/env-check.test.ts` passed 20 tests in five files using a disposable PostgreSQL 16 database with all migrations applied. The HMS and Pharmacy integration tests simulate gateway responses. They reject cancellation from a different session, verify that cancellation clears the sealed transaction and binding, and reject verification after cancellation. Cancellation applies to the local pending request only. No NHA transaction or remote OTP revocation was tested.

[HMS](HMS.csv) and [Pharmacy](Pharmacy.csv) each track 129 cases from the repository matrix. Keep identifiable data and secrets out of these files. Confirm each case against the private portal before assigning applicability or recording review results.

## Existing ABHA verification by Aadhaar OTP

VRFY_ABHA_101 and VRFY_ABHA_102 have local contract coverage only. In the sandbox patient or customer link panel, select ABHA number or ABHA address with Aadhaar OTP. Use the assigned test ABHA number and, for the address flow, its matching @sbx address. Do not enter an Aadhaar number. Obtain consent for the selected method. Test successful matching, a wrong OTP and an address with Aadhaar OTP blocked. Verify no link is created on failure. Remove the test link after the demonstration. The OTP method is bound to the server challenge and cannot be changed during verification.

The focused suite passed 31 tests across seven files with simulated gateway responses. This does not establish NHA acceptance, new ABHA enrollment, or live OTP delivery. Confirm the cases separately in each product's portal before collecting redacted evidence.

## Enrollment regression

The local run of vitest run abdm abha-qr src/env-check.test.ts tests/integration/security.test.ts passed 44 tests using isolated PostgreSQL and simulated gateway responses. Targeted TypeScript and ESLint checks also passed. New and returning test profiles, a second communication OTP, session mismatch, replay, consent refusal, unknown records and refusal of client-supplied Aadhaar fields were exercised. The expanded suite exercises both HMS and Pharmacy with simulated gateway responses. See PRODUCTION_ONBOARDING_GUIDE.md for the opt-in conditions. This run provides no live NHA transactions, independent VAPT or certification evidence.

A follow-up run passed 49 tests across ten files. It added both HMS enrollment outcomes and local Scan and Share decisions for new, repeat, changed-address, mismatched, expired and cross-facility cases. The decisions have no external effects. No signed patient-share callback or queue write was performed.
