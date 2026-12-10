# Medoro HMIS — Testing strategy

| Level | Tool | Location | Runs against |
|---|---|---|---|
| Unit | Vitest | `src/**/*.test.ts` (HMS: `src/domain/hms/*.test.ts`, `platform/platform.test.ts`) | pure code + PostgreSQL 16 test DB |
| Integration | Vitest | `tests/integration/**` | PostgreSQL (`TEST_DATABASE_URL`) |
| E2E | Playwright | `e2e/50-hms.spec.ts`, `51-hms-role-logins.spec.ts`, `52-hms-doctor-booking.spec.ts` | production build + migrated DB |
| Load | k6 / Vitest load config | `tests/load/` | staging |
| Deployment | `docker compose config`, manual install checklist | `infra/onprem` | clean VM |

## Run
```bash
pnpm prisma migrate deploy        # against TEST_DATABASE_URL
pnpm test                         # unit + integration
pnpm lint && pnpm typecheck
pnpm build && pnpm test:e2e       # needs server env (see README)
```

## What this change added
`src/domain/hms/platform/platform.test.ts` — 20 tests: hostname validation; domain config parsing and conflicts; subdomain and
path routing; patient portal cannot reach `/hms` or `/api/hms`; DNS TXT tokens; licence signature/tamper; licence never blocks
clinical work (valid/grace/expired/missing/invalid/no key); release signature, checksum mismatch, path traversal; update gating;
data flows default-deny and no clinical sync to Medoro; telemetry scrubbing; cross-tenant guards.

## Results of this audit
See the PR description for the exact command output. Tests not run here: Playwright E2E (needs a production build and
server environment), load tests, deployment on a clean server, real DNS/TLS, device integrations.

## Required before production (acceptance)
Per brief §21: every listed E2E workflow, cross-tenant tests per API route, restore test, offline test (uplink unplugged),
signed update + rollback on a clean VM, penetration test (IDOR, auth bypass, upload, XSS, SQLi).
