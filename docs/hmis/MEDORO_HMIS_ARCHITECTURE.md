# Medoro HMIS — Architecture

## Stack (existing, retained)
Next.js 16 App Router (server components, server actions, route handlers) · React 19 · TypeScript strict · Prisma 6 ·
PostgreSQL 16 · Zod · Vitest · Playwright. Optional Redis (`src/server/cache.ts`, in-memory fallback), MinIO for
documents/images, Caddy reverse proxy, Ollama for local drafting assistance. Edge agent for devices: `agent/` (.NET).

## Layers
```
Browser / desktop (Tauri) / PWA
  └─ src/proxy.ts            CSP nonce, security headers, hospital-domain routing & portal separation
      ├─ src/app/hms/*        pages + server actions (runHms → requireHmsCtx)
      ├─ src/app/api/hms/v1/* REST handlers (hmsApi → authorizeHms)
      └─ src/domain/hms/*     domain services: org, patient, opd, encounter, lis, pharmacy, ipd, clinical-ops,
                              billing, operations, command, fhir, sync, platform
          └─ src/server/*     db (Prisma), audit (hash-chained), auth/session, vault, cache, cron, outbox relay
              └─ PostgreSQL   tenantId on every HMS row; append-only triggers for payments/audit
```
Background work runs in-process via `src/server/cron.ts` (outbox relay, notifications, backups); no external queue is required,
which keeps single-server hospital installs simple.

## Platform module (`src/domain/hms/platform`)
| File | Responsibility |
|---|---|
| `domain-routing.ts` | parse `HMIS_DOMAINS`, validate hosts, resolve hospital+portal, DNS TXT ownership tokens |
| `hmis-licence.ts` | Ed25519 licence verified offline; capabilities never block clinical work |
| `release-manifest.ts` | signed manifests, SHA-256 artifact checks, update gating (approval, schedule, verified backup) |
| `data-flow.ts` | default-deny outbound flows, PHI scrubbing for telemetry |
| `tenant-guard.ts` | cross-tenant denial helpers |

## Control plane vs hospital plane
- **Hospital plane** (this app, per deployment): all clinical, financial and staff data. Must work without the control plane.
- **Control plane** (Medoro, `medoro.in`): partner applications, deployment registry, licence and release signing.
  Today: licence signing exists for pharmacy (`src/lib/licence.ts`) and HMIS (`scripts/hmis-release.mts`); hospital-partner
  registry UI is Missing (see roadmap).

See also [Multi-tenant](MEDORO_MULTI_TENANT_ARCHITECTURE.md), [Hybrid](MEDORO_HYBRID_DEPLOYMENT.md).
