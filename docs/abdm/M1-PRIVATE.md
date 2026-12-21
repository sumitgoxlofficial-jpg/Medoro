# Private M1 functional run log

## 2026-12-21 — isolated local test database

The owner classified both applications as private. The official M1 skill snapshot (2026.09.16) identifies seven common journeys covering Aadhaar OTP creation, ABHA number and address login, mobile recovery, Aadhaar login, one-to-one patient linking and Scan and Share. Each register includes 31 required cases and conditional CRT_ABHA_112. Confirm portal applicability and deployment-specific optional journeys before an agency run. Government-only demographic creation and benefit lookup are excluded.

| Product | Case register | Rejected OTP and replay | Official sandbox |
|---|---|---|---|
| HMS | [APP-2026-17569](HMS-private-M1.csv) | Local simulation passed | Not run |
| Pharmacy | [APP-2026-17570](Pharmacy-private-M1.csv) | Local simulation passed | Not run |

The test in tests/integration/abdm.test.ts submits an in-memory synthetic code to a mocked verifier. A rejection consumes the challenge, clears ciphertext, binding and lookup, leaves the identity unlinked and prevents a second verification call on replay. No patient records were sent outside the isolated test database.

The focused Vitest run passed 52 tests across 11 files including broader ABDM and security regressions. The identity file passed all four tests again after selecting the active pharmacy branch. Targeted TypeScript and ESLint checks passed.

The live documentation MCP search_docs and get_operation calls identified m1_post_v3_profile_login_verify_mobile_otp. validate_request accepted a synthetic body using an opaque placeholder for ciphertext with zero schema errors. This does not prove encryption interoperability or NHA acceptance.

For the next run use approved synthetic accounts on the isolated service. Record each case against a single build per product with UTC time and a restricted redacted evidence reference. Keep NHA decisions blank until received. Retain only non-sensitive audit evidence.

## 2026-12-21 — saved-mobile recovery

In either product, open the sandbox link panel on an existing synthetic record, check status, choose Find ABHA using saved mobile and record consent. The server uses the saved number. Select a masked entry before requesting a code. A successful verification links only the matching active profile. Ambiguous labels require another login method.

The official MCP accepted example bodies for the mobile search, selected index OTP request and verification operations. The search operation documents conflicting response examples. Only the documented account array enables selection. Unexpected responses fail closed. Confirm the real response with NHA before activation.

Both simulated product flows passed in tests/integration/abdm-enrol.test.ts. Coverage includes no results, malformed and ambiguous responses, encrypted mobile and index, OTP ciphertext, lost session, replay and wrong returned account. The focused suite passed 54 tests, with targeted lint and type checks clean.

These checks cover portions of VRFY_ABHA_301 through 305. Registration prefill, retry after incorrect OTP and the existing-link review screen still need work for 306 through 308. The current implementation stops on duplicate and requires a new search after a failed verification. No official case status changed.

## 2026-12-21 — mobile recovery review and retry

This update supersedes the previous local limits for VRFY_ABHA_306 through 308. Both product registers remain unexecuted on NHA.

- 306. On a verified active profile, review the read-only identity and check the editable contact fields. Confirm the encrypted local link or cancel it. Contact edits belong only to this link. The patient or customer master and NHA profile stay unchanged.
- 307. Only an explicit invalid OTP field on the verification error permits retry. At most two additional attempts use fresh local challenges and the original expiry. An invalid transaction or uncertain response requires restarting.
- 308. With separate authorized test records, recover the same ABHA again. Check the comparison against the masked existing record and verify one link remains. HMS requires chart view access and audits the comparison.

The live documentation service returned the verification and account contracts and accepted the verification example body. The focused suite passed 54 tests in 11 files on isolated PostgreSQL. The two mobile recovery simulations cover stale challenge rejection, retry, confirmation, cross-session rejection, encrypted storage and a second record attempting the same link. Targeted TypeScript and ESLint passed. Screen evidence, actual NHA error variants and agency acceptance require a credentialed run.
