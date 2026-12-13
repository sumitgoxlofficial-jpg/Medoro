# PharmaFlow — Backup & recovery

PharmaFlow data is ordinary PostgreSQL data in the Medoro database, so the existing procedures apply
(`docs/BACKUP_AND_RECOVERY.md`: scheduled encrypted backups, restore drills, `RestoreRun` records). Points specific to
PharmaFlow:

- **What must never be lost:** `PfOrder`, `PfOrderItem`, `PfOrderEvent`, `PfBooking`, `PfQueueToken`, `PfStockReservation`,
  `PrescriptionVersion`, `HospitalInvoice`/`HospitalPayment` (pharmacy bills) and the `Sale`/`StockMovement` rows created
  at dispensing. They are in the same database and the same backup.
- **Append-only tables** (`PfOrderEvent`, `PrescriptionVersion`, `AuditEvent`, `StockMovement`) keep the history that a
  restore is reconciled against.
- **After a restore:** run the scheduler once (`POST /api/cron/tick` in-process, or wait a minute). `reconcileDispensing`
  completes any order whose sale committed before the backup point but whose follow-up did not; `sweepUnreceived` hands
  over prescriptions signed but not yet received; `expireStale` releases reservations of closed orders.
- **Outbox:** pending `HmsOutboxEvent` rows are delivered after restore (notifications may be sent twice only if the
  provider accepted them after the backup; `HmsNotification.status` prevents re-sends of rows already marked sent).
- **Secrets:** WhatsApp tokens are sealed with `HOST_KEY`; a restore onto a server with a different `HOST_KEY` needs the
  hospital to reconnect WhatsApp. Connector API keys are hashed; issue new keys if the database is restored elsewhere.
- **Disaster recovery test:** restore the backup to a scratch database, run `pnpm prisma migrate deploy`, run the
  PharmaFlow integration test against it (`TEST_DATABASE_URL=… pnpm vitest run tests/integration/pharmaflow.test.ts`),
  and compare `PfOrder` and `HospitalPayment` counts with the production figures of the backup time.
