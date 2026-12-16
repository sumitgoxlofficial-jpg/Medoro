import { INDICATIVE_COUNTRIES, INDICATIVE_CURRENCIES } from "@/domain/globalcare/estimator";
import { recommendVerifiedHospitals } from "@/domain/globalcare/matching";
import { getStore } from "@/domain/globalcare/store";
import { GC_COMPLIANCE_NOTICE, GC_SPECIALTIES } from "@/domain/globalcare/types";
import { jsonGc, withGcApi } from "../_lib";

/**
 * Public Patient Discovery Catalog & Transparent Recommendation Endpoint:
 * - Only exposes verified hospitals (`verificationStatus === "verified"`). Unverified applicants are never returned here.
 * - Filters strictly by requested tenant public catalog (default `tenant-medoro-direct`).
 */
export async function GET(req: Request) {
  return withGcApi(req, async () => {
    const url = new URL(req.url);
    const specialty = url.searchParams.get("specialty") ?? "cardiac";
    const city = url.searchParams.get("city") ?? undefined;
    const language = url.searchParams.get("language") ?? "English";
    const tenantId = url.searchParams.get("tenantId") ?? "tenant-medoro-direct";

    const store = getStore();
    const verifiedHospitals = store.hospitals.filter(
      (h) => h.tenantId === tenantId && h.verificationStatus === "verified",
    );

    const recommendations = recommendVerifiedHospitals(verifiedHospitals, {
      specialtySlug: specialty,
      preferredCity: city || undefined,
      preferredLanguage: language,
    });

    return jsonGc({
      hospitals: verifiedHospitals,
      recommendations,
      specialties: GC_SPECIALTIES,
      countries: INDICATIVE_COUNTRIES,
      currencies: INDICATIVE_CURRENCIES,
      disclaimer: GC_COMPLIANCE_NOTICE,
    });
  });
}
