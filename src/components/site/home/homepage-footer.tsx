"use client";
import Link from "next/link";
import { ArrowLeftRight, Boxes, Building2, Calculator, ChevronRight, Heart, LayoutGrid, LogIn, Mail, MapPin, MessageCircle, Scale, Store, type LucideIcon } from "lucide-react";
import { useT } from "@/lib/i18n-client";
import { UDYAM } from "@/lib/udyam";
import { WA_DEMO, Wordmark } from "@/components/site/brand";
import { COMPARE_LINKS, FEATURE_LINKS, HUBS, SOLUTION_LINKS, TOOL_LINKS, TOP_CITY_LINKS } from "@/data/site-links";
import { LANDING_LINKS } from "@/components/site/landing-links";
import { DottedPatternBackground, HalftonePattern } from "./background-engine";

type FootCol = { t: string; icon: LucideIcon; links: [string, string][]; all?: [string, string] };

const PRIMARY_COLS: FootCol[] = [
  {
    t: "Product",
    icon: Boxes,
    links: [
      ["Medoro HMS", "/hospital"],
      ["Medoro Hospital Automation", "/hospital/automation"],
      ["Medoro PharmaFlow", "/pharmaflow"],
      ["Medoro Pharmacy", "/pharmacy"],
      ["Medoro Distribution", "/distribution"],
      ["Video tours", "/#videos"],
      ["Medoro Pricing", "/pharmacy#pricing"],
    ],
  },
  {
    t: "Company",
    icon: Building2,
    links: [
      ["About Medoro", "/about-medoro"],
      ["Blog", "/blog"],
      ["Become a reference partner", "/partners"],
      ["Operating partners", "/partner-with-medoro"],
      ["Careers", "/careers"],
      ["Security & data", "/pharmacy#security"],
      ["Contact", "/legal#contact"],
    ],
  },
  {
    t: "Sign in",
    icon: LogIn,
    links: [
      ["Log in", "/signin"],
      ["Hospital HMS sign in", "/signin?next=/hms"],
      ["Create hospital account", "/hospital-signup"],
      ["Start 7-day free trial", "/trial"],
      ["Medoro employee login", "/staff/employee"],
      ["Operating partner login", "/operating-partner/login"],
    ],
  },
  {
    t: "Legal",
    icon: Scale,
    links: [
      ["Privacy policy", "/legal#privacy"],
      ["Terms of service", "/legal#terms"],
      ["Cancellation & refunds", "/legal#refund"],
      ["Cookie policy", "/legal#cookies"],
      ["DPDP rights", "/legal#dpdp"],
      ["Grievance officer", "/legal#grievance"],
    ],
  },
];

const MATRIX: FootCol[] = [
  { t: "Features", icon: LayoutGrid, links: FEATURE_LINKS, all: ["All features", HUBS.features] },
  { t: "Compare", icon: ArrowLeftRight, links: COMPARE_LINKS, all: ["All comparisons", HUBS.compare] },
  { t: "Free Pharmacy Tools", icon: Calculator, links: TOOL_LINKS, all: ["All free tools", HUBS.tools] },
  { t: "Solutions", icon: Store, links: SOLUTION_LINKS, all: ["All solutions", HUBS.solutions] },
  { t: "Top Cities", icon: MapPin, links: TOP_CITY_LINKS, all: ["All cities and states", HUBS.locations] },
  { t: "Pharmacy software", icon: Store, links: LANDING_LINKS.slice(0, 6) },
];

function FootNav({ c }: { c: FootCol }) {
  const t = useT();
  const links = c.all ? [...c.links, c.all] : c.links;
  return (
    <nav aria-label={t(c.t)} className="flex flex-col gap-2 min-w-0">
      <span className="flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-[0.09em] text-[#667085] mb-1">
        <span className="size-7 rounded-lg bg-[#FCFDFC] border border-[#DCE8E3] flex items-center justify-center">
          <c.icon size={14} aria-hidden className="text-[#123C2E]" />
        </span>
        {t(c.t)}
      </span>
      {links.map(([l, h]) => (
        <a
          key={l}
          href={h}
          className={`group flex items-start gap-1 text-[14.5px] hover:text-[#123C2E] py-0.5 transition-colors ${
            c.all && h === c.all[1] ? "font-semibold text-[#123C2E]" : "text-[#4B5563]"
          }`}
        >
          <ChevronRight
            size={13}
            aria-hidden
            className="flex-none mt-[4px] -ml-[16px] opacity-0 text-[#10B981] transition-all duration-200 group-hover:ml-0 group-hover:opacity-100"
          />
          <span>{t(l, { ctx: "site" })}</span>
        </a>
      ))}
    </nav>
  );
}

