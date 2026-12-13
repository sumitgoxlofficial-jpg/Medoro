# PharmaFlow — Administrator manual (`/pharmacy/admin`)

| Tab | Settings |
| --- | --- |
| Hours & booking | Operating hours per weekday, holidays, timezone; immediate-queue rules (offer collect-now, closing cut-off, maximum waiting); slots (length, default capacity, horizon days, prepare-ahead minutes); cancellation window; maximum reschedules; no-show grace; booking-link validity; mobile-digit confirmation; waitlist. Queue: auto-assign counters, delay threshold, default service time, reservation lifetime. Pharmacy name and active flag. |
| Counters & categories | Categories (code, name, token prefix, priority rank 1–9, default); counters (number, name, served categories, max workload, average service time, assigned pharmacist, retire/restore); staff operational roles. |
| Collection slots | Generate slots for a range; change capacity (never below booked); open/close individual slots. |
| Notifications | Channels (WhatsApp, SMS, email), languages, reminder lead time, hospital display name; message templates per event, channel and language with placeholders; approved Meta template names for business-initiated WhatsApp. |
| Payment policy | pay before dispense / pay at counter / credit allowed; online payment on/off; partial supply on/off; operator discount cap; invoice prefix. |
| Display & kiosk | Voice announcements, theme, announcement languages, patient instructions; create/rotate the display key (shown once). |
| HMIS connectors | Create REST / FHIR / HL7 / CSV connectors (API key shown once), pause/resume, integration health with retry of failed events. |

Permissions needed: `hms.pharmaflow.manage` (HospitalAdmin, PharmacyManager, Owner). Every change is written to the
hash-chained audit trail with the user and time. Settings are per pharmacy branch; nothing applies across hospitals.

Capacity planning: slot capacity × slots per day is the scheduled throughput; `maxNowQueue` caps the immediate queue;
counter `maxWorkload` and measured service times drive counter allocation and estimated waits.
