import { GlobalCareSubNav } from "@/components/globalcare/globalcare-nav";
import type { Metadata } from "next";
import { SiteFooter, WhatsAppFab } from "@/components/site/chrome";
import { GlobalCarePatientLanding } from "@/components/globalcare/patient-landing";
import { INDICATIVE_COUNTRIES, INDICATIVE_CURRENCIES } from "@/domain/globalcare/estimator";
import { getStore } from "@/domain/globalcare/store";
import { JsonLd } from "@/components/seo/json-ld";
import { pageMetadata, softwareApplicationSchema } from "@/lib/seo";

export const dynamic = "force-dynamic";

const DESC =
  "Compare verified Indian hospitals, estimate treatment and travel costs across currencies, organize medical reports with AI and track recovery.";

export const metadata: Metadata = pageMetadata({
  path: "/globalcare",
  title: "MEDORO GlobalCare AI | Medical Tourism & Patient OS",
  description: DESC,
  keywords: [
    "medical tourism India cost estimator",
    "international patient hospital portal India",
    "medical value travel software",
    "NABH JCI verified hospitals India",
    "MEDORO GlobalCare AI",
  ],
});

export default function GlobalCarePublicPage() {
  const store = getStore();
  // Strict safety rule: public discovery only surfaces verified partner hospitals on direct tenant
  const verifiedHospitals = store.hospitals.filter(
    (h) => h.tenantId === "tenant-medoro-direct" && h.verificationStatus === "verified",
  );

  return (
    <div className="site-root min-h-screen flex flex-col bg-[#FFFFFF]">
      <JsonLd
        data={softwareApplicationSchema({
          name: "MEDORO GlobalCare AI",
          description: DESC,
          path: "/globalcare",
          featureList: [
            "Multi-currency medical & travel budget estimator",
            "Verified NABH/JCI hospital discovery",
            "Consent-gated AI medical record structuring",
            "End-to-end 21-stage international patient coordination",
          ],
        })}
      />
      <GlobalCareSubNav />
      <main id="main" className="flex-1 scroll-mt-20">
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
