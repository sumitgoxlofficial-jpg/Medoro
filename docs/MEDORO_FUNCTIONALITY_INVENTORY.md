# Medoro HMS — Functionality Inventory

Status key: `VERIFIED_WORKING` | `PARTIALLY_WORKING` | `BROKEN` | `UI_ONLY` | `BACKEND_ONLY` | `NOT_IMPLEMENTED` | `BLOCKED_EXTERNAL_DEPENDENCY` | `NOT_TESTED`

| Module | Feature | UI Route / Component | Backend / API | Status |
|---|---|---|---|---|
| Landing & Marketing | Hospital Landing Page | `/hospital` (`src/app/hospital/page.tsx`) | Static/i18n (`hi/site.ts`) | `VERIFIED_WORKING` |
| Landing & Marketing | Legal & Terms for Hospitals | `/legal` (`src/app/legal/page.tsx`) | Static legal sections | `PARTIALLY_WORKING` |
| Onboarding & Auth | Hospital Organization Self Sign-Up | `/hospital-signup` | `createHospitalAction` + `bootstrapHospitalOrg` | `VERIFIED_WORKING` |
| Onboarding & Auth | Hospital Owner Sign-in & TOTP MFA | `/signin?next=/hms`, `/signin/mfa` | `passwordSignIn`, `verifyMfa`, Google OIDC | `VERIFIED_WORKING` |
| Onboarding & Auth | Email-Only OTP (Signup / Invite / Recovery) | `/hospital-signup`, `/signin` | `otp.ts`, `recovery.ts`, `actions.ts` | `VERIFIED_WORKING` |
| Onboarding & Auth | Staff PIN Login & Shift Tracking | `/signin?next=/hms&view=employee` | `employeeSignIn`, `countersFor` | `VERIFIED_WORKING` |
| IAM & Admin | HMS Role Seeding & User Invites (13 Roles / 49 Perms) | Missing HMS Role UI | `identity/service.ts`, `admin.ts` (`ROLE_OPTIONS` lock) | `BROKEN` |
| IAM & Admin | Multi-Hospital / Building / Dept Setup | `/hms/admin` (`HmsAdminView`) | `org/service.ts`, `/api/hms/v1/{hospitals,departments}` | `PARTIALLY_WORKING` |
| IAM & Admin | ABAC User Scope & Break-Glass Review | `/hms/admin` (`HmsAdminView`) | `authorizeHospitalScope`, `/api/hms/v1/break-glass` | `PARTIALLY_WORKING` |
| IAM & Admin | Break-Glass Request Trigger UI | None in `/hms/**` | `requestBreakGlassAction`, `POST /api/hms/v1/break-glass` | `BACKEND_ONLY` |
| Patients & EHR | UHID Registration, Dup Check, Chart & QR | `/hms/patients`, `/hms/patients/[id]` | `patient/service.ts`, `/api/hms/v1/patients*` | `VERIFIED_WORKING` |
| Patients & EHR | Patient Merge Workflow & Versioned History | `/hms/patients` | `requestPatientMerge`, `reviewPatientMerge` | `PARTIALLY_WORKING` |
| Doctors | Doctor Profile Creation & OPD Schedules | `/hms/doctors` | `doctor/service.ts`, `/api/hms/v1/doctors*` | `PARTIALLY_WORKING` |
| Doctors | Doctor Portal (`/hms/portal/doctor`) | `/hms/portal/doctor/page.tsx` | Missing `userId` match, queue, e-Rx & nav item | `BROKEN` |
| Patient Portal | Self-Service Patient Portal (`/hms/portal/patient`) | `/hms/portal/patient/page.tsx` | Staff `searchPatients` wrapper only | `PARTIALLY_WORKING` |
| OPD & Queue | Appointments, Walk-in, Display Board, Print | `/hms/opd`, `/display`, `/print/[id]` | `opd/service.ts`, `/api/hms/v1/opd/*` | `PARTIALLY_WORKING` |
| OPD & Queue | Appointment Reschedule & Skip/No-Show UI | Missing in `opd/view.tsx` | `rescheduleAppointmentAction` | `BACKEND_ONLY` |
| Doctor Desk | SOAP Notes, ICD-10, e-Rx, Orders, Sign-Off | `/hms/doctor-desk/[encounterId]` | `encounter/service.ts`, `/api/hms/v1/encounters*` | `VERIFIED_WORKING` |
| LIS (Lab) | Orders, Barcodes, QC, Verify, Print Report | `/hms/lis`, `/labels/[id]`, `/report/[id]` | `lis/service.ts`, `/api/hms/v1/lis*` | `PARTIALLY_WORKING` |
| LIS (Lab) | HL7/ASTM Synchronous Parse vs MLLP Socket | `/hms/lis` | `analyzer-adapter.ts` (no TCP MLLP listener) | `PARTIALLY_WORKING` |
| Hospital Pharmacy | Rx Queue, Interactions, FEFO Sale, H1/X/NDPS Log | `/hms/pharmacy` | `pharmacy/service.ts`, `/api/hms/v1/pharmacy*` | `PARTIALLY_WORKING` |
| IPD, ICU & ER | Wards, `FOR UPDATE` Beds, ER MLC, MAR, Discharge | `/hms/ipd` | `ipd/service.ts`, `/api/hms/v1/{ipd,emergency,nursing}` | `PARTIALLY_WORKING` |
| Clinical Ops | Radiology RIS/PACS (`/pacs/viewer` missing) | `/hms/clinical-ops` | `clinical-ops/service.ts` | `BROKEN` |
| Clinical Ops | OT Scheduling & WHO Checklist | `/hms/clinical-ops` | `scheduleOtSurgery`, `updateOtProgress` | `PARTIALLY_WORKING` |
| Clinical Ops | Blood Bank Donor, Unit, Screening & Crossmatch | `/hms/clinical-ops` | `screenBloodUnit`, `crossmatchAndIssueBlood` | `PARTIALLY_WORKING` |
| Billing & TPA | Tariffs, Invoices, Manual Payment, TPA Claims | `/hms/billing` | `billing/service.ts`, `/api/hms/v1/billing` | `BROKEN` (concurrency/audit + UI gaps) |
| Billing & TPA | Online Payment Gateway (Razorpay) for Hospital Bills | Missing in `/hms/billing` | Razorpay only implemented for SaaS/Drive | `NOT_IMPLEMENTED` |
| Operations | HRMS Roster, Stores, Services, Birth/Death, Grievances | `/hms/services` | `operations/service.ts`, `/api/hms/v1/operations` | `PARTIALLY_WORKING` |
| Command & AI | Executive KPIs, AI Assistant, Hybrid Sync | `/hms/command-centre` | `command/service.ts`, `ai/service.ts`, `sync/service.ts` | `PARTIALLY_WORKING` |
| Notifications | `HmsNotification` Queue & Email/SMS Dispatch | None | `opd/service.ts`, `lis/service.ts`, `ipd/service.ts` | `BROKEN` |
| Mobile App | Flutter Role App (`mobile/medoro_hms_app`) | Dart static screens | No auth/live sync wiring | `UI_ONLY` |
| ABDM / ABHA | Health ID & FHIR Health Record Bundle Exchange | Form fields only | No ABDM gateway client | `BLOCKED_EXTERNAL_DEPENDENCY` |
| E2E Testing | HMS Playwright Suite | `e2e/` (`0` HMS specs) | N/A | `NOT_IMPLEMENTED` |
