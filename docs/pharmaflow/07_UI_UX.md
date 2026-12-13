# PharmaFlow — UI/UX implementation

Design direction: clean white surfaces, Medoro teal (`#0B5E5B`) and soft green accents, IBM Plex typography, high
contrast, large touch targets on the kiosk, display and patient pages, restrained motion (the teal page header only).
Every screen has loading (server render), empty, error (toast with the server's sentence), offline (live indicator) and
success states. Staff screens refresh themselves through `useLive` (SSE); patient and display screens through
`usePublicLive` (SSE + polling + visibility catch-up).

| Experience | Route | Audience | Notes |
| --- | --- | --- | --- |
| Pharmacist command centre | `/pharmacy/dashboard` | pharmacists, managers | 12 KPIs, sections A–K (new, collect now, scheduled today/tomorrow, verification, preparation, ready, billing pending, history, exceptions, inventory alerts), search and filters (department, doctor, priority, counter, booking type, date range), counter open/pause/close |
| Order workstation | `/pharmacy/orders/[id]` | pharmacists, billing | patient & prescription, allergies, safety alerts with sources, medicine table with live stock, verification form (map/withhold/substitute), preparation with shortages, bill & payment panel, identity check & dispense, history |
| Counter console | `/pharmacy/counters/[counterId]` | one counter | current token, up next, ready queue, scheduled, delayed; Call next / Call collection / Recall / Skip / Requeue / Arrived / Reassign; counter status |
| Helpdesk & kiosk | `/pharmacy/kiosk/[pharmacyId]` | helpdesk, reception | tablet-first search (UHID / mobile / name), issue token, book slot, copy tracking link, print slip, authorised paper-prescription entry |
| Waiting-area display | `/pharmacy/display/[pharmacyId]?key=…` | TV | full-screen, light/dark, now-calling cards with counter number, ready list, counters, voice announcements in configured languages, tokens only |
| Admin | `/pharmacy/admin` | hospital admin, pharmacy manager | hours & booking, counters & categories, staff, slots, notifications & templates, payment policy, display & kiosk, HMIS connectors & integration health, new pharmacy branch |
| Reports | `/pharmacy/reports` | managers | times, throughput, quality, revenue, cashier reconciliation |
| Patient booking | `/pharmacy/book/[token]` | patient (mobile) | prescription summary with medicine availability, Collect now / later today / tomorrow / another day, EN/HI toggle, phone-digit confirmation, reschedule/cancel |
| Patient tracking | `/pharmacy/track/[secureId]` | patient (mobile) | big token, status text, counter, queue position & wait, medicines, bill & online payment, progress, sound/vibration/browser alerts |
| Print slip | `/pharmacy/print/[id]` | helpdesk | token slip for patients without a phone |
| Doctor | Doctor Desk + `/api/v1/pharmacy/feedback` | doctors | amend/cancel signed prescriptions; dispensing feedback |
| Super admin | Medoro staff console | Medoro | tenants, licences, modules (existing) |

Localisation: patient pages ship English and Hindi; notification templates have EN/HI defaults and per-pharmacy
overrides in any language; the display announces in the configured languages through the browser's speech synthesis.
Public pages are `noindex` and carry no PII beyond a masked first name.
