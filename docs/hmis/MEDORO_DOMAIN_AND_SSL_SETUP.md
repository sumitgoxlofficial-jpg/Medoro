# Medoro HMIS — Hospital domain & SSL

The hospital keeps its website (`www.examplehospital.in`). The HMIS runs on sub-domains it points at its Medoro deployment.

## 1. Choose hosts
| Host | Portal |
|---|---|
| `hmis.examplehospital.in` | staff HMIS |
| `patient.examplehospital.in` | patient portal (staff routes return 404) |
| `staff.examplehospital.in` | optional, e.g. VPN-only staff entry |
| `appointments.examplehospital.in` | optional public booking |

## 2. DNS
- On-prem LAN only: internal DNS A records → HMIS server LAN IP.
- Internet-facing: public A/AAAA (or CNAME to the Medoro cloud host for model A).
- Ownership proof: publish TXT `_medoro-verify.<host>` with the token from `domainVerificationToken(HMIS_DOMAIN_VERIFY_SECRET, code, host)`.
  The verification check is implemented (`verifyDomainTxt`); the admin screen and DNS lookup job are roadmap items.

## 3. Configure
```
HMIS_DOMAINS=EXH=hmis.examplehospital.in,EXH=patient.examplehospital.in,EXH=staff.examplehospital.in
APP_URL=https://hmis.examplehospital.in
ALLOWED_ORIGINS=hmis.examplehospital.in,patient.examplehospital.in
HMIS_SITES=hmis.examplehospital.in, patient.examplehospital.in, staff.examplehospital.in
```
`HMIS_DOMAINS` grammar: `<CODE>=<host>[/basePath][#portal]`; the portal defaults to the first label when it is a portal name.
Invalid hostnames, IPs, wildcards and one host mapped to two hospitals are rejected at startup.

## 4. TLS (`infra/onprem/Caddyfile.hospital`, `TLS_MODE`)
| Mode | When | Note |
|---|---|---|
| `acme` | host reachable from internet on 80/443 | automatic Let's Encrypt; renewal needs internet |
| `files` | hospital enterprise CA or purchased cert | put `hmis.crt`/`hmis.key` in `infra/onprem/certs/` (covering all `HMIS_SITES`) |
| `internal` | LAN only | Caddy local CA; install its root cert on hospital PCs |
HSTS is set; the proxy strips client-supplied `X-Medoro-Hospital/Portal`. Session cookies are `Secure`, `HttpOnly`,
host-only (not shared with the hospital website).

## 5. Path-based (`www.examplehospital.in/hmis`)
Build with `NEXT_BASE_PATH=/hmis` and map `EXH=www.examplehospital.in/hmis`. The hospital's web server must reverse-proxy
`/hmis/*` to the HMIS unchanged. Prefer sub-domains: path mode shares the origin (cookies, CSP) with the hospital website.
Status: **Needs validation** — not built or tested end to end.
