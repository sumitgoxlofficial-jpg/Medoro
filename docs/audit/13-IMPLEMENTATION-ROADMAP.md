# 13 — Implementation Roadmap (prioritised)

Priorities per master prompt §16. ✅ = done in this session.

## P0 — critical
- ✅ HMS-P0-01..04 tenant/hospital isolation on id-addressed mutations (+ regression suite).
- ✅ S-05 rate-limit key spoofing on the public endpoint.
- ☐ DB-2/S-06: CI guard that fails when a Prisma `where` on a user-supplied id lacks `tenantId`; then enable staged RLS with a non-owner role.
- ☐ S-08: strengthen PIN-only clinical login (device binding or step-up) and test lockout thresholds.

## P1 — core operations
- ☐ Blood donor eligibility enforcement + test (DB-3).
- ☐ Emergency board endpoint (API-2); emergency billing linkage.
- ☐ Browser E2E for OPD→lab→Rx→bill and IPD journeys (see `09`; only a smoke spec ran).
- ☐ Billing: cashier day-end closing, GST on hospital lines, package billing — verify/implement.
- ☐ Analyzer machine credentials + idempotency (API-3).

## P2 — advanced operations
- ☐ ICU module (observations, I/O, ventilation, escalation) — new.
- ☐ Procurement (PO/GRN/vendor): reuse `src/domain/purchasing` rather than duplicating.
- ☐ Real patient portal (OTP auth, reports, payments); finish Flutter app.
- ☐ MRD retention/legal hold; HRMS integration (credential expiry, leave).
- ☐ DICOM/DICOMweb adapter (Orthanc) for RIS/PACS.

## P3 — innovation
- ☐ FHIR write/search, CapabilityStatement, remaining resources; ABDM sandbox (needs NHA credentials).
- ☐ AI: prompt-injection test suite, per-hospital feature flags audit, provider data-sharing controls.
- ☐ Forecasting (beds, demand, inventory) from real data.

## Gates between phases
Each item ships with tests (L2 minimum), docs, and a feature flag where behaviour changes for live hospitals.
