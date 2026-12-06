# Medoro HMS — Integration & External Dependency Audit

| Integration | Code Status | Env Vars / Interface | Audit Classification | Notes |
|---|---|---|---|---|
| **Email OTP & Patient Email (`MAIL_PROVIDER`)** | Implemented | `MAIL_PROVIDER`, `MAIL_FROM`, `RESEND_API_KEY` / `SENDGRID_API_KEY` | **PASS** (console/unit) / **CONFIG-DEPENDENT** (live SMTP) | Strict email-only OTP enforced |
| **SMS Alerts (`SMS_PROVIDER`)** | Implemented (optional) | `SMS_PROVIDER`, `TWILIO_*` / `MSG91_*` / `SMS_HTTP_*` | **CONFIG-DEPENDENT** | Used only for clinical alerts when explicitly configured; never used for OTP |
| **Razorpay Checkout & Webhook** | Implemented | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | **PASS** (HMAC verified) | Supports SaaS plans + `HospitalInvoice` checkout & idempotent webhook settlement |
| **Retail Pharmacy FEFO & `commitSale()`** | Implemented | Shared Postgres tx | **PASS** | Preserves Schedule H1/X/NDPS and batch stock deductions |
| **Hospital Stores -> HRMS (`HrProfile`) Bridge** | Implemented | `HmsStaffRoster.hrProfileId` | **PASS** | Links hospital shift roster seamlessly to existing Medoro HRMS |
| **Google OAuth / Drive Backup / Calendar** | Implemented (Retail/HRMS) | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | **PASS** (existing specs) | Preserved untouched |
| **HL7 v2 & ASTM Lab Analyzers** | Implemented (`analyzer-adapter.ts` + HTTP API) | `/api/hms/v1/lis/analyzer/ingest`, `agent/` | **PARTIAL** | HTTP parser verified; live serial/MLLP hospital hardware requires on-prem edge agent (`BLOCKED` in cloud CI) |
| **HL7 FHIR R4 Export API** | Planned (Tier 1) | `/api/hms/v1/fhir/r4/...` | **MISSING** -> Building in Phase 4 | Will output compliant FHIR R4 `Bundle` / resources |
| **ABDM / ABHA / HPR / HFR Sandbox** | Schema fields only (`abhaNumber`, `hprId`, `ninId`) | External NHA Gateway | **BLOCKED** | Requires official NHA ABDM sandbox credentials & public callbacks |
| **Orthanc / DICOMweb PACS Server** | Study metadata + `/hms/clinical-ops/pacs/[studyId]` viewer | `pacsViewerUrl` | **PARTIAL / BLOCKED** | UI launches external WADO/OHIF URL cleanly when configured; live pixel streaming needs PACS node |
| **Upstash / Redis Cache** | Planned (Tier 1) | `REDIS_URL` / `UPSTASH_REDIS_REST_URL` | **MISSING** -> Building in Phase 4 | Graceful in-memory fallback when Redis unconfigured |
| **Ollama / OpenAI / Anthropic Clinical AI** | Implemented (`ai/service.ts`) | `MEDORO_LOCAL_AI_URL`, `AI_ENABLED` | **PASS** (deterministic fallback verified) | Remote LLM active only when provider configured |
