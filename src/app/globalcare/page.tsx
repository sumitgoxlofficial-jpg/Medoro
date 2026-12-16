import type { Metadata } from "next";
import { SiteFooter, SiteHeader, WhatsAppFab } from "@/components/site/chrome";
import { GlobalCareSubNav } from "@/components/globalcare/globalcare-nav";
import { GlobalCarePatientLanding } from "@/components/globalcare/patient-landing";
import { INDICATIVE_COUNTRIES, INDICATIVE_CURRENCIES } from "@/domain/globalcare/estimator";
import { getStore } from "@/domain/globalcare/store";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  path: "/globalcare",
  title: "MEDORO GlobalCare AI | Medical Tourism & Patient OS",
  description:
    "Explore accredited Indian hospitals, calculate indicative treatment and travel budgets across currencies, submit medical reports with AI structuring, and coordinate recovery end-to-end.",
});

export default function GlobalCarePublicPage() {
  const store = getStore();
  // Strict safety rule: public discovery only surfaces verified partner hospitals on direct tenant
  const verifiedHospitals = store.hospitals.filter(
    (h) => h.tenantId === "tenant-medoro-direct" && h.verificationStatus === "verified",
  );

  return (
    <div className="site-root min-h-screen flex flex-col bg-[#FFFFFF]">
      <SiteHeader />
      <GlobalCareSubNav />
      <main id="main" className="flex-1">
        <GlobalCarePatientLanding
          initialHospitals={verifiedHospitals}
          countries={INDICATIVE_COUNTRIES}
          currencies={INDICATIVE_CURRENCIES}
        />
      </main>
      <SiteFooter />
      <WhatsAppFab />
    </div>
  );
}
