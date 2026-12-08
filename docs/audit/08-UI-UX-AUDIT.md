# 08 — UI/UX Audit

**Method:** production build served locally; authenticated as the E2E owner; screenshots at 1440×900 and 390×844 of `/hms`, `/hms/opd`, `/hms/doctor-desk`, `/hms/lis` (screenshots were reviewed, not committed). Only OPD and Doctor Desk were examined closely; LIS and the other 12 pages were captured but **not reviewed in detail**. No accessibility tooling (axe/Lighthouse) was run, so **no WCAG conformance claim is made**.

## Observed (verified in screenshots)

| ID | Sev | Observation | Where |
|---|---|---|---|
| UX-1 | Medium | **Duplicate page header on every reviewed screen**: the shell renders a title banner ("OPD & Appointment Queue" / "Doctor Consultation Desk") and the page then renders a second, larger banner with nearly the same title. Wastes ~170 px of the first viewport and adds noise for a high-frequency clinical screen | `/hms/opd`, `/hms/doctor-desk` (desktop + mobile) |
| UX-2 | Medium | **"TV Queue Display →" button wraps onto 4 lines** in the toolbar on desktop | `/hms/opd` |
| UX-3 | High (mobile) | **Primary action "Book / Walk-In" is clipped off the right edge** at 390 px; the tab row also overflows ("Pre-Reg Slips (0)" cut). The main reception action is hard to reach on phones/tablets | `/hms/opd` mobile |
| UX-4 | Medium | **Hard-coded status indicators**: sidebar chip `PostgreSQL · Sync OK` with a green dot and header `Live` are static strings, not tied to `/api/ready` or sync state. A clinical UI should not assert health it does not measure (master prompt rule 8) | `src/components/hms/hms-shell.tsx:347`, `:474` |
| UX-5 | Low | Decorative floating icons/gradients behind content add visual noise; not wrong, but conflicts with "low cognitive load" | all |
| UX-6 | Info | Positives: collapsible grouped sidebar, global patient search with `F2`, EN/हिंदी toggle, breadcrumb, helpful empty states with a next action ("Go to OPD & Queue →") | all |

## Not assessed

Role dashboards were added after this audit (see `09`); HospitalAdmin / MedicalSuperintendent / Owner keep the organisation overview and were not re-reviewed visually. Doctor-desk with a real encounter (no seed data in the E2E DB — `Encounters (0)`), patient-facing mobile flow, keyboard/screen-reader behaviour, colour contrast, Hindi coverage beyond the toggle.

## Recommended fixes

1. Remove one of the two headers (keep the page's, drop the shell banner, or vice-versa).
2. `whitespace-nowrap` + allow toolbar to wrap as a group; make primary action sticky/visible on mobile.
3. Wire the status chips to `/api/ready` or remove them.
4. Run axe-core inside the Playwright suite for the 16 HMS routes.
