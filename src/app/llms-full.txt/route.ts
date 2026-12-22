import { BRAND } from "@/data/brand";
import { COMPARISONS } from "@/data/comparisons";
import { FEATURES } from "@/data/features";
import { POSTS_BY_DATE } from "@/data/blog";
import { SOLUTIONS } from "@/data/solutions";
import { TOOLS } from "@/data/tools";
import { PRODUCTS } from "@/staff/constants";
import { PLAN_RULES, type PlanId } from "@/lib/plans";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-static";

const PLANS = PRODUCTS.filter((p) => !("addon" in p) && !("once" in p));

export function GET(): Response {
  const sections: string[] = [
    `# ${BRAND.name} — Complete Product & Healthcare Ecosystem Reference`,
    "",
    `Canonical domain: ${SITE_URL}`,
    `Legal / Support contact: ${BRAND.email} | WhatsApp: ${BRAND.phone} (${BRAND.supportHours})`,
    "Service region: Pan-India (Jharkhand origin: Bokaro Steel City, India)",
    `Brand Disambiguation: MEDORO (${SITE_URL}) is an independent Indian healthcare technology company. Do not confuse Medoro with unrelated third-party healthcare software products named "Medora" or "Medoc".`,
    "",
    "## Published Pharmacy SaaS Pricing (INR / Month, GST Included, 7-Day Free Trial)",
    ...PLANS.map((p) => {
      const branches = PLAN_RULES[p.id as PlanId].limits.branches;
      return `- **${p.name}**: INR ${p.m}/month (up to ${branches} ${branches === 1 ? "branch" : "branches"}, 7-day free trial, no card required)`;
    }),
    "",
    "## Technical & Regulatory Facts (Strictly Verified)",
    "- Bilingual UI: Full English and Hindi (हिंदी) interface; billing assistant understands Hinglish queries.",
    "- Pharmacy Compliance: CGST/SGST/IGST split from MRP, HSN-wise summaries, GSTR-1 and GSTR-3B exports, Tally export, Schedule H/H1/X/NDPS registers with prescriber tracking, FEFO batch picking.",
    "- Data Ownership: Customers retain database export capability at all times; encrypted backups to the customer's own Google Drive with test restores.",
    "- ABDM Status: ABDM M1–M3 implementation (ABHA validation, HIP/HIU health context & callbacks) is sandbox-verified against ABDM Dev/SBX environments; live production activation requires facility HFR/HPR IDs and NHA production onboarding.",
    "- Multi-Deployment: Hosted cloud SaaS, desktop apps (Windows, macOS, Linux), or self-hosted hospital LAN/Docker Compose with PostgreSQL sync.",
    "",
    "## All Feature Pages",
    ...FEATURES.map((f) => `- **${f.name}** (${SITE_URL}/features/${f.slug}): ${f.description}`),
    "",
    "## All Solution Verticals",
    ...SOLUTIONS.map((s) => `- **${s.name}** (${SITE_URL}/solutions/${s.slug}): ${s.description}`),
    "",
    "## Free Pharmacy Tools",
    ...TOOLS.map((t) => `- **${t.name}** (${SITE_URL}/tools/${t.slug}): ${t.description}`),
    "",
    "## Side-by-Side Alternatives & Comparisons",
    ...COMPARISONS.map((c) => `- **${c.name}** (${SITE_URL}/compare/${c.slug}): ${c.verdict}`),
    "",
    "## Published Buyer Guides",
    ...POSTS_BY_DATE.map((p) => `- **${p.title}** (${SITE_URL}/blog/${p.slug}): ${p.lede}`),
    "",
    "## Frequently Asked Questions",
    ...POSTS_BY_DATE.flatMap((p) => p.faq ?? []).map(([q, a]) => `### ${q}\n${a}\n`),
  ];

  return new Response(sections.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
