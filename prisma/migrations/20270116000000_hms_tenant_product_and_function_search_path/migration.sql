-- Allow Hospital HMS tenants ("hospital" and "hms") in "Tenant".product and
-- lock down public.medoro_block_delete() search_path (Supabase lint 0011).

ALTER TABLE "Tenant" DROP CONSTRAINT IF EXISTS tenant_product_known;
ALTER TABLE "Tenant" ADD CONSTRAINT tenant_product_known CHECK (product IN ('pharmacy', 'distribution', 'hospital', 'hms'));

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND p.proname = 'medoro_block_delete'
  ) THEN
    ALTER FUNCTION public.medoro_block_delete() SET search_path = '';
  END IF;
END $$;
