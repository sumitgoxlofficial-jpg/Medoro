# Medoro HMS — Security Audit & UAT Verification Checklist

## 1. Access Control, RBAC & Multi-Hospital ABAC
- [ ] Unauthenticated requests to `/hms/*` redirect to sign-in; `/api/hms/v1/*` return `401`.
- [ ] Support/read-only accounts are blocked from mutating endpoints (`403`).
- [ ] Hospital- and department-scoped users cannot read/write outside assigned scope unless active `BreakGlassAccess` exists.
- [ ] Cross-site mutations without valid Origin are rejected via `rejectCrossSite`.

## 2. Clinical & Legal Data Immutability
- [ ] `PatientRecordAccessLog` enforces `medoro_block_change()` PostgreSQL trigger (`UPDATE`/`DELETE` rejected).
- [ ] `ClinicalNoteVersion` (`isSigned = true`), `LabSampleEvent`, `LabResultVersion` (`status = verified`), `ControlledMedicineLog`, `NursingRecord`, and `BirthDeathRecord` block silent modifications/deletions.

## 3. Clinical Safety Guardrails
- [ ] Allergy & Drug-Drug Interaction checks run before e-prescription signing AND Pharmacy FEFO dispensing.
- [ ] Schedule H1/X/NDPS dispenses require doctor NMC/State Reg No + second-person witness + dual ledger logging (`commitSale` + `ControlledMedicineLog`).
- [ ] OT surgeries cannot enter `in_ot` state without signed WHO Surgical Safety Checklist.
- [ ] Blood Bank rejects TTI-reactive units and ABO/Rh incompatible component crossmatches.
- [ ] AI Engine strictly labels every response `isDraft: true` with safety disclaimer and logs patient RAG access under ABAC.

## 4. Load & Hybrid Offline/Sync UAT
- [ ] Run PostgreSQL migrations (`npx prisma migrate deploy`) and Vitest integration suites (`hms-phase1-2.test.ts` through `hms-phase6-10.test.ts`).
- [ ] Execute k6 concurrency profile `tests/load/hms-1000-bed-k6.js` against staging hardware matching target 1,000-bed SLA.
