-- HospitalPayment stays append-only (no UPDATE, no DELETE), like every other ledger table, but now uses the shared
-- medoro_block_change() so that the two audited whole-tenant operations can remove its rows: a full restore and
-- an owner-requested account deletion. Both run in one transaction that sets `medoro.restore = 'on'` with SET LOCAL.
-- Before this, any hospital that had taken a payment could be neither restored nor deleted (DPDP erasure failed).
DROP TRIGGER IF EXISTS "HospitalPayment_immutable" ON "HospitalPayment";
CREATE TRIGGER "HospitalPayment_immutable"
  BEFORE UPDATE OR DELETE ON "HospitalPayment"
  FOR EACH ROW
  EXECUTE FUNCTION medoro_block_change();
