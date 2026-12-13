# PharmaFlow — Environment & configuration

PharmaFlow uses the Medoro environment (`.env.example`). Relevant variables:

| Variable | Used for |
| --- | --- |
| DATABASE_URL, DIRECT_URL | PostgreSQL (DIRECT_URL for LISTEN/NOTIFY realtime behind a pooler) |
| SESSION_SECRET, HOST_KEY | sessions; sealing of integration secrets (WhatsApp token) |
| APP_URL | absolute links in WhatsApp/SMS messages (`/pharmacy/book/…`, `/pharmacy/track/…`) |
| CRON_SECRET | host-cron access to `/api/cron/minute` and `/api/cron/tick` (hand-over, notifications, reminders, no-shows) |
| WA_APP_ID, WA_APP_SECRET, WA_CONFIG_ID, WA_GRAPH_VERSION | Meta WhatsApp Cloud API (connected per hospital in HMS) |
| OTP_PROVIDER / SMS_PROVIDER (+ provider keys), SMS_TEMPLATE_ID | SMS fallback |
| MAIL_PROVIDER (+ keys) | email channel when enabled |
| RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET | online patient payments |
| HMIS_DOMAINS | hospital-owned domains; the `patient` portal allows `/pharmacy/track`, `/pharmacy/book` |

Nothing secret reaches the browser: tokens, keys and database credentials stay server-side; the client receives only
the Razorpay key id and the order id for checkout.

## Per-pharmacy settings (`PfPharmacy.settings`, edited in `/pharmacy/admin`)

| Group | Keys |
| --- | --- |
| operatingHours, holidays | opening hours per weekday; closed days |
| booking | allowNow, nowCutoffMinutes, maxNowQueue, slotMinutes, maxPerSlot, horizonDays, prepLeadMinutes, cancelWindowMinutes, maxReschedules, noShowGraceMinutes, bookingLinkHours, requirePhoneLast4, allowWaitlist |
| payment | policy (pay_before_dispense / pay_at_counter / credit_allowed), allowOnline, allowPartialFulfilment, discountCapPct, invoicePrefix |
| notifications | whatsapp, sms, email, defaultLanguage, languages, reminderMinutesBefore, hospitalDisplayName |
| queue | autoAssignCounter, delayThresholdMinutes, defaultServiceMinutes, reservationHours |
| display | voice, theme, languages, instructions |

Categories, counters, staff, slots, templates and connectors are rows, not settings, and are also tenant-specific.
