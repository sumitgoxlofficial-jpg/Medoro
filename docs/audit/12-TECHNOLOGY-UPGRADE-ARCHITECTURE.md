# 12 — Technology Upgrade Architecture

**Principle:** keep what works (master prompt rules 16–17). The current stack already meets most of the "target architecture".

| Target (prompt §8) | Current state (verified) | Decision |
|---|---|---|
| TypeScript, React, Next.js | Next 16.4.6 / React 19.3.1 / strict TS; `tsc` clean | **Keep** |
| Modular backend | modular monolith: `src/domain/*` with Zod contracts | **Keep**; no microservices |
| REST + OpenAPI | REST yes; OpenAPI none | **Add**: generate OpenAPI from Zod contracts |
| PostgreSQL, ACID, FKs | PG16, 265 FKs, 849 indexes, row-lock transactions | **Keep** |
| Migrations | Prisma, 117, additive | **Keep**; add rollback rehearsal in CI |
| Redis / cache | `src/server/cache.ts` (Upstash REST + in-memory fallback) | **Keep**; confirm invalidation |
| Outbox / events | `HmsOutboxEvent` + `outbox.ts` + cron relay | **Keep**; add dead-letter + idempotent-consumer test |
| Job queue | cron-driven | Adequate now; revisit with load data |
| Object storage / malware scan | `FileObject` vault, envelope encryption | scanning **UNVERIFIED** |
| Tracing / monitoring | `/api/health`, `/api/ready`, Prometheus `/api/metrics`, JSON logs; no OpenTelemetry | Add traces if SLOs require |
| Tenant isolation | app-level only | **Add DB-level backstop** (staged RLS via existing `withTenant` + non-owner role) — the highest-value hardening |
| FHIR / HL7 / DICOMweb | partial FHIR export only | see `11` |
| IaC / environments | Dockerfile, compose, render.yaml, vercel.json | staging/prod separation **UNVERIFIED** |

## What this audit actually changed in the architecture

Nothing structural. Only: four service functions now enforce tenant+hospital scope; one route uses the shared client-IP resolver; one regression test file. This is deliberate: the risk-weighted priority was closing P0 defects, not introducing technology.
