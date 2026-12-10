DROP TRIGGER IF EXISTS "HospitalPayment_immutable" ON "HospitalPayment";
CREATE TRIGGER "HospitalPayment_immutable" BEFORE UPDATE OR DELETE ON "HospitalPayment" FOR EACH ROW EXECUTE FUNCTION public.medoro_block_delete();
