import { redirect } from "next/navigation";
import { Receipt } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getBillingAndBeneficiariesOverview } from "@/domain/hms/billing/service";
import { PageHead } from "@/components/page-head";
import { BillingAndBeneficiariesView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsBillingPage({ searchParams }: { searchParams: Promise<{ hospitalId?: string }> }) {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.billing.view") && !ctx.hmsPerms.has("hms.beneficiary.manage")) {
    redirect("/hms");
  }
  const sp = await searchParams;
  const overview = await getBillingAndBeneficiariesOverview(ctx, sp.hospitalId);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={Receipt}
        title="Billing, Insurance & Configurable Beneficiaries"
        sub="OPD/IPD service tariffs, cash/digital receipts & refunds, database-configurable employee & dependent eligibility rules, referral authorizations & TPA claims."
      />
      <BillingAndBeneficiariesView
        hospitals={overview.hospitals}
        activeHospitalId={overview.activeHospitalId}
        plans={overview.plans}
        services={overview.services}
        rules={overview.rules}
        beneficiaries={overview.beneficiaries}
        invoices={overview.invoices}
        claims={overview.claims}
        providers={overview.providers}
        patients={overview.patients}
        canBill={ctx.hmsPerms.has("hms.billing.manage")}
        canBeneficiary={ctx.hmsPerms.has("hms.beneficiary.manage")}
        canInsurance={ctx.hmsPerms.has("hms.insurance.manage")}
      />
    </div>
  );
}
