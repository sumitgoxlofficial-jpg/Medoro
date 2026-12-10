# Medoro HMIS on a hospital-owned server

Files:
- `docker-compose.hospital.yml` — PostgreSQL, Redis, MinIO, migrate job, HMIS app and a Caddy reverse proxy. Only the proxy
  publishes ports; every password is required (compose refuses to start without it).
- `Caddyfile.hospital` — TLS for the hospital's own sub-domains (`TLS_MODE` = internal | acme | files).
- `hospital.env.example` — copy to `.env` here and fill in.
- `sync-worker.mjs` — optional hybrid sync to a hospital-controlled node.

Install, offline packages, validation and sizing: [docs/hmis/MEDORO_ON_PREMISES_INSTALLATION.md](../../docs/hmis/MEDORO_ON_PREMISES_INSTALLATION.md).
Domains and certificates: [docs/hmis/MEDORO_DOMAIN_AND_SSL_SETUP.md](../../docs/hmis/MEDORO_DOMAIN_AND_SSL_SETUP.md).
