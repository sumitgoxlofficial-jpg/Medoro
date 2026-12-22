"use client";

import Link from "next/link";
import {
  ArrowLeftRight, ArrowUp, Boxes, Building2, Calculator, ChevronRight, Heart, LayoutGrid, LogIn, Mail,
  MapPin, MessageCircle, Scale, Store, type LucideIcon,
} from "lucide-react";
import { useT } from "@/lib/i18n-client";
import { UDYAM } from "@/lib/udyam";
import { WA_DEMO, Wordmark } from "@/components/site/brand";
import { COMPARE_LINKS, FEATURE_LINKS, HUBS, SOLUTION_LINKS, TOOL_LINKS, TOP_CITY_LINKS } from "@/data/site-links";
import { LANDING_LINKS } from "@/components/site/landing-links";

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
      ["Medoro GlobalCare AI", "/globalcare"],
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
    <nav aria-label={t(c.t)} data-footer-col className="flex flex-col gap-2 min-w-0">
      <span className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.09em] text-[#64748B] mb-1">
        <span className="size-7 rounded-lg bg-[#FFFFFF] border border-[#E2E4E1] flex items-center justify-center">
          <c.icon size={14} aria-hidden className="text-[#16836B]" />
        </span>
        {t(c.t)}
      </span>
      {links.map(([l, h]) => (
        <a
          key={l}
          href={h}
          className={`group flex items-start gap-1 text-[14px] hover:text-[#16836B] py-0.5 transition-colors ${
            c.all && h === c.all[1] ? "font-semibold text-[#16836B]" : "text-[#3F4752]"
          }`}
        >
          <ChevronRight
            size={13}
            aria-hidden
            className="flex-none mt-[4px] -ml-[16px] opacity-0 text-[#16836B] transition-all duration-200 group-hover:ml-0 group-hover:opacity-100"
          />
          <span>{t(l, { ctx: "site" })}</span>
        </a>
      ))}
    </nav>
  );
}

/**
 * Clean Editorial Architectural Footer (Section 15 — Footer.design aesthetic, light stone #F8F7F4).
 */
export function HomepageFooter() {
  const t = useT();
  const scrollToTop = () => {
    const lenis = window.__MEDORO_LENIS__;
    if (lenis && typeof lenis.scrollTo === "function") {
      lenis.scrollTo(0, { duration: 1.1 });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  return (
    <footer data-footer-stagger className="relative bg-[#F8F7F4] border-t border-[#E2E4E1] text-[#171A1D]">
      <div className="relative max-w-[1280px] mx-auto px-6 max-[640px]:px-4 pt-16 pb-10 flex flex-col gap-12 max-[640px]:pb-24">
        <div className="grid gap-10 grid-cols-1 min-[1040px]:grid-cols-12">
          <div data-footer-col className="min-[1040px]:col-span-4 flex flex-col gap-4">
            <Link href="/" aria-label={t("Medoro home")} className="site-logo self-start">
              <Wordmark size={21} />
            </Link>
            <p className="m-0 text-[15px] leading-[1.6] text-[#64748B] max-w-[340px]">
              {t("Medoro builds medical software and healthcare technology solutions: Medoro HMS, Medoro Hospital Automation, Medoro PharmaFlow, Medoro Pharmacy and Medoro Distribution.")}
            </p>
            <div className="rounded-2xl border border-[#C7CDD1] bg-white p-4 flex flex-col gap-2.5 max-w-[340px]">
              <a href={WA_DEMO} className="group text-[14.5px] font-semibold text-[#171A1D] flex gap-2.5 items-center hover:text-[#16836B]">
                <span className="size-8 rounded-lg bg-[#16836B] flex items-center justify-center flex-none">
                  <MessageCircle size={15} aria-hidden className="text-white" />
                </span>
                WhatsApp +91 73200 01062
              </a>
              <a href="mailto:hello@medoro.in" className="group text-[14.5px] font-medium text-[#3F4752] flex gap-2.5 items-center hover:text-[#16836B]">
                <span className="size-8 rounded-lg bg-[#F0F0EC] border border-[#E2E4E1] flex items-center justify-center flex-none">
                  <Mail size={15} aria-hidden className="text-[#16836B]" />
                </span>
                hello@medoro.in
              </a>
              <span className="text-[#64748B] text-[13px] pl-[42px]">{t("Monday to Saturday, 9 am to 9 pm IST")}</span>
            </div>
          </div>

          <div className="min-[1040px]:col-span-8 grid gap-x-6 gap-y-8 grid-cols-2 min-[720px]:grid-cols-4">
            {PRIMARY_COLS.map((c) => (
              <FootNav key={c.t} c={c} />
            ))}
          </div>
        </div>

        <div className="grid gap-x-6 gap-y-8 grid-cols-2 min-[720px]:grid-cols-3 min-[1040px]:grid-cols-6 border-t border-[#E2E4E1] pt-10">
          {MATRIX.map((c) => (
            <FootNav key={c.t} c={c} />
          ))}
        </div>

        <div className="border-t border-[#E2E4E1] pt-6 flex items-center justify-between gap-x-6 gap-y-3 flex-wrap text-[13.5px] text-[#64748B]">
          <span>
            <Heart size={14} aria-hidden className="inline -mt-0.5 mr-1.5 fill-[#16836B] text-[#16836B]" />
            {t("© 2026 Medoro. Made in India for Indian pharmacies.")}{" "}
            <a href={UDYAM.verifyUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 text-[#171A1D] hover:text-[#16836B]">
              {t("Udyam-registered MSME")} · {UDYAM.number}
            </a>
          </span>
          <span className="max-w-[540px]">
            {t("Medoro is business software. It does not give clinical advice; compliance responsibilities stay with the licensed pharmacist.")}
          </span>
          <button
            type="button"
            onClick={scrollToTop}
            className="home-magnetic inline-flex items-center gap-1.5 rounded-full border border-[#C7CDD1] bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-[#171A1D] hover:border-[#16836B] hover:text-[#16836B] cursor-pointer transition-colors"
          >
            <ArrowUp size={13} aria-hidden />
            {t("Back to top")}
          </button>
        </div>
      </div>
      <div aria-hidden className="overflow-hidden">
        <div data-signature className="text-center text-[15vw] font-bold leading-[.84] text-[#c9e4db] tracking-[-.05em]">MEDORO</div>
      </div>
    </footer>
  );
}
