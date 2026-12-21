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
