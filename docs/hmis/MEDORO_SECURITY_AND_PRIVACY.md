# Medoro HMIS — Security & privacy

Builds on [`docs/SECURITY.md`](../SECURITY.md) (identity, authorisation, audit, supply chain) — not repeated here.

## Controls
| Control | Implementation | Status |
|---|---|---|
| Passwords | Argon2id; lockout after failures; TOTP required for admins | Working |
| Sessions | HttpOnly Secure cookies, `tokenVersion` revocation, session list & revoke | Working |
| RBAC/ABAC | `src/domain/hms/permissions.ts`; break-glass time-limited + reviewed | Working |
| Tenant isolation | app-layer scoping + `tenant-guard.ts`; RLS policies staged | Partial |
| CSRF | `rejectCrossSite` on HMS mutations; server actions origin-checked | Working |
| Headers | CSP nonce, HSTS, frame-ancestors etc. (`src/server/security-headers.ts`) | Working |
| Rate limiting | per-user HMS API bucket; public pre-registration limited | Working |
| Audit | hash-chained `AuditEvent` + `PatientRecordAccessLog` | Working |
| Encryption in transit | TLS at proxy (Caddy) | Working (config) |
| Encryption at rest | vault-sealed secrets; encrypted backups; disk encryption is the host's (LUKS/BitLocker) | Partial |
| Upload scanning | type/size checks; antivirus (ClamAV) not integrated | Missing |
| Dependency scanning | CI (CodeQL / audit per `docs/SECURITY.md`) | Working (CI) |
| Support access | read-only support sessions (`ctx.readOnly`), time-limited, audited | Working |
| Telemetry | off by default; `scrubTelemetry` removes PHI | Working (unit) |
| Outbound data | default deny (`data-flow.ts`) | Working (unit) |
| Licence | cannot lock out clinical use | Working (unit) |

## Indian legal context (to be reviewed by counsel — no compliance or certification is claimed)
- **DPDP Act 2023 & Rules:** hospital is Data Fiduciary for patient data; Medoro is Processor in model A, and supplies
  software only in B/C. Consent records (`PatientConsent`), purpose limitation, erasure subject to retention law, breach notice.
- **IT Act 2000 / SPDI Rules:** health data is sensitive personal data; reasonable security practices.
- **CERT-In directions (2022):** incident reporting within 6 hours; log retention 180 days in India; NTP sync.
- **ABDM:** consent-based exchange through HIE-CM once sandbox/production onboarding is completed (not done).
- **Medical records retention:** IMC regulations (≥3 years for in-patient records) and state rules; MLC/legal holds longer.
  Configure retention per hospital; never auto-delete clinical records.

## Incident response
Detect (audit anomalies, failed logins) → contain (revoke sessions, block IP at proxy) → assess PHI exposure → notify
(hospital DPO; Data Protection Board and affected persons under DPDP; CERT-In within 6 h) → recover → post-mortem.