/**
 * Homepage-only Editorial Footer (Part 14, informed by footer.design research):
 * Keeps product pages' SiteFooter untouched while providing a crisp architectural layout,
 * clear inquiry links, verified Udyam/legal links, and subtle dotted halftone accents.
 */
export function HomepageFooter() {
  const t = useT();
  return (
    <footer className="relative overflow-hidden bg-[#F8FAF9] border-t border-[#DCE8E3]">
      <DottedPatternBackground variant="fine" fade="radial" />
      <HalftonePattern position="top-right" tone="mint" className="opacity-45" />

      <div className="relative max-w-[1200px] min-[1360px]:max-w-[1320px] mx-auto px-6 max-[640px]:px-4 pt-16 pb-10 flex flex-col gap-12 max-[640px]:pb-24">
        {/* Top Row: Brand Summary + Inquiry Card + 4 Main Navigation Columns */}
        <div className="grid gap-10 grid-cols-1 min-[1040px]:grid-cols-12">
          <div className="min-[1040px]:col-span-4 flex flex-col gap-4">
            <Link href="/" aria-label={t("Medoro home")} className="site-logo self-start">
              <Wordmark size={21} />
            </Link>
            <p className="m-0 text-[15px] leading-[1.6] text-[#667085] max-w-[340px]">
              {t("Medoro builds medical software and healthcare technology solutions: Medoro HMS, Medoro Hospital Automation, Medoro PharmaFlow, Medoro Pharmacy and Medoro Distribution.")}
            </p>
            <div className="rounded-2xl border border-[#DCE8E3] bg-white p-4 flex flex-col gap-2.5 max-w-[340px]">
              <a href={WA_DEMO} className="group text-[14.5px] font-semibold text-[#111827] flex gap-2.5 items-center hover:text-[#123C2E]">
                <span className="size-8 rounded-lg bg-[#D1FAE5] flex items-center justify-center flex-none">
                  <MessageCircle size={15} aria-hidden className="text-[#123C2E]" />
                </span>
                WhatsApp +91 73200 01062
              </a>
              <a href="mailto:hello@medoro.in" className="group text-[14.5px] font-medium text-[#4B5563] flex gap-2.5 items-center hover:text-[#123C2E]">
                <span className="size-8 rounded-lg bg-[#F8FAF9] border border-[#DCE8E3] flex items-center justify-center flex-none">
                  <Mail size={15} aria-hidden className="text-[#123C2E]" />
                </span>
                hello@medoro.in
              </a>
              <span className="text-[#667085] text-[13px] pl-[42px]">{t("Monday to Saturday, 9 am to 9 pm IST")}</span>
            </div>
          </div>

          <div className="min-[1040px]:col-span-8 grid gap-x-6 gap-y-8 grid-cols-2 min-[720px]:grid-cols-4">
            {PRIMARY_COLS.map((c) => (
              <FootNav key={c.t} c={c} />
            ))}
          </div>
        </div>

        {/* SEO Discovery Matrix */}
        <div className="grid gap-x-6 gap-y-8 grid-cols-2 min-[720px]:grid-cols-3 min-[1040px]:grid-cols-6 border-t border-[#DCE8E3] pt-10">
          {MATRIX.map((c) => (
            <FootNav key={c.t} c={c} />
          ))}
        </div>

        {/* Bottom Legal & Verified Identity Bar */}
        <div className="border-t border-[#DCE8E3] pt-6 flex justify-between gap-x-6 gap-y-3 flex-wrap text-[13.5px] text-[#667085]">
          <span>
            <Heart size={14} aria-hidden className="site-beat inline -mt-0.5 mr-1.5 fill-[#10B981] text-[#10B981]" />
            {t("© 2026 Medoro. Made in India for Indian pharmacies.")}{" "}
            <a href={UDYAM.verifyUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-[#111827]">
              {t("Udyam-registered MSME")} · {UDYAM.number}
            </a>
          </span>
          <span className="max-w-[640px]">
            {t("Medoro is business software. It does not give clinical advice; compliance responsibilities stay with the licensed pharmacist.")}
          </span>
        </div>
      </div>
    </footer>
  );
}
