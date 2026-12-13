# PharmaFlow — Test report

Run on 2026-12-13 against PostgreSQL 16.15 (local), Node 22, pnpm 10. Commands: `pnpm lint`, `pnpm typecheck`,
`pnpm test` (Vitest: unit tests under `src/**`, database integration tests under `tests/integration/**`).

| Suite | Scope | Result |
| --- | --- | --- |
| `src/domain/pharmaflow/pharmaflow.test.ts` (unit) | order/token state machines and payment gate; settings defaults, operating hours, slot generation, collect-now cut-off by local time; token labels; availability classification; GST-in-MRP maths and bill lines; default templates per language and rendering; contract validation; FHIR R4 bundle reader; HL7 v2 RDE reader | 13 passed |
| `tests/integration/pharmaflow.test.ts` (database) | see scenarios below | 8 passed |
| Whole repository (`pnpm test`) | 272 files / 1,699 tests including the existing HMS, inventory, billing, WhatsApp and demo suites | 1,698 passed; the one failure (HMS role count after adding three PharmaFlow roles) was fixed and the file re-run: passed |
| `pnpm typecheck` | whole project | 0 errors |
| `pnpm lint` (PharmaFlow paths and touched HMS files) | ESLint incl. React compiler rules | 0 errors, 0 warnings |
| `next build` | production build (NODE_OPTIONS=--max-old-space-size=8192) | passed; all 34 API routes and 12 screens registered. the Dockerfile heap was raised from 3 GB to 4 GB because the type-check step ran out of memory at 3 GB after PharmaFlow was added (verified locally at 4 GB) |

## Integration scenarios (real database, real transactions)

1. **Hand-over exactly once.** A signed prescription is handed over three times concurrently and once more by the outbox
   worker: one order, one notification with the booking link, prescription marked received.
2. **Full NOW journey.** Patient view masks the name; wrong mobile digits refused; booking issues token `G-001`; double
   booking refused; counter `call_next` moves to verifying; dispensing and billing before verification refused;
   verification raises the controlled-medicine alert; preparation reserves 4 FEFO units; READY notifies the patient;
   dispensing before payment refused (policy); bill = Σ MRP with GST computed; the same payment key twice → one
   receipt; controlled medicine without witness refused; dispensing twice with one key → one sale; batch quantities
   drop by exactly the dispensed units; order, prescription lines, dispense record, H1 register, audit, access log and
   tracking timeline all updated; tracking payload contains no UHID or phone.
3. **Slots and scheduling.** Three patients book the last seat concurrently → exactly one succeeds, `booked = 1`;
   reschedule moves the seat; patient cancel frees it and reopens the prescription; the scheduler promotes a scheduled
   order into the queue when its preparation window opens.
4. **Tokens and stock under contention.** Three simultaneous walk-ins → three distinct tokens; three orders wanting 12
   units of a 6-unit stock prepared at the same instant → reservations total exactly 6 (4, 2, 0); fully-short order
   cannot be marked ready; partial supply needs an approval note; cancel/no-show release reservations; the display board
   never contains a patient name and refuses a wrong display key.
5. **Amendment.** Amending a prescription whose order is in preparation supersedes the order, releases its stock,
   snapshots version 1, and the replacement order carries version 2 with the new quantities.
6. **External connector.** REST import creates patient, prescriber, prescription and order; the same message again is a
   duplicate; an invalid message is quarantined with its reason.
7. **Permissions and scope.** A receptionist cannot verify, dispense or change settings; another tenant cannot read the
   dashboard; an unknown tracking id is rejected.
8. **Jobs and analytics.** A ready order past its grace period becomes a no-show with reservations released; analytics
   report the real dispensed count, no-shows, processing time and collected revenue.

## Not covered by automated tests in this run

- Browser end-to-end tests for the PharmaFlow screens (the repository's Playwright suite was not extended).
- Live WhatsApp delivery, SMS delivery and Razorpay capture (need connected provider accounts); their failure paths and
  idempotent settlement are covered by unit/integration logic, not by live calls.
- Load/performance testing and backup-restore drills for PharmaFlow data (procedures documented in 14_BACKUP_AND_RECOVERY).
