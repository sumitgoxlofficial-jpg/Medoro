# Medoro HMS — Target Enterprise Architecture

**Document Version:** 1.0  
**Scope:** Medoro Hospital Management System (`/hms`, `/hospital`, `/api/hms/v1/**`, `/api/razorpay/webhook`)

---

## 1. System Topology

```
                        +-----------------------------+
                        |  Public Web & Portals       |
                        |  /hospital, /legal, /signin |
                        +--------------+--------------+
                                       |
                                       v
+------------------+    HTTPS + CSP Nonce (src/proxy.ts)    +----------------------------+
| Hospital Desktop |--------------------------------------->| Next.js 16 App Router      |
| & Mobile Web     |                                        | Server Components & Actions|
+------------------+                                        | src/app/hms/**             |
                                                            +--------------+-------------+
+------------------+    HMAC + Bearer Session Cookie                       |
| REST & Sync Node |----------------------------------------> /api/hms/v1/** (hmsApi)
| (On-Prem / Mobile|                                                       |
+------------------+                                                       v
                                                            +----------------------------+
                                                            | Domain Core (src/domain/hms)
                                                            | - org (IAM, ABAC, audit)   |
                                                            | - patient, doctor, opd     |
                                                            | - encounter, lis, pharmacy |
                                                            | - ipd, clinical-ops, billing
                                                            | - operations, command, ai  |
                                                            | - notifications, sync      |
                                                            +--------------+-------------+
                                                                           |
                                        +----------------------------------+----------------------------------+
                                        |                                  |                                  |
                                        v                                  v                                  v
                        +-------------------------------+  +-----------------------------+  +----------------------------+
                        | PostgreSQL (Supabase / On-Prem|  | Email & Messaging Gateway   |  | Razorpay Checkout/Webhook  |
                        | Prisma ORM + Row Locks + RLS  |  | MAIL_PROVIDER (Email-Only   |  | HMAC-SHA256 Signed Orders  |
                        | Append-Only Audit & Payment   |  | OTP) + SMS_PROVIDER alerts  |  | Idempotent Receipt Ledger  |
                        +-------------------------------+  +-----------------------------+  +----------------------------+
```

---

## 2. Core Architectural Pillars

1. **Multi-Tenant & Multi-Hospital Isolation:**
   - Every table enforces `tenantId`, and hospital-scoped resources enforce `hospitalId` (plus optional `departmentIds` for department-scoped roles).
   - Server contexts (`toHmsCtx` / `enrichHmsCtx`) always re-hydrate `role.permissions`, `permGrants`, and `permRevokes` from PostgreSQL and invalidate sessions cleanly via `tokenVersion`.
2. **Email-Only OTP & Role-Separated Login Architecture:**
   - Owners, `Manager`, `MedicalSuperintendent`, and `HospitalAdmin` authenticate via email + scrypt password + TOTP MFA (with email-only OTP for invite verification, MFA recovery, and password reset).
   - Clinical & operational HMS roles (`Doctor`, `Nurse`, `Receptionist`, `Radiologist`, `BloodBankOfficer`, `BillingClerk`, `LabTechnician`, `Pathologist`, `MedicalRecordsOfficer`, `Pharmacist`) activate via 48h invite codes and authenticate with Employee ID + 4-digit PIN.
3. **Immutable & Lock-Safe Financial & Clinical Ledgers:**
   - `HospitalInvoice` payments and refunds acquire PostgreSQL `SELECT ... FOR UPDATE` row locks inside `db.$transaction` and enforce append-only SQL immutability on `HospitalPayment` via `HospitalPayment_immutable` trigger (`public.medoro_block_delete()`).
   - Clinical signed history, lab result verifications, and `AuditEvent` logs preserve append-only versioning and SHA-256 hash chaining.
4. **Integrated Transactional & Bridge Subsystems:**
   - **Hospital Pharmacy ↔ Retail Pharmacy Core:** HMS dispensing shares the core `MedicineBatch` FEFO ledger and `commitSale()` billing bridge while honoring `PatientAllergy`, drug interactions, and Schedule H1/X/NDPS registers.
   - **Unified Notifications:** Centralized `queueHmsPatientNotification` + post-commit `dispatchNotificationSafe` routes patient alerts via configured `MAIL_PROVIDER` (preferred) or `SMS_PROVIDER` without relying on retail OTP fallback variables.
   - **AI Draft Safety:** All AI outputs under `src/domain/hms/ai/service.ts` remain `isDraft: true` and require explicit clinician sign-off.
5. **Hybrid Cloud / On-Premise Sync:**
   - `SyncNode` registration + cursor-tracked `pushSyncBatch` (idempotent updates with conflict flagging on append-only tables) + `pullSyncDelta` tenant delta endpoint.
