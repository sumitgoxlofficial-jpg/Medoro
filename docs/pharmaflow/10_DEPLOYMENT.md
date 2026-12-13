# PharmaFlow — Docker & production deployment

PharmaFlow ships inside the Medoro image; there is no extra service. Follow the existing guides
(`docs/DEPLOYMENT.md`, `docs/hmis/MEDORO_HOSPITAL_DEPLOYMENT_GUIDE.md`, `docs/hmis/MEDORO_ON_PREMISES_INSTALLATION.md`)
and add the PharmaFlow steps below.

## Any deployment

1. Apply migrations: `pnpm prisma migrate deploy` (Docker: the `migrate` service runs it before the app starts).
2. Make sure the minute scheduler runs: self-hosted containers run it in-process; on Render an outside scheduler (or a Render
   cron job) calls `GET /api/cron/minute` every minute with `Authorization: Bearer $CRON_SECRET`. Without it, hand-over still happens
   immediately on sign, but reminders, no-shows, delays and retries wait.
3. Set `APP_URL` to the public address patients will open.
4. Optional: connect WhatsApp (HMS → WhatsApp), SMS provider, Razorpay, and point the Razorpay webhook at
   `/api/razorpay/webhook`.
5. Verify `GET /api/ready` and open `/pharmacy/admin` as a hospital administrator.

## Docker Compose (hospital-owned server / on-premise)

```bash
cp .env.example .env            # set POSTGRES_PASSWORD, SESSION_SECRET, HOST_KEY, APP_URL
docker compose up -d --build    # http://<server>:3000
docker compose --profile https up -d --build   # https://<MEDORO_HOST> through Caddy
```

The compose stack is PostgreSQL 16 + one-shot migrate job + app (+ Caddy). Data lives in the `pgdata` and `appdata`
volumes. Backups: `docs/BACKUP_AND_RECOVERY.md` and 14_BACKUP_AND_RECOVERY.md.

## Hospital-owned domains

`HMIS_DOMAINS` maps hospital hosts to portals. The `patient` portal permits `/pharmacy/track`, `/pharmacy/book` and
`/api/v1/pharmacy/tracking`, so `patient.examplehospital.in/pharmacy/track/…` works while the staff application stays on
the `hmis` host.

## Local operation (on-premise)

Dispensing, queueing, verification, billing and the display board need only the local database and LAN. Internet is
needed for WhatsApp, SMS, Razorpay and the central licence check-in (which tolerates outages per the HMIS licence
policy). Patients on the hospital Wi-Fi reach their tracking page through the LAN address in `APP_URL`; helpdesk prints
slips for everyone else. Offline operation of the full UI without the server is **not** provided.

## Render notes

The Render service builds the root Dockerfile; the Next build runs with a 4 GB Node heap (raised for PharmaFlow). Free
instances sleep when idle, which pauses the in-process scheduler and SSE streams: for a pilot use a paid instance or an
outside pinger (`docs/RENDER_CLOUDFLARE.md`). Patient pages fall back to polling while a stream reconnects.

## Scaling notes

Several app servers may share one database: tokens, slots and reservations are serialised in Postgres; realtime fan-out
goes through `pg_notify`, so every server sees every change. Long-lived SSE connections should bypass buffering proxies
(`X-Accel-Buffering: no` is set).
