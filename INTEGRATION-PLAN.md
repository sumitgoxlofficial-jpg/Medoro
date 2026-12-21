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
