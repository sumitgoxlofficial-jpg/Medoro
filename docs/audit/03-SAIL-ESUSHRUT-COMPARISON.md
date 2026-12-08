# 03 — SAIL e-Sushrut Functional Comparison

## Evidence status (read first)

| Source | Status |
|---|---|
| `https://www.bghcare.sailbsl.in/HISCitizenServices/.../PreRegistrationNewServlet` (public) | **NOT REACHABLE from this audit environment** — network proxy returned HTTP 403 on CONNECT. Not loaded. |
| `https://www.bghcare.sailbsl.in/AHIMSG5/hissso/logoutLogin` (staff SSO) | **Not accessed.** Behind authentication; no credentials supplied and no bypass attempted. |
| Earlier in-repo audit `docs/hms/audit/MASTER_HMS_AUDIT.md` | Secondary source. It describes SAIL workflows from public C-DAC/BGH material. **I could not independently confirm its SAIL claims**, so SAIL-side cells below are "reported", not "observed". |

SAIL is a functional benchmark only. No SAIL source, branding or data is used. Anything that needs a human with authorised SAIL access is marked **NEEDS HUMAN REFERENCE ACCESS**.

## Comparison matrix

Legend — SAIL column: *R* = reported by secondary source, *NV* = not verifiable. MEDORO column: evidence level **L1** compiled/linted, **L2** integration-tested on PG16 (passes in this session), **L3** browser E2E (see `09`).

| Feature | SAIL reference | MEDORO current (evidence) | Gap | Priority | Upgrade |
|---|---|---|---|---|---|
| Public pre-registration + online OPD appointment | R: citizen flow with slip | `/hospital/preregistration` + `/api/public/hospital/preregistration`, CSRF + rate limit, `PREREG-` slip + QR (L1; service in `preregistration/`) | Conversion-to-UHID at counter and OTP-verified lookup depth unverified; rate-limit IP bug fixed here | P1 | Add L2 test for slip→UHID conversion |
| Patient identity / UHID | R: central registration number | `UHID:<org>:<year>` sequence under row lock; duplicate scoring; approval-gated merge with history preserved (L2 `hms-phase1-2`) | ABHA scan-and-share live: **not live** (needs NHA credentials) | P1 (live ABDM P2) | ABDM sandbox after credentials |
| OPD, tokens, queue display | R: token QMS, display | slots, walk-in, priority tokens, `/hms/opd/display` (L2 `hms-phase3`) | Reschedule / no-show UI wiring: earlier audit claimed done; unverified in browser | P1 | L3 test |
| Doctor desk | R: SOAP, e-Rx, investigation orders | encounter service with versioned signed notes, e-Rx, orders (L2 `hms-phase3/4`) | No specialty templates found; referral model exists, medical certificate model not found | P1 | Template engine, certificates |
| Emergency / casualty | R: triage, MLC | `EmergencyVisit` triage + MLC flag; route is `POST` only (no list `GET`) | List/board API missing; ambulance dispatch only as service ticket | P1 | Add ER board endpoint |
| IPD / ADT | R: admit, bed, transfer, discharge | wards/beds with `FOR UPDATE` bed locks, transfer, discharge, rounds, handover (L2 `hms-phase6-10`) | No concurrency load evidence (see `10`) | P1 | k6 on staging |
| ICU | R: critical care charting | Only ICU ward types + critical-vitals flag + nursing entries | **No dedicated ICU module** (ventilation, I/O balance, device capture) | P2 | New ICU chart module |
| Nursing | R: MAR, I/O, handover | `NursingRecord`, `ClinicalShiftHandover` (ISBAR) | MAR scheduling/barcode scanning not verified | P1 | Verify/extend |
| Laboratory (LIS) | R: catalogue, barcodes, analyzer, QC | catalogue, samples+events, QC runs, result versions, critical alerts, SHA-256 report hash (L2) | Analyzer path tested with synthetic messages only; hardware NOT RUN | P1 | Hardware UAT |
| Radiology / PACS | R: orders, viewer | `RadiologyStudy`, viewer link page | No DICOM store / DICOMweb implementation in repo | P2 | Orthanc/DICOMweb adapter |
| OT | R: scheduling, checklist | rooms, schedules, WHO checklist gate | Anesthesia record, consumables, recovery not confirmed | P2 | Extend |
| Blood bank | R: donors, TTI, crossmatch | donors, units, TTI screen, crossmatch/issue, transfusion reactions (L2) | **Donor eligibility is set (`eligibleAfter`) but never enforced at collection** (grep: only written, never read) | P1 | Enforce interval |
| Pharmacy (hospital) | R: dispense, stock | `HospitalPharmacyDispense`, FEFO via core pharmacy, controlled-medicine ledger (L2) | Ward requisitions/returns not confirmed | P1 | Verify |
| Billing | R: tariffs, receipts, TPA | invoices, payments/refunds under row lock, immutable payments trigger, Razorpay webhook idempotency (L2) | Day-end/cashier closing and GST on hospital services not confirmed | P1 | Verify/extend |
| TPA / insurance | R: claims | provider master, claims with status transitions | Preauthorization, query management not confirmed | P2 | Extend |
| Stores / procurement | R: stores | `HospitalStore*` stock only | **No PO / GRN / vendor flow in HMS** | P2 | Reuse core purchasing |
| MRD | R: records, certificates | documents, birth/death append-only | Retention/legal-hold policies not found | P2 | Add |
| HR / roster | R: duty roster | `HmsStaffRoster` | Credential-expiry alerts, leave not in HMS | P2 | Integrate enterprise HRMS |
| Patient portal / mobile | R: patient desk | `/hms/portal/patient` is **staff-authenticated**; Flutter app is a 334-line scaffold | No real patient-facing authenticated portal | P2 | Build OTP portal |
| MIS | R: dashboards | `/hms/command-centre` | Metric correctness not independently re-derived | P2 | Reconcile with SQL |
| Interoperability | R: HL7/ABDM | FHIR R4 **read** bundle (`Patient`, `Encounter`, `Observation`, `DiagnosticReport`, `MedicationRequest`, `Condition`) | No OpenAPI, no write, no SMART/OAuth, no Practitioner/Organization/ImagingStudy etc. | P2 | See `11` |

## Honest conclusion

On the evidence available, MEDORO matches SAIL's *reported* breadth in registration, OPD, IPD, LIS, pharmacy and billing at integration-test level, and trails on ICU, procurement, PACS storage, real patient portal and live ABDM. A true parity statement requires a human with authorised SAIL access to walk the internal screens.
