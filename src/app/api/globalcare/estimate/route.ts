import {
  calculateTreatmentAndTripEstimate,
  INDICATIVE_COUNTRIES,
  INDICATIVE_CURRENCIES,
  renderEstimatePdf,
} from "@/domain/globalcare/estimator";
import { jsonGc, withGcApi } from "../_lib";

export async function GET(req: Request) {
  return withGcApi(req, async () => {
    const url = new URL(req.url);
    const sp = url.searchParams;
    const country = sp.get("country") ?? "BD";
    const specialty = sp.get("specialty") ?? "cardiac";
    const procedureName = sp.get("procedure") ?? undefined;
    const city = sp.get("city") ?? "New Delhi";
    const tier = (sp.get("tier") ?? "standard") as "economy" | "standard" | "premium" | "custom";
    const attendants = Number(sp.get("attendants") ?? "1");
    const hospitalDays = sp.get("hospitalDays") ? Number(sp.get("hospitalDays")) : undefined;
    const recoveryDays = sp.get("recoveryDays") ? Number(sp.get("recoveryDays")) : undefined;
    const accommodationUsd = sp.get("accommodationUsd") ? Number(sp.get("accommodationUsd")) : undefined;
    const includeFlights = sp.get("includeFlights") !== "false";
    const includeInterpreter = sp.get("includeInterpreter") !== "false";
    const contingencyPercent = sp.get("contingency") ? Number(sp.get("contingency")) : 10;
    const currency = sp.get("currency") ?? "USD";

    const estimate = calculateTreatmentAndTripEstimate({
      countryCode: country,
      specialtySlug: specialty,
      procedureName,
      city,
      budgetTier: tier,
      attendants: Number.isFinite(attendants) ? attendants : 1,
      hospitalDaysOverride: hospitalDays && Number.isFinite(hospitalDays) ? hospitalDays : undefined,
      recoveryDaysOverride: recoveryDays !== undefined && Number.isFinite(recoveryDays) ? recoveryDays : undefined,
      accommodationPerNightUsdOverride: accommodationUsd && Number.isFinite(accommodationUsd) ? accommodationUsd : undefined,
      includeFlights,
      includeInterpreter,
      contingencyPercent: Number.isFinite(contingencyPercent) ? contingencyPercent : 10,
      currency,
    });

    if (url.searchParams.get("format") === "pdf") {
      const bytes = await renderEstimatePdf(estimate);
      return new Response(Buffer.from(bytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="medoro-globalcare-estimate-${specialty}.pdf"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return jsonGc({
      estimate,
      countries: INDICATIVE_COUNTRIES,
      currencies: INDICATIVE_CURRENCIES,
    });
  });
}

export async function POST(req: Request) {
  return withGcApi(
    req,
    async () => {
      const url = new URL(req.url);
      const body = await req.json();
      const estimate = calculateTreatmentAndTripEstimate(body);
      if (url.searchParams.get("format") === "pdf") {
        const bytes = await renderEstimatePdf(estimate);
        return new Response(Buffer.from(bytes), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="medoro-globalcare-estimate-${estimate.input.specialtySlug}.pdf"`,
            "Cache-Control": "no-store",
          },
        });
      }
      return jsonGc({ estimate });
    },
    { mutate: true },
  );
}
