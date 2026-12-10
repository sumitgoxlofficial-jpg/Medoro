# Medoro HMIS — Deployment guide

| | A. Medoro cloud | B. Hospital server | C. Hospital DC / private cloud | D. Hybrid |
|---|---|---|---|---|
| Who runs servers | Medoro | Hospital | Hospital | Hospital (core) + Medoro (approved services) |
| Database | Medoro PostgreSQL (shared or dedicated) | Hospital | Hospital | Hospital |
| Encryption keys | Medoro KMS / vault | Hospital | Hospital | Hospital |
| Backups | Medoro, copy to hospital on request | Hospital | Hospital | Hospital |
| Domain | `*.medoro.in` or hospital domain | Hospital domain | Hospital domain | Hospital domain |
| Internet needed for core work | Yes | No | No | No |
| How | `render.yaml` / `vercel.json` / root `docker-compose.yml` | `infra/onprem/docker-compose.hospital.yml` | same images; Kubernetes manifests not yet provided | B/C + `HMIS_DATA_FLOWS` |

Every model runs the same images built from the root `Dockerfile` and the same migrations. Hospital differences are only
environment variables and in-app configuration.

Detailed steps: [On-premises installation](MEDORO_ON_PREMISES_INSTALLATION.md), [Domain & SSL](MEDORO_DOMAIN_AND_SSL_SETUP.md),
[Hybrid](MEDORO_HYBRID_DEPLOYMENT.md), [Production](MEDORO_PRODUCTION_DEPLOYMENT.md).

**Kubernetes:** not provided. Use Compose on one or two servers unless the hospital needs HA beyond PostgreSQL streaming
replication; Helm charts are a roadmap item, not a current capability.
