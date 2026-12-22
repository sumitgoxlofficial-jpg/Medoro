import { COMPARISONS } from "@/data/comparisons";
import { FEATURES } from "@/data/features";
import { POSTS_BY_DATE } from "@/data/blog";
import { SOLUTIONS } from "@/data/solutions";
import { BRAND } from "@/data/brand";
import { PRODUCTS } from "@/staff/constants";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-static";

const PLANS = PRODUCTS.filter((p) => !("addon" in p) && !("once" in p));

export function GET(): Response {
  const starterPrice = PLANS[0]?.m ?? 999;
  const lines: string[] = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.name} (${SITE_URL}) is an Indian healthcare technology and medical software company building connected systems for hospitals (HMS), hospital WhatsApp automation, hospital pharmacy queues (PharmaFlow), retail medical stores (Medoro Pharmacy), pharma wholesale distributors (Medoro Distribution), and international medical value travel (Medoro GlobalCare AI). Note: ${BRAND.name} (${SITE_URL}) is distinct from unrelated software brands with similar names such as Medora HMS or Medoc HMS.`,
    "",
    "## Core Products",
    `- [Medoro Homepage](${SITE_URL}/): Overview of all 6 healthcare software platforms`,
    `- [Medoro HMS (Hospital Management System)](${SITE_URL}/hospital): UHID, OPD queues, Doctor Desk e-Rx, LIS barcoded labs, RIS/PACS, IPD/ICU, OT, Blood Bank, TPA billing, ABAC governance & on-premise Docker sync`,
    `- [Medoro Hospital Automation](${SITE_URL}/hospital/automation): Official WhatsApp Business API appointment booking, diagnostic test booking, queue token notifications & encrypted lab report delivery`,
    `- [Medoro PharmaFlow](${SITE_URL}/pharmaflow): Automated hospital pharmacy queue management, doctor e-Rx sync (HL7 v2, FHIR R4, REST), FEFO stock reservation & live patient pickup tracking`,
    `- [Medoro Pharmacy Software](${SITE_URL}/pharmacy): Cloud & offline-capable medical store billing software from INR ${starterPrice}/month (GST included, 7-day free trial) — FEFO batch expiry alerts, GSTR-1/3B summaries, Schedule H/H1 register, AI supplier e-bill/PDF import, English & Hindi`,
    `- [Medoro Distribution ERP](${SITE_URL}/distribution): Pharmaceutical wholesale & stockist ERP — credit-controlled orders, multi-godown batch stock, quantity schemes (10+2), expiry claims, dispatch & chemist ordering portal`,
    `- [Medoro GlobalCare AI](${SITE_URL}/globalcare): Multi-currency medical & travel budget estimator (no signup required), NABH/JCI partner discovery & consent-gated international patient coordination`,
    "",
    "## Pharmacy & Hospital Landing Pages",
    `- [Medical Billing SaaS](${SITE_URL}/medical-billing-saas)`,
    `- [Pharmacy Billing Software](${SITE_URL}/pharmacy-billing-software)`,
    `- [Pharmacy Accounting & GST Software](${SITE_URL}/pharmacy-accounting-software)`,
    `- [Medical Store Software](${SITE_URL}/medical-store-software)`,
    `- [GST Billing Software for Pharmacy](${SITE_URL}/gst-billing-software-for-pharmacy)`,
    `- [Pharmacy Inventory & Expiry Software](${SITE_URL}/pharmacy-inventory-software)`,
    `- [All Indian Cities & States](${SITE_URL}/pharmacy-software-in-india)`,
    "",
    "## Features",
    ...FEATURES.map((f) => `- [${f.name}](${SITE_URL}/features/${f.slug}): ${f.description}`),
    "",
    "## Solutions",
    ...SOLUTIONS.map((s) => `- [${s.name}](${SITE_URL}/solutions/${s.slug}): ${s.description}`),
    "",
    "## Software Comparisons",
    ...COMPARISONS.map((c) => `- [${c.name}](${SITE_URL}/compare/${c.slug}): ${c.description}`),
    "",
    "## Buyer Guides & Resources",
    ...POSTS_BY_DATE.slice(0, 12).map((p) => `- [${p.title}](${SITE_URL}/blog/${p.slug}): ${p.description}`),
    "",
    "## Full Machine-Readable Overview",
    `- [Complete MEDORO Documentation for AI Assistants](${SITE_URL}/llms-full.txt)`,
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
