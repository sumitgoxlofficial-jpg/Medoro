"use client";
import Link from "next/link";
import { ArrowLeftRight, Boxes, Building2, Calculator, ChevronRight, Heart, LayoutGrid, LogIn, Mail, MapPin, MessageCircle, Scale, Store, type LucideIcon } from "lucide-react";
import { useT } from "@/lib/i18n-client";
import { UDYAM } from "@/lib/udyam";
import { WA_DEMO, Wordmark } from "@/components/site/brand";
import { COMPARE_LINKS, FEATURE_LINKS, HUBS, SOLUTION_LINKS, TOOL_LINKS, TOP_CITY_LINKS } from "@/data/site-links";
import { LANDING_LINKS } from "@/components/site/landing-links";
import { DottedPatternBackground } from "./background-engine";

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
      <span className="flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-[0.09em] text-[#D1FAE5]/70 mb-1">
        <span className="size-7 rounded-lg bg-[#0B2119] border border-white/15 flex items-center justify-center">
          <c.icon size={14} aria-hidden className="text-[#10B981]" />
        </span>
        {t(c.t)}
      </span>
      {links.map(([l, h]) => (
        <a
          key={l}
          href={h}
          className={`group flex items-start gap-1 text-[14.5px] hover:text-[#10B981] py-0.5 transition-colors ${
            c.all && h === c.all[1] ? "font-semibold text-[#10B981]" : "text-[#D1FAE5]/80"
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
 * Homepage-only Dark Obsidian Architectural Footer:
 * Matches the #07120E / #0B2119 / #10B981 / #D1FAE5 / #FFFFFF design language
 * while keeping shared SiteFooter untouched on product pages.
 */
export function HomepageFooter() {
  const t = useT();
  return (
    <footer className="relative overflow-hidden bg-[#07120E]/92 border-t border-white/10 text-white">
      <DottedPatternBackground variant="mint" fade="radial" className="opacity-25" />

      <div className="relative max-w-[1240px] min-[1360px]:max-w-[1360px] mx-auto px-6 max-[640px]:px-4 pt-16 pb-10 flex flex-col gap-12 max-[640px]:pb-24">
        <div className="grid gap-10 grid-cols-1 min-[1040px]:grid-cols-12">
          <div className="min-[1040px]:col-span-4 flex flex-col gap-4">
            <Link href="/" aria-label={t("Medoro home")} className="site-logo self-start">
              <Wordmark size={21} />
            </Link>
            <p className="m-0 text-[15px] leading-[1.6] text-[#D1FAE5]/75 max-w-[340px]">
              {t("Medoro builds medical software and healthcare technology solutions: Medoro HMS, Medoro Hospital Automation, Medoro PharmaFlow, Medoro Pharmacy and Medoro Distribution.")}
            </p>
            <div className="rounded-2xl border border-[#10B981]/30 bg-[#0B2119] p-4 flex flex-col gap-2.5 max-w-[340px]">
              <a href={WA_DEMO} className="group text-[14.5px] font-semibold text-white flex gap-2.5 items-center hover:text-[#10B981]">
                <span className="size-8 rounded-lg bg-[#10B981] flex items-center justify-center flex-none">
                  <MessageCircle size={15} aria-hidden className="text-[#07120E]" />
                </span>
                WhatsApp +91 73200 01062
              </a>
              <a href="mailto:hello@medoro.in" className="group text-[14.5px] font-medium text-[#D1FAE5]/85 flex gap-2.5 items-center hover:text-[#10B981]">
                <span className="size-8 rounded-lg bg-white/[0.06] border border-white/15 flex items-center justify-center flex-none">
                  <Mail size={15} aria-hidden className="text-[#10B981]" />
                </span>
                hello@medoro.in
              </a>
              <span className="text-[#D1FAE5]/65 text-[13px] pl-[42px]">{t("Monday to Saturday, 9 am to 9 pm IST")}</span>
            </div>
          </div>

          <div className="min-[1040px]:col-span-8 grid gap-x-6 gap-y-8 grid-cols-2 min-[720px]:grid-cols-4">
            {PRIMARY_COLS.map((c) => (
              <FootNav key={c.t} c={c} />
            ))}
          </div>
        </div>

        <div className="grid gap-x-6 gap-y-8 grid-cols-2 min-[720px]:grid-cols-3 min-[1040px]:grid-cols-6 border-t border-white/10 pt-10">
          {MATRIX.map((c) => (
            <FootNav key={c.t} c={c} />
          ))}
        </div>

        <div className="border-t border-white/10 pt-6 flex justify-between gap-x-6 gap-y-3 flex-wrap text-[13.5px] text-[#D1FAE5]/70">
          <span>
            <Heart size={14} aria-hidden className="site-beat inline -mt-0.5 mr-1.5 fill-[#10B981] text-[#10B981]" />
            {t("© 2026 Medoro. Made in India for Indian pharmacies.")}{" "}
            <a href={UDYAM.verifyUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 text-[#D1FAE5] hover:text-[#10B981]">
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
