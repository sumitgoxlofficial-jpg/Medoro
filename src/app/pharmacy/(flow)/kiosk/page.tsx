import { redirect } from "next/navigation";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { pickPharmacy } from "../_pharmacy";
export const dynamic = "force-dynamic";
export default async function KioskIndex() {
  const ctx = await requireHmsCtx();
  const { pharmacy } = await pickPharmacy(ctx);
  redirect(pharmacy ? `/pharmacy/kiosk/${pharmacy.id}` : "/pharmacy/dashboard");
}
