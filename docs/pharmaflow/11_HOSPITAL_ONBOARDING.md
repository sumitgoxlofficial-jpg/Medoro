# PharmaFlow — Hospital onboarding guide

1. **Tenant & hospital.** The hospital exists as a Medoro tenant with a `HospitalOrganization` and at least one
   `Hospital` (HMS → Admin). Mode A hospitals get the same, with doctors and patients created by the connector.
2. **Inventory branch.** Confirm the hospital's `Branch` holds the pharmacy's stock (medicine master, batches with
   expiry, GST, MRP). PharmaFlow dispenses from this branch.
3. **Pharmacy branch.** `/pharmacy/admin → New pharmacy branch`: hospital, inventory branch, code, name, location.
   Starter categories (General, Senior Citizen, Priority, Emergency, Scheduled Collection) and one counter are created.
4. **Hours, booking, payment.** Set operating hours, holidays, slot length, capacity, horizon, cancellation window,
   no-show grace, payment policy, discount cap. Generate collection slots for the next week (the nightly job keeps the
   horizon filled).
5. **Counters & staff.** Add counters, choose which categories each serves, assign pharmacists. Give users the HMS roles
   Pharmacist, PharmacyManager, PharmacyBillingOperator, PharmacyHelpdesk (HMS → Admin & IAM).
6. **Notifications.** Connect WhatsApp (HMS → WhatsApp), choose channels and languages, review templates; register
   approved Meta templates for business-initiated messages and enter their names.
7. **Display & kiosk.** Create the display key and open `/pharmacy/display/<id>?key=…` on the TV in full screen; open
   `/pharmacy/kiosk/<id>` on the helpdesk tablet.
8. **Integration (Mode A only).** Create a connector, hand the API key to the HMIS vendor with 08_INTEGRATION.md, send a
   test prescription, confirm it appears under *New prescriptions* and that a quarantined bad message shows in
   *Integration health*.
9. **Pilot.** Run the acceptance script in 18_READINESS_REPORT.md with real users: sign → book NOW → verify → prepare →
   bill → pay → ready → dispense; repeat for a scheduled slot, tomorrow, a walk-in, a shortage, a cancellation and an
   amendment. Check reports show the real figures.
