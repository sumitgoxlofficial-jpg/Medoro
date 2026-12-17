-- Supabase browser clients must never read or write the server-side challenge store.
REVOKE ALL ON "AbdmSession" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "AbdmSession" FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON "AbdmSession" FROM authenticated;
  END IF;
END $$;

-- Ordinary id foreign keys alone do not enforce tenant ownership.
CREATE FUNCTION medoro_abdm_owner() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM "Tenant" WHERE id = NEW."tenantId" AND product = NEW.product)
    OR NOT EXISTS (SELECT FROM "User" WHERE id = NEW."actorId" AND "tenantId" = NEW."tenantId")
    OR (NEW.product = 'hospital' AND NOT EXISTS (
      SELECT FROM "Patient" p JOIN "Hospital" h ON h.id = p."registeredHospitalId"
      WHERE p.id = NEW."patientId" AND h.id = NEW."facilityId"
        AND p."tenantId" = NEW."tenantId" AND h."tenantId" = NEW."tenantId" AND p.status = 'active'))
    OR (NEW.product = 'pharmacy' AND NOT EXISTS (
      SELECT FROM "Customer" c JOIN "Branch" b ON b."tenantId" = c."tenantId"
      WHERE c.id = NEW."customerId" AND c."tenantId" = NEW."tenantId" AND b.id = NEW."facilityId"
        AND c."erasedAt" IS NULL AND b.active))
  THEN RAISE EXCEPTION 'Invalid ABDM ownership' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER abdm_owner BEFORE INSERT OR UPDATE OF "tenantId", product, "facilityId", "actorId", "customerId", "patientId", "hospitalId", "branchId", status ON "AbdmSession"
FOR EACH ROW WHEN (NEW.status IN ('sending','pending','verifying','linked','unlink')) EXECUTE FUNCTION medoro_abdm_owner();

CREATE FUNCTION medoro_abdm_erase() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  DELETE FROM "AbdmSession" WHERE "tenantId" = NEW."tenantId" AND "customerId" = NEW.id;
  RETURN NEW;
END $$;
CREATE TRIGGER abdm_customer_erasure AFTER UPDATE OF "erasedAt" ON "Customer"
FOR EACH ROW WHEN (NEW."erasedAt" IS NOT NULL) EXECUTE FUNCTION medoro_abdm_erase();
