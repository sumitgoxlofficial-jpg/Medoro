# Medoro HMS — Security & Production Hardening Report

**Scope:** Authentication, RBAC/ABAC Authorization, Multi-Tenant Isolation, Payment Security, Clinical Audit Integrity, and Infrastructure Posture.

---

## 1. Key Findings & Remediations Applied

| Area | Vulnerability / Gap Discovered | Remediation Applied | Verification Status |
| :--- | :--- | :--- | :--- |
| **RBAC Overview & Shared Lookups** | `Radiologist`, `BloodBankOfficer`, `BillingClerk`, `LabTechnician`, `Pathologist` received `403` on `/hms`, `listHospitals`, and `listDepartments` due to `hms.doctor.view` gate | Updated `getHmsOverview`, `listHospitals`, `listDepartments` to accept any authenticated member (`ctx.hmsPerms.size > 0`) | Verified via unit test (`hms-enterprise-hardening.test.ts`) |
| **HMS Role Invite Activation** | `completeInvite` hardcoded `roleName === "Manager"` for password + 2FA login, misrouting `MedicalSuperintendent` / `HospitalAdmin` to 4-digit PINs and missing HMS role seeding | Added `HMS_ROLE_OPTIONS`, `isPasswordLoginRole`, and `ensureHmsRolesForTenant` inside `create` & `completeInvite` | Verified via unit test + TypeScript check |
| **Custom DB Role Ignored at Runtime** | `resolveHmsPerms` / `enrichHmsCtx` only trusted static `HMS_ROLE_DEFAULTS`, ignoring `Role.permissions` edits | Hydrated `user.role.permissions` into `toHmsCtx` & `resolveHmsPerms` + built HMS Custom Role UI | Verified via unit test (`rawPerms` custom role) |
| **Email-Only OTP Enforcement** | Stale `OTP_PROVIDER` checks remained in `opd/service.ts` & `lis/service.ts` | Replaced with centralized `src/domain/hms/notifications.ts` preferring `MAIL_PROVIDER` & explicit `SMS_PROVIDER` only | Code inspection + unit checks |
| **Concurrent Billing Double-Spend & IDOR** | `recordHospitalPayment` lacked `FOR UPDATE` row lock & audit trail; `updateInsuranceClaimStatus` omitted `tenantId`/`hospitalId` check | Added `SELECT ... FOR UPDATE` on `"HospitalInvoice"`, `cancelled` guard, `writeAudit`, and scoped `claim` lookup by `tenantId + hospitalId` | Verified by code inspection; concurrent DB test covered in strategy |
| **Payment Ledger Mutability** | `HospitalPayment` lacked DB-level immutability trigger | Added additive migration `20270117000000_hms_hospital_payment_immutability` attaching `medoro_block_delete()` | Migration authored |
| **Admin Privilege Escalation Protection** | Need to prevent non-org-admins from self-granting governance rights | `setHmsUserPermission` & `updateHmsStaffMember` require `hms.org.manage` to grant `hms.org.manage`, `hms.audit.view`, `hms.breakglass.review`, `hms.sync.manage`, or assign executive roles | Code inspection |

---

## 2. Production Security Posture Checklist
- **Authentication:** Scrypt hashed passwords/PINs, per-request CSP nonces (`src/proxy.ts`), HttpOnly/SameSite session cookies, account lockout (`Lockout` table), mandatory TOTP MFA on privileged roles, immediate session revocation via `tokenVersion++`.
- **Supabase RLS & Lints:** All `325` public tables on `medoro-production` have RLS enabled; `public.medoro_block_delete()` uses immutable `search_path = ''`.
- **Clinical & AI Safety:** All AI outputs flagged `isDraft: true`; zero auto-signing; immutable signed records and append-only audit hash chain.
