# 04 — HMS Module Gap Analysis (modules A–T of the master prompt)

**Verification levels:** L1 compiles + lints · L2 integration-tested against PostgreSQL 16 (passes in this session) · L3 browser E2E (`09`).
**Classification rule used:** COMPLETE only if the whole prompt scope for the module is implemented *and* verified at L2+ with UI present. Because UI behaviour was verified at most by the E2E smoke in `09`, **no module is classed COMPLETE**; strong backends are marked `PARTIAL (substantial)`.

| # | Module | Class | Backend evidence | UI | Key gaps |
|---|---|---|---|---|---|
| A | Hospital administration | PARTIAL (substantial) | `org/service.ts`; org→hospital→building→department; ABAC; L2 | `/hms/admin` | Subscription/licensing for hospital product unverified; campus/branch ops hours unverified |
| B | Patient registration & identity | PARTIAL (substantial) | UHID, dup scoring, merge approval, consent, family access; L2 | `/hms/patients` | ABHA live **not live**; photo capture not found |
| C | OPD | PARTIAL (substantial) | slots, walk-in, tokens, queue; L2 | `/hms/opd` | cancel/reschedule/no-show UI wiring unverified |
| D | Doctor desk | PARTIAL | signed versioned notes, e-Rx, orders, referral | `/hms/doctor-desk` | specialty templates, medical certificates, differential-diagnosis fields not found |
| E | Emergency | PARTIAL | `EmergencyVisit`, triage, MLC | in IPD view | no list endpoint; emergency billing link unverified |
| F | IPD | PARTIAL (substantial) | admit, bed lock, transfer, discharge, rounds, diet, handover; L2 | `/hms/ipd` | readmission tracking unverified |
| G | ICU | **MISSING** (dedicated) | only ICU ward type + critical-vitals rule | — | whole module |
| H | Nursing | PARTIAL | nursing records, ISBAR handover | `/hms/ipd` | fall-risk, pressure-injury, wound-care structured forms not found |
| I | LIS | PARTIAL (substantial) | catalogue→sample→QC→result→verify→critical alert; L2 | `/hms/lis` | analyzer hardware NOT RUN; LOINC mapping partial |
| J | RIS / PACS | PARTIAL (thin) | `RadiologyStudy`, report/verify | PACS viewer link page | no DICOM/DICOMweb server integration |
| K | Operation theatre | PARTIAL | rooms, schedule, WHO gate; L2 | `/hms/clinical-ops` | anesthesia, consumables, recovery |
| L | Blood bank | PARTIAL | donor, unit, TTI, crossmatch, reactions; L2 | `/hms/clinical-ops` | **eligibility not enforced**; component separation, expiry alerts unverified |
| M | Hospital pharmacy | PARTIAL (substantial) | dispense + controlled ledger + interaction checks; L2 | `/hms/pharmacy` | ward requisitions/returns |
| N | Billing & finance | PARTIAL (substantial) | invoice/payment/refund atomic, immutable payments, gateway idempotency; L2 | `/hms/billing` | cashier day-end, GST for hospital lines, package billing unverified |
| O | TPA / insurance | PARTIAL (thin) | provider + claims | in billing | preauth, queries, settlement tracking |
| P | Inventory & procurement | **MISSING** in HMS (stock only) | `HospitalStore*` | `/hms/services` | PO, GRN, vendor, indent |
| Q | Medical records dept | PARTIAL (thin) | documents, history versioning, access log (immutable trigger) | partial | retention, legal hold, legal requests |
| R | HRMS | PARTIAL (thin) | `HmsStaffRoster`; enterprise HRMS exists separately in Medoro | — | not integrated: credentials expiry, leave, payroll |
| S | Patient portal & mobile | PARTIAL (thin) | public pre-registration; portal pages are staff-auth; Flutter scaffold | `/hospital/*`, `/hms/portal/*` | real patient auth, payments, reports, notifications |
| T | MIS | PARTIAL | `command/service.ts` | `/hms/command-centre` | KPI correctness not re-derived |

**Counts (20 modules):** COMPLETE 0 · PARTIAL 17 (of which 8 "substantial") · MISSING 2 (G, P) · BROKEN 0 observed · INSECURE 0 remaining (2 modules — blood bank, operations — had P0 defects, now fixed) · UNVERIFIED sub-features are listed per row.
