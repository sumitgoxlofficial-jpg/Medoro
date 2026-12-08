import { requireStaff } from "@/staff/auth";
import { adminOverview } from "@/oppartner/service";
import { OpPartnersView } from "./view";

export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await requireStaff(["super_admin"]);
  return <OpPartnersView data={await adminOverview(s)} />;
}
