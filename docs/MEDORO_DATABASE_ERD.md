# Medoro HMS — Database Entity-Relationship Documentation

**Schema Engine:** PostgreSQL 16 (Prisma `prisma/schema.prisma`, `324` total models across Medoro Retail, Distribution, HRMS, and HMS)  
**Row-Level Security:** Enabled across all `325` public tables on Supabase (`medoro-production`).

---

## 1. Entity Relationship Diagram (Core HMS Subsystems)

```mermaid
erDiagram
    Tenant ||--o{ Role : defines
    Tenant ||--o{ User : employs
    Role ||--o{ User : assigned_to
    Tenant ||--o| HospitalOrganization : owns
    HospitalOrganization ||--o{ Hospital : operates
    Hospital ||--o{ HospitalBuilding : contains
    Hospital ||--o{ HospitalDepartment : organizes
    User ||--o{ UserHospitalAccess : scoped_to
    Hospital ||--o{ UserHospitalAccess : grants
    Hospital ||--o{ BreakGlassAccess : logs

    Hospital ||--o{ Patient : registers
    Patient ||--o{ PatientAllergy : has
    Patient ||--o{ PatientMedicalHistory : tracks
    Patient ||--o{ PatientConsent : grants
    Patient ||--o{ PatientRecordAccessLog : audits

    Hospital ||--o{ DoctorProfile : staffs
    DoctorProfile ||--o{ DoctorSchedule : configures
    Patient ||--o{ OpdAppointment : books
    OpdAppointment ||--o| OpdQueueToken : issues
    OpdAppointment ||--o| ClinicalEncounter : opens
    ClinicalEncounter ||--o{ ClinicalNote : records
    ClinicalEncounter ||--o{ ClinicalPrescription : prescribes
    ClinicalEncounter ||--o{ LabOrderRequest : orders
    ClinicalEncounter ||--o{ RadiologyOrderRequest : images

    LabOrderRequest ||--o{ LabSample : collects
    LabOrderRequest ||--o{ LabResultVersion : versions
    RadiologyOrderRequest ||--o{ RadiologyStudy : links_pacs

    Hospital ||--o{ HospitalWard : houses
    HospitalWard ||--o{ HospitalBed : allocates
    Patient ||--o{ IpdAdmission : admits
    IpdAdmission ||--o{ NursingRecord : monitors
    Patient ||--o{ EmergencyVisit : triages

    Hospital ||--o{ HospitalInvoice : bills
    HospitalInvoice ||--o{ HospitalInvoiceLine : itemizes
    HospitalInvoice ||--o{ HospitalPayment : settles
    Hospital ||--o{ InsuranceClaim : submits
    BeneficiaryCategoryRule ||--o{ EmployeeBeneficiary : covers

    Hospital ||--o{ HmsNotification : dispatches
    Hospital ||--o{ SyncNode : connects
    SyncNode ||--o{ HybridSyncBatch : syncs
```

---

## 2. Database Integrity Controls & Migrations

- `prisma/migrations/20270116000000_hms_tenant_product_and_function_search_path`: Allows `product IN ('pharmacy', 'distribution', 'hospital', 'hms')` on `"Tenant"` and locks `public.medoro_block_delete()` `search_path = ''` (resolves Supabase lint `0011`).
- `prisma/migrations/20270117000000_hms_hospital_payment_immutability`: Attaches trigger `"HospitalPayment_immutable"` (`BEFORE UPDATE OR DELETE ON "HospitalPayment"`) enforcing append-only financial receipts and refunds.
- **Row-Level Locks (`FOR UPDATE`):** Enforced inside `admitIpdPatient` (`"HospitalBed"`), `recordHospitalPayment` (`"HospitalInvoice"`), `applyGatewayPaymentToInvoice` (`"HospitalInvoice"`), and clinical dispensing transactions.
