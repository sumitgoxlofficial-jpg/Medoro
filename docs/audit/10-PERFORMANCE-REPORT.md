# 10 — Performance Report

## Status: NOT RUN

No load test was executed. **No throughput, latency, error-rate or capacity figure is claimed.**

| Item | State |
|---|---|
| k6 profile `tests/load/hms-1000-bed-k6.js` | exists; **k6 is not installed** in this environment and the target (staging hardware) is unavailable |
| `tests/load/sale-commit.load.ts` (`pnpm test:load`) | pharmacy sale path, not HMS; not run |
| 100 / 500 / 1,000 concurrent users | proposed test levels only — not supported capacity |

## Only measured timings (not performance evidence)

| Measurement | Value |
|---|---|
| 117 migrations on empty PG16 | 2.7 s |
| Full Vitest suite | 420 s |
| 16 HMS routes in the Playwright smoke | each loaded within the 30 s navigation timeout; the whole authenticated test took 6.6 s |

## Required before any capacity statement
1. Run k6 on staging with production-like hardware and **synthetic** patients (≥100k).
2. Targeted concurrency tests: simultaneous bed allocation (`FOR UPDATE` path), invoice payment + callback retry, UHID sequence under contention, appointment slot booking.
3. Capture `pg_stat_statements`, p50/p95/p99, error rate, CPU/RAM; analyse `EXPLAIN` on appointment, lab-order and invoice listing queries (849 indexes exist but no plan analysis was done).
Never run these against live hospital data.
