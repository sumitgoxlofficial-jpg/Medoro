# Medoro HMS — Production Deployment & Operations Guide

**Deployment Targets:** Vercel Managed Cloud (`https://medoro.in/hospital`, `/hms`) + Supabase Managed PostgreSQL (`medoro-production` / `medoro-preview`) + Optional On-Premise Hospital Edge Sync (`infra/onprem/`).

---

## 1. Environment Variables Checklist

| Variable | Requirement | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | Required (pooled) | Primary PostgreSQL runtime connection |
| `DIRECT_URL` | Optional (migrations) | Direct non-pooled Postgres URL for `prisma migrate deploy` |
| `SESSION_SECRET` / `VAULT_KEY` | Required (min 32B) | Signing session cookies and envelope-encrypting sensitive fields/TOTP secrets |
| `MAIL_PROVIDER`, `MAIL_FROM` + provider key (`RESEND_API_KEY` / `SENDGRID_API_KEY` / SMTP HTTP) | Recommended | **Email-Only OTP** (signup, invites, password reset, MFA recovery) and patient email notifications |
| `SMS_PROVIDER` (+ `TWILIO_*` / `MSG91_*` / `SMS_HTTP_*`) | Optional | Transactional patient alerts (never used for OTP; OTP is email-only) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Optional | Online checkout & HMAC-signed webhook settlement for subscriptions and `HospitalInvoice` receipts |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Optional | Clinical AI assistance drafts (`isDraft: true` enforced) |

---

## 2. Database Migration & Vercel Release Workflow

1. **Apply Additive Migrations Safely:**
   ```bash
   npx prisma migrate deploy
   ```
   - `20270116000000_hms_tenant_product_and_function_search_path`: Allows `hospital`/`hms` tenant products and locks `medoro_block_delete()` `search_path = ''`.
   - `20270117000000_hms_hospital_payment_immutability`: Enforces append-only `HospitalPayment` rows (all reversals must be recorded as `kind = 'refund'`).
2. **Verify Production Guards Before Merge:**
   - Run full `eslint`, `tsc --noEmit`, `vitest` suite, and Playwright CI (`e2e/`).
   - Ensure GitHub Actions `test`, `e2e`, `security` (Gitleaks + SBOM), and `CodeQL` pass with zero failures.
3. **Post-Deploy Verification:**
   - Confirm `/hospital`, `/legal`, and `/signin?next=/hms` respond HTTP `200` with CSP nonce headers (`src/proxy.ts`).
   - Confirm unauthenticated `GET /api/hms/v1/org` returns HTTP `401`.
   - Confirm `POST /api/razorpay/webhook` rejects invalid `x-razorpay-signature` with HTTP `401`.
