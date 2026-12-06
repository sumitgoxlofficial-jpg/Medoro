# Medoro HMS — Comprehensive Security Audit

**Audit Scope:** `src/server/**`, `src/proxy.ts`, `src/app/(auth)/**`, `src/domain/hms/**`, `src/app/api/hms/**`, `src/app/api/razorpay/**`, `prisma/schema.prisma`, `.github/workflows/ci.yml`.

| Control Category | Status | Verified Mechanism | Gaps / Next Actions |
|---|---|---|---|
| **Authentication & Credential Storage** | **PASS** | `scrypt` salted password/PIN hashing (`src/server/auth.ts`); breach list + pin complexity (`contracts.ts`); brute-force account lockout (`Lockout` table) | No plaintext secrets |
| **Email-Only OTP & MFA** | **PASS** | Email OTP (`sendEmailOtp`), TOTP (`speakeasy`-equivalent RFC 6238 + encrypted `mfaSecret` in `vault.ts`), mandatory MFA on `Owner`, `Manager`, `MedicalSuperintendent`, `HospitalAdmin` | Preserved intact |
| **RBAC + Custom DB Role Hydration** | **PASS** | `resolveHmsPerms` + `toHmsCtx` hydrate `Role.permissions`, `permGrants`, `permRevokes`; unconditional DB role allowlist inside `updateHmsStaffMember` passed CodeQL | Verify public citizen endpoints rate-limited & tenant-scoped |
| **ABAC Multi-Hospital & Dept Isolation** | **PASS** | `authorizeHospitalScope` checks active `UserHospitalAccess` & `departmentIds` before read/write | Expand integration tests for cross-hospital denial |
| **Break-Glass & Immutable Audit Trail** | **PASS** | `BreakGlassAccess` time-boxed overrides (`15-240m`), logged in `PatientRecordAccessLog` & SHA-256 hash-chained `AuditEvent` | Verified |
| **CSP & Transport Headers** | **PASS** | `src/proxy.ts` issues per-request CSP nonces; `security-headers.ts` sets HSTS, X-Frame-Options, Referrer-Policy | Verified by `security-headers.test.ts` |
| **Database Immutability & Concurrency** | **PASS** | `SELECT ... FOR UPDATE` on `HospitalBed` & `HospitalInvoice`; `HospitalPayment_immutable` SQL trigger (`medoro_block_delete()`) | Add `HmsOutboxEvent` transactional guarantees |
| **AI Privacy & Safety Controls** | **PASS** | `authorizeHospitalScope` + `logPatientAccess` before RAG load; `isDraft: true` enforced; no external AI call without explicit env opt-in | Embed safely inside Doctor Desk |
| **Public Endpoint Protection** | **PARTIAL** | Public `/api/razorpay/webhook` verifies HMAC-SHA256 | New `/api/public/hospital/preregistration` must enforce IP rate limiting (`enforce`), Zod validation, and hospital public booking opt-in without exposing any clinical chart/PII lists |
