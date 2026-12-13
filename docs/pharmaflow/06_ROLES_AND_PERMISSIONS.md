# PharmaFlow — Roles & permission matrix

Permissions are HMS permissions (`src/domain/hms/permissions.ts`), resolved from the user's role template plus per-user
grants/revokes, and checked in every domain function together with the hospital/department scope
(`UserHospitalAccess`). Hiding a button never grants or denies anything.

| Permission | Meaning |
| --- | --- |
| hms.pharmaflow.view | See orders, queues, counters, reports of pharmacies in scope |
| hms.pharmaflow.operate | Verify (with hms.pharmacy.dispense), prepare, call tokens, mark ready, run a counter |
| hms.pharmaflow.billing | Raise bills, collect payments, reconcile; refunds also need hms.billing.refund |
| hms.pharmaflow.helpdesk | Walk-in bookings, tokens, reschedule/cancel bookings, kiosk, tracking links |
| hms.pharmaflow.override | Substitutions, cancelling prepared orders, reassigning tokens, hospital credit, discounts above cap |
| hms.pharmaflow.manage | Pharmacies, counters, categories, slots, templates, payment policy, connectors, display key |
| hms.pharmacy.dispense | Dispense (deduct stock); required with operate for verification and dispensing |
| hms.pharmacy.controlled | Schedule H1 / X / NDPS dispensing (witness, register) |
| hms.encounter.sign | Prescriber: amend or cancel a signed prescription |

## Role templates

| Role | view | operate | billing | helpdesk | override | manage | dispense | controlled |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Medoro Super Admin (staff console) | — tenants, licences, modules; no patient data by default | | | | | | | |
| Owner / MedicalSuperintendent | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| HospitalAdmin | ✔ | | | | | ✔ | | |
| PharmacyManager | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Pharmacist | ✔ | ✔ | | | | | ✔ | ✔ |
| PharmacyBillingOperator | ✔ | | ✔ (+refund) | | | | | |
| PharmacyHelpdesk / Receptionist | ✔ | | | ✔ | | | | |
| BillingClerk | ✔ | | ✔ | | | | | |
| Doctor | prescriber feedback on own prescriptions, amend/cancel own | | | | | | | |
| Patient | own order only, through the tracking id (no login) | | | | | | | |

Server-side checks that go beyond permissions: a pharmacist may only operate a counter assigned to them (or unassigned)
unless they have override; a doctor may only amend their own prescriptions unless they have hms.org.manage; a kiosk
cannot create a prescription (manual entry needs dispense + operate + a verification note); patients confirm booking
changes with the last 4 digits of their registered mobile when the pharmacy requires it.
