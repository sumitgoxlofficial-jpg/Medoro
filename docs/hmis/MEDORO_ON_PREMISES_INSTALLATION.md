# Medoro HMIS — On-premises installation

## Server sizing (starting points — validate with the hospital's own load test; no performance is guaranteed)
| Hospital | Concurrent staff | App+DB server | Storage | Notes |
|---|---|---|---|---|
| ≤100 beds | ≤60 | 8 vCPU, 32 GB RAM | 1 TB SSD (RAID 1) | single server |
| 100–500 beds | ≤300 | app: 8 vCPU/16 GB; DB: 16 vCPU/64 GB | DB 2 TB NVMe, objects 4 TB+ | separate DB host; streaming replica |
| 500+ beds | 300+ | 2+ app nodes behind proxy; DB 32 vCPU/128 GB | sized from imaging volume | PACS storage sized separately |
OS: Ubuntu 22.04/24.04 LTS or RHEL 9. Docker Engine 24+ with Compose v2. Gigabit LAN. UPS.

## Install
```bash
git clone https://github.com/sumitgoxlofficial-jpg/Medoro.git /opt/medoro && cd /opt/medoro
cp infra/onprem/hospital.env.example infra/onprem/.env && chmod 600 infra/onprem/.env   # fill every value
cp /path/from/medoro/licence.json infra/onprem/licence.json                              # signed HMIS licence
docker compose -f infra/onprem/docker-compose.hospital.yml --env-file infra/onprem/.env up -d --build
```
Offline site: build/pull images on a connected machine, `docker save` them, carry the tarball with the signed release manifest,
verify (`node scripts/hmis-release.mts verify <dir>`), then `docker load`.

## Validate
1. `docker compose … ps` — all healthy; `migrate` exited 0.
2. `https://hmis.<hospital>/api/ready` returns 200.
3. Open the HMIS host → setup wizard → create the Owner (hospital administrator) with TOTP.
4. `GET /api/hms/v1/platform` (as admin): licence `valid`, domains listed, flows all `allowed:false` unless configured.
5. Pull the network cable to the internet uplink; sign in, register a patient, book OPD — must work.
6. Run a backup and a **test restore** ([Backup & DR](MEDORO_BACKUP_DISASTER_RECOVERY.md)).

## Security notes
Only the proxy publishes ports (80/443). PostgreSQL, Redis and MinIO are internal to the compose network and require
passwords (compose refuses to start without them).

Status: compose file validated with `docker compose config`; a full boot on a clean server has **not** been run in CI.
