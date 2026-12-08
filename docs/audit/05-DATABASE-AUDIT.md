# 05 — Database Audit

All figures measured on a fresh PostgreSQL 16 after `prisma migrate deploy` (session run, DB `medoro_test`).

| Item | Measured | Assessment |
|---|---|---|
| Tables | 332 | matches Prisma model count |
| Migrations | 117, applied cleanly in 2.7 s on an empty DB | **Pass** (forward). Rollback scripts exist for some areas in `scripts/rollback/` (8 files); **rollback of HMS migrations was NOT tested** |
| Foreign keys / indexes | 265 FKs, 849 indexes | adequate density; per-query plans **not analysed** |
| Row-level security | enabled on 332, **0 policies, 0 forced**; app role bypasses | **Not a control.** Tenant isolation is application-level only |
| Append-only triggers (`medoro_block_change`) | 48 tables (all products) incl. `AuditEvent`, `PatientRecordAccessLog`, `ClinicalNoteVersion`, `LabResultVersion`, `LabSampleEvent`, `NursingRecord`, `HospitalPayment`, `ControlledMedicineLog`, `BirthDeathRecord`, `ConsentRecord` | **Strong** for clinical/financial immutability |
| Test DB role | superuser (bypasses RLS) — CI uses the same | tests exercise app-level isolation only (appropriate given the above) |

## Findings

| ID | Sev | Finding | Evidence | Status |
|---|---|---|---|---|
| DB-1 | High | Tenant isolation depends solely on `tenantId` in every query; 4 HMS mutations lacked it | `01`, regression test | **Fixed** (4 sites). A repo-wide re-scan (script in session) found 56 `where` clauses without `tenantId`; all remaining ones follow a tenant-scoped load of the same row, except those fixed |
| DB-2 | Medium | No automated guard to stop the next missing `tenantId` | — | Open: add a lint/CI check or move toward the staged RLS rollout (`src/server/tenant-context.ts` `withTenant`, not yet wired) |
| DB-3 | Medium | Donor eligibility interval stored (`BloodDonor.eligibleAfter`) but never enforced | grep: written at `clinical-ops/service.ts:313`, never read | Open (clinical safety) |
| DB-4 | Low | HMS notification/outbox workers update by bare id (`outbox.ts`, `notifications.ts`) | code | Acceptable: ids originate from server-side rows; **no user-supplied id reaches them** |
| DB-5 | Info | Backups/PITR/DR | `docs/BACKUP_AND_RECOVERY.md` exists; **restore drill not performed here** | UNVERIFIED |
| DB-6 | Info | Partitioning, read replicas | none in repo | Not needed at current scale evidence; revisit after `10` |

## Data migration safety (master prompt §14)

Additive HMS migrations only (`20270116…`–`20270118…`). No destructive statements were introduced by this audit; this audit added **no migration**. A production migration should follow: backup → `migrate deploy` on staging copy → count/FK validation → rollback rehearsal.
