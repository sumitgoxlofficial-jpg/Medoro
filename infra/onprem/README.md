# Medoro On-Premise Hospital Server & Hybrid Cloud Sync

This directory packages the on-premise hospital deployment profile for resilient LAN operation (surviving WAN outages) with deterministic SHA-256 delta synchronization to the Medoro Cloud Management Platform.

## Components
- **PostgreSQL 16 (`postgres`)**: Hosts all HMS clinical tables with Row-Level Security and append-only triggers.
- **MinIO (`minio-pacs`)**: S3-compatible DICOM imaging & medical document store.
- **Ollama (`ollama-local-ai`)**: Optional air-gapped local LLM runtime pointed to via `MEDORO_LOCAL_AI_URL`.
- **HMS Server (`hms-server`)**: Runs Next.js HMS + REST APIs (`/api/hms/v1/*`).
- **Sync Worker (`sync-worker.mjs`)**: Pushes/pulls `HybridSyncBatch` payloads to `/api/hms/v1/sync` with `clinical_append_only` conflict rules.

## Start Locally on Hospital LAN
```bash
docker compose -f infra/onprem/docker-compose.hospital.yml up -d
```
