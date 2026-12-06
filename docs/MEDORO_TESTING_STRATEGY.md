# Medoro HMS — Testing Strategy & Automation Suite

**Scope:** Unit, Integration, Security/RBAC, Payment Concurrency, and Playwright End-to-End Testing across Medoro HMS (`/hms`, `/hospital`, `/api/hms/v1/**`).

---

## 1. Test Pyramid & Suites

| Layer | Runner | Files / Scope | Execution Command |
| :--- | :--- | :--- | :--- |
| **Domain Unit & Security Invariants** | Vitest 5.1.0 | `src/domain/hms/hms-phase*.test.ts` + `src/domain/hms/hms-enterprise-hardening.test.ts` | `vitest run src/domain/hms` |
| **PostgreSQL Integration** | Vitest + Postgres 16 | `tests/integration/hms-*.test.ts` (requires `DATABASE_URL` in CI / local Postgres) | `npm test` |
| **Static Analysis & Type Safety** | TypeScript + ESLint | Full app typecheck (`tsc --noEmit`) + Next/React ESLint rules | `npm run typecheck` & `npm run lint` |
| **Browser End-to-End** | Playwright 1.65.0 | `e2e/50-hms.spec.ts` (+ 16 existing Retail/HRMS/Dist specs) | `npx playwright test e2e/50-hms.spec.ts` |
| **Supply Chain & Secret Scanning** | GitHub CI / CodeQL | Gitleaks secret scan, npm audit, CycloneDX SBOM, CodeQL JS/TS | `.github/workflows/ci.yml` |

---

## 2. Critical Scenarios Covered in HMS Automation
1. **13-Role Authentication & RBAC Provisioning (`hms-enterprise-hardening.test.ts`):**
   - Verifies password + TOTP MFA classification (`Owner`, `Manager`, `MedicalSuperintendent`, `HospitalAdmin`) vs PIN roles (`Doctor`, `Nurse`, `Radiologist`, `BloodBankOfficer`, `BillingClerk`, `LabTechnician`, `Pathologist`, `MedicalRecordsOfficer`, `Pharmacist`, `Receptionist`).
   - Verifies core Medoro permission bridging (`Pharmacist` + `"sale"`, `MedicalSuperintendent`/`HospitalAdmin` + `"users"`, `"reports"`).
   - Confirms ancillary roles lacking `hms.doctor.view` still resolve `hmsPerms.size > 0` for workspace & lookup access.
   - Verifies custom DB `Role.permissions` hydration and per-user `permGrants`/`permRevokes`.
2. **ABAC Multi-Hospital Isolation & Break-Glass Override:**
   - Denies unauthorized hospital/department scope access and grants temporary emergency override when active break-glass token matches.
3. **Clinical Safety & Payment Signature Verification:**
   - Verifies critical inpatient physiological vitals alerts (`isCriticalVitals`), dynamic configurable beneficiary co-pay evaluation (`evaluateBeneficiaryEligibility`), Razorpay HMAC-SHA256 checkout & webhook verification, and deterministic hybrid sync SHA-256 digests.
4. **End-to-End UI & Security Guard Verification (`e2e/50-hms.spec.ts`):**
   - Unauthenticated access to `/api/hms/v1/org` strictly returns `401`.
   - Public `/hospital` CTA navigation and `/legal` HMS policy copy render cleanly.
   - Authenticated Owner organization bootstrap + navigation across all 16 HMS pages without runtime errors + Admin `Staff & Roles` / `Audit Trail` tabs.
