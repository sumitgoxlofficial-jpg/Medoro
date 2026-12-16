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
    const country = url.searchParams.get("country") ?? "BD";
    const specialty = url.searchParams.get("specialty") ?? "cardiac";
    const city = url.searchParams.get("city") ?? "New Delhi";
    const tier = (url.searchParams.get("tier") ?? "standard") as "economy" | "standard" | "premium" | "custom";
    const attendants = Number(url.searchParams.get("attendants") ?? "1");
    const currency = url.searchParams.get("currency") ?? "USD";

    const estimate = calculateTreatmentAndTripEstimate({
      countryCode: country,
      specialtySlug: specialty,
      city,
      budgetTier: tier,
      attendants: Number.isFinite(attendants) ? attendants : 1,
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
