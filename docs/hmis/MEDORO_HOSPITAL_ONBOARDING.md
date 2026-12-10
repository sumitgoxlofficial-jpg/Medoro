# Medoro HMIS — Hospital onboarding

| # | Step | Owner | Tooling today | Status |
|---|---|---|---|---|
| 1 | Hospital submits partnership application | Hospital | `/partners`, `/partner-with-medoro` pages (enquiry) | Partial — no hospital-specific application record |
| 2 | Medoro reviews | Medoro | — | Missing (control plane) |
| 3 | Identity & authorised contact verified | Medoro | Manual: registration certificate, authorised signatory letter | Process only |
| 4 | Partnership approved; agreement signed | Both | Contract (outside software) | Process only |
| 5 | Deployment model chosen (cloud / own server / private cloud / hybrid) | Hospital | [Deployment guide](MEDORO_HOSPITAL_DEPLOYMENT_GUIDE.md) | Documented |
| 6 | Domain configured | Hospital IT | `HMIS_DOMAINS`, DNS TXT token ([Domain & SSL](MEDORO_DOMAIN_AND_SSL_SETUP.md)) | Working (config); verification UI Missing |
| 7 | Infrastructure provisioned / installed | Medoro or hospital IT | `infra/onprem/` compose | Working (config validated) |
| 8 | Database initialised | Installer | `migrate` service (`prisma migrate deploy`) | Working |
| 9 | Hospital administrator created | Installer | First-run setup wizard → Owner; then `/hms` bootstrap view | Working |
| 10 | Departments, facilities, wards, beds | Hospital admin | `/hms/admin` | Working |
| 11 | Staff and roles | Hospital admin | `/hms/admin` staff & permissions | Working |
| 12 | Data migration (optional) | Both | [Data migration](MEDORO_DATA_MIGRATION_GUIDE.md) | Partial |
| 13 | Training & validation | Both | UAT checklist `docs/hms/SECURITY_AND_UAT_CHECKLIST.md` | Documented |
| 14 | Go-live | Hospital | Licence file installed ([Release & rollback](MEDORO_RELEASE_AND_ROLLBACK.md)) | Working (CLI) |

Every step must be recorded with who/when. Until the control-plane registry exists, record steps 1–5 and 13–14 in the
partnership file and the hospital's `AuditEvent` trail from step 8 onwards.
