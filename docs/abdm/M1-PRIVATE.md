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
