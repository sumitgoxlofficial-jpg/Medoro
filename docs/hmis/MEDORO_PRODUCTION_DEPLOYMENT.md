# Medoro HMIS — Production deployment checklist

## Before go-live
- [ ] Secrets generated on the server (`openssl rand -base64 48`), unique per hospital; `.env` mode 600; never in git.
- [ ] `SESSION_SECRET` ≠ `HOST_KEY`; recovery kit printed and stored in two places.
- [ ] TLS valid for every host in `HMIS_SITES`; HSTS on.
- [ ] Only 80/443 exposed; DB/Redis/MinIO internal; SSH key-only; firewall.
- [ ] `HMIS_DATA_FLOWS` reviewed and signed off by the hospital (empty = nothing leaves).
- [ ] Licence installed; `GET /api/hms/v1/platform` shows `valid`.
- [ ] Admin accounts have TOTP; default roles reviewed against the [RBAC matrix](MEDORO_RBAC_PERMISSION_MATRIX.md).
- [ ] Backup schedule on; **test restore done and recorded**.
- [ ] Offline test passed (internet uplink unplugged).
- [ ] NTP configured (audit timestamps, TOTP, CERT-In).
- [ ] Monitoring: `/api/ready` probe, disk, DB connections, backup age, certificate expiry.
- [ ] UAT signed (`docs/hms/SECURITY_AND_UAT_CHECKLIST.md`).

## Monitoring & logs
Logs stay on the hospital server (`docker compose logs`, ship to the hospital's own syslog/ELK if wanted). Only approved,
scrubbed health metadata may go to Medoro (`telemetry.health` flow).
