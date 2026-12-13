# PharmaFlow — Integration guide

## Medoro HMS (built in)

No configuration. When a doctor signs a prescription on Doctor Desk (`createPrescription(signNow)` or
`signAndCompleteEncounter`), the outbox event `pharmaflow.PRESCRIPTION_FINALIZED` is written in the same transaction and
the hand-over runs immediately after commit. The order appears on the dashboard within a second; the patient receives
the booking link. Amendments (`POST /api/v1/prescriptions/{id}` with `action: "amend"`) create a new version; a prepared
order is superseded and recreated, an unprepared one is refreshed in place.

## External HMIS connectors (Mode A)

Create a connector in *Pharmacy Admin → HMIS connectors*. The API key is shown once (stored hashed). Formats:

| Kind | Send to | Body |
| --- | --- | --- |
| REST | `POST /api/v1/prescriptions/sync` or `/api/v1/integrations/webhooks/rest` | PharmaFlow JSON (see 04_API) |
| FHIR R4 | same endpoints, or `/api/v1/integrations/webhooks/fhir` | `Bundle` with `Patient` (identifier = UHID), `Practitioner` (identifier = registration no.), `MedicationRequest[]`, optional `Medication` |
| HL7 v2 | `Content-Type: text/plain` to `/api/v1/prescriptions/sync` or `/webhooks/hl7` | ORM^O01 / RDE^O11: MSH, PID (3 = UHID, 5 = name, 7 = DOB, 8 = sex, 13 = phone), ORC-12 (prescriber id^family^given), RXE/RXO per medicine, optional TQ1 |
| CSV | admin import (same JSON shape per row) | fallback for hospitals without interfaces |

Rules: `externalId` (+ `version`) is the idempotency key; patient is matched by UHID within the hospital's organisation
and created only if the connector allows it; the prescriber is matched by registration number (a profile is created
when unknown); medicines are matched by `medicineId` when supplied, otherwise the pharmacist maps the line to a stock item
during verification. A higher `version` for a known `externalId` is an amendment.

Outbound: `GET /api/v1/prescriptions/{id}` exposes versions and order states; `orderToMedicationDispense` builds a FHIR
`MedicationDispense` bundle for completed orders (used by the connector export). Existing HMS FHIR endpoints
(`/api/hms/v1/fhir/r4/*`) remain available.

## Failure handling

- Every inbound message is stored as a `PfIntegrationEvent` before processing. Validation failures are **quarantined**
  (with the reason), infrastructure failures are **failed**; both are listed under *Integration health* with a Retry
  button (`retryIntegrationEvent`). Nothing is dropped.
- The connector row records `lastEventAt`, `lastSuccessAt`, `lastError`; its status flips to `error` until the next success.
- Prescriptions marked sent that never produced an order are swept every minute (`sweepUnreceived`).
- Outbox events retry with backoff; after 5 attempts they are `failed` and shown for manual retry.
- WhatsApp failures fall back to SMS; the tracking link always works; the kiosk can print a slip.

## WhatsApp, SMS, payments

- WhatsApp: the hospital's existing Meta Cloud API connection (HMS → WhatsApp, `Integration` row). Business-initiated
  messages use the approved Meta template named on the PharmaFlow template; otherwise text is sent (valid inside the
  24-hour window). Delivery statuses and STOP/START opt-outs arrive on the existing webhook `/api/hms/v1/whatsapp/webhook`
  (signature-verified).
- SMS: `SMS_PROVIDER` / `OTP_PROVIDER` (MSG91, Twilio, HTTP gateway).
- Payments: Razorpay keys on the server (`RAZORPAY_*`). Patient checkout from the tracking page; the result is verified
  with Razorpay (`rzpConfirm`) and the webhook `/api/razorpay/webhook` settles independently and idempotently.
