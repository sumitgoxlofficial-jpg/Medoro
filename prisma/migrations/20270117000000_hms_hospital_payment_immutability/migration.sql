-- Enforce append-only immutability on HospitalPayment ledger rows.
-- Corrections must be recorded as compensating 'refund' rows, never UPDATE/DELETE.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND p.proname = 'medoro_block_delete'
  ) THEN
    CREATE FUNCTION public.medoro_block_delete() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = ''
    AS $fn$
    BEGIN
      RAISE EXCEPTION 'Append-only ledger record in % cannot be modified or deleted.', TG_TABLE_NAME
        USING ERRCODE = 'check_violation';
    END;
    $fn$;
  END IF;
END $$;

DROP TRIGGER IF EXISTS "HospitalPayment_immutable" ON "HospitalPayment";
CREATE TRIGGER "HospitalPayment_immutable"
  BEFORE UPDATE OR DELETE ON "HospitalPayment"
  FOR EACH ROW
  EXECUTE FUNCTION public.medoro_block_delete();
