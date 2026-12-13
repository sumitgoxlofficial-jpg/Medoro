# PharmaFlow — Deployment readiness report

Status words: **PASS** (implemented and verified by automated tests in this repository), **PARTIAL** (implemented, verified
only in part or not against a live external system), **NOT IMPLEMENTED**, **NOT TESTED** (implemented, no automated
evidence here).

| # | Acceptance criterion | Status | Evidence / gap |
| --- | --- | --- | --- |
| 1 | A doctor can finalise a prescription | PASS | existing Doctor Desk; integration test scenario 1 |
| 2 | Pharmacy receives the correct prescription automatically | PASS | outbox + immediate hand-over, idempotent; scenario 1, sweep job |
| 3 | Patient can book NOW | PASS | scenario 2 |
| 4 | Patient can book later today | PASS | same slot engine as tomorrow; today's past slots are hidden (unit test on local-time rules); exercised with today's slot promotion in scenario 3 |
| 5 | Patient can book tomorrow | PASS | scenario 3 |
| 6 | Slot capacity is enforced | PASS | atomic seat update; 3-way race in scenario 3 |
| 7 | Duplicate bookings are prevented | PASS | one open order per prescription; double-book refused (scenario 2) |
| 8 | Pharmacists can verify prescriptions | PASS | scenario 2, with safety alerts and audited overrides |
| 9 | Medicine availability is checked | PASS | at intake, verification, preparation and on the patient page |
| 10 | Preparation is recorded | PASS | PfPreparation + reservations + shortages (scenarios 2, 4) |
| 11 | Billing works | PASS | HospitalInvoice (pharmacy), GST-in-MRP, discount policy (scenario 2) |
| 12 | Payment verification works | PARTIAL | counter payments idempotent (scenario 2); Razorpay order/verify/webhook implemented on the existing verified path but not exercised against the live gateway here |
| 13 | Stock is accurately reconciled | PASS | deduction only at dispensing via commitSale; reservations never exceed stock (scenario 4); batch deltas exact (scenario 2) |
| 14 | Patients receive live tracking | PARTIAL | tracking API, SSE and page implemented; API verified (scenario 2); browser behaviour not covered by automated e2e |
| 15 | Ready notifications work | PARTIAL | queued and recorded for every READY order (scenario 2); live WhatsApp/SMS delivery depends on the hospital's connected providers |
| 16 | Counter assignment works | PASS | auto-allocation, call next with SKIP LOCKED, reassignment (scenarios 2, 4) |
| 17 | Dispensing is authorised and recorded | PASS | version/payment/identity/witness gates; dispense record, H1 register, audit (scenario 2) |
| 18 | Patient history updates correctly | PASS | prescription lines, dispense record, access log, timeline (scenario 2) |
| 19 | Reports reflect actual transactions | PASS | scenario 8; nulls where no data, never samples |
| 20 | Multiple hospitals remain isolated | PASS | tenant + hospital scope on every call (scenario 7); RLS enabled for the staged rollout |
| 21 | Existing HMIS integrations are tested | PARTIAL | Medoro HMS hand-over and REST connector tested end-to-end; FHIR R4 and HL7 v2 readers unit-tested; no live external HMIS was available |
| 22 | Failure recovery works | PARTIAL | outbox retries, quarantine + retry, no-show/expiry jobs tested; `reconcileDispensing` implemented but only reachable by killing a process mid-dispense (not automated) |
| 23 | Security and acceptance tests pass | PARTIAL | typecheck, lint, 1,699 automated tests pass; no penetration test, load test or hospital UAT has been run yet |

## Known gaps (do not pilot without reading)

- **Waitlist**: the setting exists; no waitlist queue is implemented yet (patients are offered the next free slot). NOT IMPLEMENTED.
- **CSV import UI**: the connector kind exists; rows must be sent through the REST endpoint. NOT IMPLEMENTED as a screen.
- **Browser e2e** for PharmaFlow screens and a **load test** (target: 20 counters, 2,000 prescriptions/day) are still to be written and run.
- **Clinical decision support** is limited to the hospital's own interaction rules plus a small baseline list and recorded allergies; it is labelled as such on screen and is not a validated drug-interaction database.
- **Offline UI** without the server is not provided; on-premise local operation works on the LAN (10_DEPLOYMENT).

## Verdict

PharmaFlow is **ready for a supervised hospital pilot in integrated mode** once the hospital's WhatsApp number, SMS
provider and (optionally) Razorpay account are connected and the acceptance script in 11_HOSPITAL_ONBOARDING is run with
real users. It is **not** labelled production-ready for unsupervised multi-hospital rollout until criteria 12, 14, 15,
21, 22 and 23 are closed with live-provider verification, e2e and load tests, and a backup-restore drill.
