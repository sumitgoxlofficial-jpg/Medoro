# PharmaFlow — Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Signed prescription does not appear on the dashboard | hospital has no active pharmacy; or outbox/scheduler not running | create the pharmacy in admin (the sweep job hands over waiting prescriptions); check `/api/cron/minute` is called and `SystemHeartbeat` |
| "No active PharmaFlow pharmacy is configured" in logs | same | same |
| Patient did not get the WhatsApp | WhatsApp not connected, patient opted out (STOP), or outside the 24-hour window without an approved template | HMS → WhatsApp; check `HmsNotification.status/error`; register a Meta template and enter its name on the PharmaFlow template; SMS fallback needs `SMS_PROVIDER` |
| "The last 4 digits … do not match" | patient record has another mobile | helpdesk books on the patient's behalf or updates the phone in Patients & EHR |
| Slot shows full though nobody booked | cancelled bookings release seats; a crashed request cannot leave a seat taken (same transaction) | adjust capacity in admin; verify with `PfBooking` rows |
| Token numbers restart or duplicate | they are per pharmacy, category and local day by design | — |
| "Counter X is assigned to another pharmacist" | counter assignment | reassign in admin or use a manager (override) account |
| Cannot dispense: payment pending | policy pay_before_dispense | collect payment, approve credit (override), or change policy |
| Cannot dispense: obsolete version | doctor amended the prescription | the replacement order is already in the queue; close this one |
| Stock shows free but preparation reports short | units reserved by another open order | see the order's reservations; cancel/no-show releases them; `reservationHours` expiry |
| Order stuck in `ready` with a sale already created | process died between sale and follow-up | the minute job `reconcileDispensing` completes it; check `PfOrderEvent dispensing_started` |
| Connector returns 401 | wrong/paused key | create a new connector key or resume the connector |
| Connector event quarantined | validation (unknown UHID, missing name) | fix data or enable patient creation, then Retry in Integration health |
| Display board shows "needs the pharmacy's display key" | missing/rotated key | create key in admin → Display & kiosk, open the URL shown |
| Live updates not refreshing | pooler drops LISTEN; proxy buffers SSE | set `DIRECT_URL` to a session connection; disable buffering for `/api/events` and `/api/v1/pharmacy/**/events` (polling continues meanwhile) |
| Razorpay payment taken but bill unpaid | webhook not configured | set the webhook URL and secret; the checkout callback also verifies server-side |
