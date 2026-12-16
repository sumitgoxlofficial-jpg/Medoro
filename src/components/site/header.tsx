"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Boxes, BriefcaseBusiness, Building2, Calculator, ChevronDown, FileText, Globe, Handshake, Home, Hospital, LogIn, Mail, Menu,
  MessageCircle, Pill, PlayCircle, ScanBarcode, Sparkles, Stethoscope, UserRound, Users, Warehouse, X, type LucideIcon,
} from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import type { Lang } from "@/lib/tr";
import { setLang } from "@/app/app/actions";
import { Wordmark } from "./brand";

export const NAV: [string, string][] = [
  ["Home", "/"],
  ["Hospital Management System", "/hospital"],
  ["Hospital Automation", "/hospital/automation"],
  ["PharmaFlow", "/pharmaflow"],
  ["Pharmacy Management", "/pharmacy"],
  ["Distribution Management", "/distribution"],
  ["Industries", "/#serve"],
  ["About Medoro", "/about-medoro"],
  ["Video tours", "/#videos"],
  ["Free Pharmacy Tools", "/tools"],
  ["Blog", "/blog"],
  ["Contact", "/#contact"],
];

type SolutionNav = {
  Icon: LucideIcon;
  label: string;
  sub: string;
  href: string;
};

const SOLUTIONS_MENU: SolutionNav[] = [
  { Icon: Hospital, label: "Hospital Management System", sub: "Medoro HMS · OPD, IPD, LIS, RIS & TPA billing", href: "/hospital" },
  { Icon: MessageCircle, label: "Hospital Automation", sub: "WhatsApp appointments, queues & report delivery", href: "/hospital/automation" },
  { Icon: Pill, label: "PharmaFlow", sub: "Smart hospital pharmacy & medicine collection queues", href: "/pharmaflow" },
  { Icon: ScanBarcode, label: "Pharmacy Management", sub: "Medoro Pharmacy · Retail POS, batch stock & GST", href: "/pharmacy" },
  { Icon: Warehouse, label: "Distribution Management", sub: "Medoro Distribution · Wholesale billing & godowns", href: "/distribution" },
  { Icon: Globe, label: "GlobalCare AI", sub: "AI medical tourism, cost estimator & international patient OS", href: "/globalcare" },
];

const RESOURCES_MENU: SolutionNav[] = [
  { Icon: PlayCircle, label: "Video tours", sub: "Walkthroughs and interactive product previews", href: "/#videos" },
  { Icon: Calculator, label: "Free Pharmacy Tools", sub: "PTR/PTS margin, HSN/GST & credit calculators", href: "/tools" },
  { Icon: FileText, label: "Blog", sub: "Guides for pharmacies, distributors and hospitals", href: "/blog" },
  { Icon: Handshake, label: "Referral partner", sub: "Refer pharmacies and distributors, and earn with Medoro", href: "/partners" },
  { Icon: Users, label: "Operating partners", sub: "Run a regional Medoro sales team", href: "/partner-with-medoro" },
  { Icon: BriefcaseBusiness, label: "Careers", sub: "Help build connected healthcare software", href: "/careers" },
];

/**
 * EN / हिंदी for the public site. Sets the same `medoro_lang` cookie as the app's switch (works without signing in),
 * then re-renders the page from the server in the new language.
 */
export function SiteLangSwitch({ className = "" }: { className?: string }) {
  const lang = useLang();
  const router = useRouter();
  const [pending, start] = useTransition();
  const pick = (l: Lang) => {
    try { localStorage.removeItem("medoro-site-lang"); } catch {}
    if (l !== lang) start(async () => { await setLang(l); router.refresh(); });
  };
  const b = (l: Lang, label: string) => (
    <button
      key={l}
      type="button"
      lang={l}
      aria-pressed={lang === l}
      disabled={pending}
      onClick={() => pick(l)}
      className={`h-9 px-2 rounded-md text-[14px] font-medium cursor-pointer transition-colors disabled:cursor-wait ${
        lang === l ? "bg-white text-[var(--s-ink)] shadow-[0_1px_2px_rgba(14,22,20,.12)]" : "text-[var(--s-muted)] hover:text-[var(--s-ink)]"
      }`}
    >
      {label}
    </button>
  );
  return (
    <div role="group" aria-label="Language / भाषा" className={`inline-flex flex-none gap-0.5 p-[3px] rounded-lg bg-[var(--s-soft)] border border-[var(--s-line)] ${className}`}>
      {b("en", "EN")}
      {b("hi", "हिंदी")}
    </div>
  );
}

/**
 * The homepage hero used to keep its own language in localStorage. A visitor who picked हिंदी there and has no
 * language cookie yet gets the cookie once, so the whole site (and the app) opens in Hindi.
 */
export function SiteLangCarryOver() {
  const router = useRouter();
  useEffect(() => {
    let old: string | null = null;
    try { old = localStorage.getItem("medoro-site-lang"); localStorage.removeItem("medoro-site-lang"); } catch {}
    if (old === "hi") void setLang("hi").then(() => router.refresh());
  }, [router]);
  return null;
}

export function SiteHeader() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [hoverMenu, setHoverMenu] = useState<"solutions" | "resources" | null>(null);
  const [pinnedMenu, setPinnedMenu] = useState<"solutions" | "resources" | null>(null);
  const menu = pinnedMenu ?? hoverMenu;
  const closeMenus = () => {
    setHoverMenu(null);
    setPinnedMenu(null);
  };
  const togglePinned = (target: "solutions" | "resources") => {
    if (pinnedMenu === target) {
      closeMenus();
    } else {
      setPinnedMenu(target);
      setHoverMenu(target);
    }
  };
  const [scrolled, setScrolled] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 8);
    f();
    window.addEventListener("scroll", f, { passive: true });
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        closeMenus();
      }
    };
    const clickOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) closeMenus();
    };
    window.addEventListener("keydown", k);
    window.addEventListener("mousedown", clickOutside);
    return () => {
      window.removeEventListener("scroll", f);
      window.removeEventListener("keydown", k);
      window.removeEventListener("mousedown", clickOutside);
    };
  }, []);

  return (
    <header
      ref={headerRef}
      className={`site-head sticky top-0 z-40 bg-white/95 supports-[backdrop-filter]:bg-white/80 backdrop-blur border-b transition-[border-color,box-shadow] duration-300 ${
        scrolled || open ? "border-[var(--s-line)] shadow-[0_8px_24px_-18px_rgba(11,94,91,.35)]" : "border-transparent"
      }`}
    >
      {/* Soft moving tint, a faint dot band and floating sparkles behind the bar; a gradient line slides along the bottom. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="site-head-tint absolute inset-0" />
        <div className="site-head-dots absolute inset-y-0 left-0 w-[38%]" />
        <div className="site-head-dots absolute inset-y-0 right-0 w-[30%] [transform:scaleX(-1)]" />
        {[
          ["left-[6%] top-[18%]", "#14B8A6", 0],
          ["left-[31%] bottom-[14%]", "#F5C451", 1],
          ["right-[34%] top-[16%]", "#8FD3C6", 2],
          ["right-[4%] bottom-[18%]", "#F28B82", 3],
        ].map(([pos, c, i]) => (
          <svg key={String(i)} viewBox="0 0 10 10" className={`site-head-spark absolute size-2.5 ${pos}`} style={{ animationDelay: `${-Number(i) * 0.9}s` }}>
            <path d="M5 0l1.2 3.8L10 5 6.2 6.2 5 10 3.8 6.2 0 5l3.8-1.2z" fill={String(c)} />
          </svg>
        ))}
        <div className="site-head-line absolute inset-x-0 bottom-0 h-[2px]" />
      </div>
      <div className="relative max-w-[1200px] min-[1280px]:max-w-[1360px] min-[1500px]:max-w-[1440px] min-[1800px]:max-w-[1740px] mx-auto h-16 px-6 flex items-center gap-3 min-[1280px]:gap-4 min-[1440px]:gap-5 min-[1800px]:gap-6 max-[1099px]:gap-4 max-[959px]:gap-3 max-[640px]:px-4">
        <Link href="/" aria-label={t("Medoro home")} className="site-logo flex-none">
          <Wordmark size={21} />
        </Link>
        <nav aria-label={t("Main")} className="hidden min-[1180px]:flex items-center gap-0.5 flex-1 min-w-0 text-[13.5px] min-[1280px]:text-[14px] min-[1440px]:text-[15px]">
          <Link href="/" className="site-nav group relative flex items-center gap-1.5 px-1.5 min-[1280px]:px-2 min-[1440px]:px-2.5 py-2 rounded-md text-[var(--s-ink-2)] hover:text-[var(--s-ink)] hover:bg-[var(--s-soft)] transition-colors whitespace-nowrap">
            <Home size={15} aria-hidden className="site-nav-ico max-[1699px]:hidden text-[var(--s-brand)]" />
            {t("Home", { ctx: "site" })}
          </Link>

          <div
            className="relative"
            onMouseEnter={() => setHoverMenu("solutions")}
            onMouseLeave={() => setHoverMenu((cur) => (cur === "solutions" ? null : cur))}
          >
            <button
              type="button"
              aria-expanded={menu === "solutions"}
              aria-controls="nav-solutions-panel"
              onClick={() => togglePinned("solutions")}
              className={`site-nav group relative flex items-center gap-1 px-1.5 min-[1280px]:px-2 min-[1440px]:px-2.5 py-2 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                menu === "solutions" ? "text-[var(--s-ink)] bg-[var(--s-soft)]" : "text-[var(--s-ink-2)] hover:text-[var(--s-ink)] hover:bg-[var(--s-soft)]"
              }`}
            >
              <Boxes size={15} aria-hidden className="site-nav-ico max-[1699px]:hidden text-[var(--s-brand)]" />
              {t("Solutions", { ctx: "site" })}
              <ChevronDown size={14} aria-hidden className={`transition-transform duration-200 ${menu === "solutions" ? "rotate-180 text-[var(--s-brand)]" : "text-[var(--s-muted)]"}`} />
            </button>
            <div
              id="nav-solutions-panel"
              hidden={menu !== "solutions"}
              className="absolute left-0 top-full pt-2 w-[360px] z-50"
            >
              <div className="rounded-xl border border-[var(--s-line)] bg-white p-2 shadow-[0_20px_48px_-16px_rgba(14,22,20,.22)] flex flex-col gap-1">
                {SOLUTIONS_MENU.map(({ Icon, label, sub, href }) => (
                  <a
                    key={href}
                    href={href}
                    onClick={closeMenus}
                    className={`${menu === "solutions" ? "flex" : "hidden"} group items-start gap-3 rounded-lg p-2.5 text-[var(--s-ink)] hover:bg-[var(--s-soft)] transition-colors`}
                  >
                    <span className="size-9 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center flex-none mt-0.5">
                      <Icon size={17} aria-hidden className="text-[var(--s-brand)]" />
                    </span>
                    <span className="flex flex-col min-w-0">
                      <span className="text-[14.5px] font-semibold leading-snug group-hover:text-[var(--s-brand)]">{t(label, { ctx: "site" })}</span>
                      <span className="text-[12.5px] leading-snug text-[var(--s-muted)]">{t(sub)}</span>
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </div>

          <Link href="/#serve" className="site-nav group relative flex items-center gap-1.5 px-1.5 min-[1280px]:px-2 min-[1440px]:px-2.5 py-2 rounded-md text-[var(--s-ink-2)] hover:text-[var(--s-ink)] hover:bg-[var(--s-soft)] transition-colors whitespace-nowrap">
            <Stethoscope size={15} aria-hidden className="site-nav-ico max-[1699px]:hidden text-[var(--s-brand)]" />
            {t("Industries", { ctx: "site" })}
          </Link>

          <Link href="/about-medoro" className="site-nav group relative flex items-center gap-1.5 px-1.5 min-[1280px]:px-2 min-[1440px]:px-2.5 py-2 rounded-md text-[var(--s-ink-2)] hover:text-[var(--s-ink)] hover:bg-[var(--s-soft)] transition-colors whitespace-nowrap">
            <Building2 size={15} aria-hidden className="site-nav-ico max-[1699px]:hidden text-[var(--s-brand)]" />
            {t("About Medoro", { ctx: "site" })}
          </Link>

          <div
            className="relative"
            onMouseEnter={() => setHoverMenu("resources")}
            onMouseLeave={() => setHoverMenu((cur) => (cur === "resources" ? null : cur))}
          >
            <button
              type="button"
              aria-expanded={menu === "resources"}
              aria-controls="nav-resources-panel"
              onClick={() => togglePinned("resources")}
              className={`site-nav group relative flex items-center gap-1 px-1.5 min-[1280px]:px-2 min-[1440px]:px-2.5 py-2 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                menu === "resources" ? "text-[var(--s-ink)] bg-[var(--s-soft)]" : "text-[var(--s-ink-2)] hover:text-[var(--s-ink)] hover:bg-[var(--s-soft)]"
              }`}
            >
              <PlayCircle size={15} aria-hidden className="site-nav-ico max-[1699px]:hidden text-[var(--s-brand)]" />
              {t("Resources", { ctx: "site" })}
              <ChevronDown size={14} aria-hidden className={`transition-transform duration-200 ${menu === "resources" ? "rotate-180 text-[var(--s-brand)]" : "text-[var(--s-muted)]"}`} />
            </button>
            <div
              id="nav-resources-panel"
              hidden={menu !== "resources"}
              className="absolute left-0 top-full pt-2 w-[320px] z-50"
            >
              <div className="rounded-xl border border-[var(--s-line)] bg-white p-2 shadow-[0_20px_48px_-16px_rgba(14,22,20,.22)] flex flex-col gap-1">
                {RESOURCES_MENU.map(({ Icon, label, sub, href }) => (
                  <a
                    key={href}
                    href={href}
                    onClick={closeMenus}
                    className={`${menu === "resources" ? "flex" : "hidden"} group items-start gap-3 rounded-lg p-2.5 text-[var(--s-ink)] hover:bg-[var(--s-soft)] transition-colors`}
                  >
                    <span className="size-8 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center flex-none mt-0.5">
                      <Icon size={16} aria-hidden className="text-[var(--s-brand)]" />
                    </span>
                    <span className="flex flex-col min-w-0">
                      <span className="text-[14px] font-semibold leading-snug group-hover:text-[var(--s-brand)]">{t(label, { ctx: "site" })}</span>
                      <span className="text-[12px] leading-snug text-[var(--s-muted)]">{t(sub)}</span>
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </div>

          <Link href="/#contact" className="site-nav group relative flex items-center gap-1.5 px-1.5 min-[1280px]:px-2 min-[1440px]:px-2.5 py-2 rounded-md text-[var(--s-ink-2)] hover:text-[var(--s-ink)] hover:bg-[var(--s-soft)] transition-colors whitespace-nowrap">
            <Mail size={15} aria-hidden className="site-nav-ico max-[1699px]:hidden text-[var(--s-brand)]" />
            {t("Contact", { ctx: "site" })}
          </Link>
        </nav>

        <div className="ml-auto flex-none flex gap-1 min-[1280px]:gap-1.5 min-[1440px]:gap-2 items-center">
          <SiteLangSwitch className="max-[559px]:hidden" />
          <Link href="/staff/employee" title={t("Medoro employee login")} className="group max-[1179px]:hidden flex items-center gap-1.5 h-11 px-2 min-[1280px]:px-2.5 min-[1440px]:px-3 rounded-lg text-[15px] font-medium text-[var(--s-ink-2)] whitespace-nowrap hover:text-[var(--s-ink)] hover:bg-[var(--s-soft)] transition-colors">
            <UserRound size={17} aria-hidden className="site-nav-ico text-[var(--s-brand)]" />
            <span className="max-[1999px]:sr-only">{t("Medoro employee login")}</span>
          </Link>
          <Link href="/operating-partner/login" title={t("Operating partner login")} className="group max-[1179px]:hidden flex items-center gap-1.5 h-11 px-2 min-[1280px]:px-2.5 min-[1440px]:px-3 rounded-lg text-[15px] font-medium text-[var(--s-ink-2)] whitespace-nowrap hover:text-[var(--s-ink)] hover:bg-[var(--s-soft)] transition-colors">
            <Handshake size={17} aria-hidden className="site-nav-ico text-[var(--s-brand)]" />
            <span className="max-[1999px]:sr-only">{t("Partner login")}</span>
          </Link>
          <Link href="/signin" className="group max-[419px]:hidden flex items-center gap-1.5 h-11 px-3 min-[1440px]:px-4 rounded-lg border border-[#C9D1CF] text-[14.5px] min-[1440px]:text-[15px] font-semibold text-[var(--s-ink)] whitespace-nowrap transition-colors hover:border-[var(--s-ink)] hover:text-[var(--s-ink)]">
            <LogIn size={16} aria-hidden className="site-nav-ico max-[640px]:hidden" />
            {t("Log in")}
          </Link>
          <Link href="/signin?next=/hms" title={t("Sign in to HMS")} className="group max-[639px]:hidden flex items-center gap-1.5 h-11 px-3 min-[1440px]:px-3.5 rounded-lg border border-[#B7DCD7] bg-[#F2F9F8] text-[14px] min-[1440px]:text-[14.5px] font-semibold text-[var(--s-brand)] whitespace-nowrap transition-colors hover:border-[var(--s-brand)] hover:bg-[#E7F2F0] hover:text-[var(--s-brand-ink)]">
            <Hospital size={16} aria-hidden className="site-nav-ico" />
            {t("HMS login", { ctx: "site" })}
          </Link>
          <a href="/trial" className="site-cta group relative overflow-hidden flex items-center gap-1.5 h-11 px-3.5 min-[1440px]:px-4 max-[400px]:px-3 rounded-lg bg-[var(--s-brand)] text-white text-[14.5px] min-[1440px]:text-[15px] font-semibold whitespace-nowrap transition-colors hover:bg-[var(--s-brand-ink)] hover:text-white">
            <Sparkles size={16} aria-hidden className="site-sparkle max-[400px]:hidden" />
            <span className="max-[520px]:hidden min-[1180px]:max-[1799px]:hidden">{t("Start 7-day free trial")}</span>
            <span className="min-[521px]:max-[1179px]:hidden min-[1800px]:hidden">{t("Free trial")}</span>
          </a>
          <button
            type="button"
            onClick={() => setOpen((x) => !x)}
            aria-label={open ? t("Close menu") : t("Open menu")}
            aria-expanded={open}
            aria-controls="site-menu"
            className="min-[1180px]:hidden size-11 rounded-lg border border-[var(--s-line)] bg-white flex items-center justify-center cursor-pointer text-[var(--s-ink)]"
          >
            {open ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}
          </button>
        </div>
      </div>

      <div id="site-menu" hidden={!open} className="min-[1180px]:hidden border-t border-[var(--s-line)] bg-white px-4 pb-4 max-h-[82vh] overflow-y-auto">
        <nav aria-label={t("Mobile")} className="flex flex-col">
          <Link href="/" onClick={() => setOpen(false)} className="flex items-center gap-3 text-[var(--s-ink)] text-[16px] font-medium py-3.5 border-b border-[var(--s-line-2)]">
            <span className="size-8 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center"><Home size={17} aria-hidden className="text-[var(--s-brand)]" /></span>
            {t("Home", { ctx: "site" })}
          </Link>
          <span className="pt-3 pb-1 text-[12px] font-semibold uppercase tracking-[.08em] text-[var(--s-muted)]">{t("Solutions", { ctx: "site" })}</span>
          {SOLUTIONS_MENU.map(({ Icon, label, href }) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="flex items-center gap-3 text-[var(--s-ink)] text-[16px] font-medium py-3 border-b border-[var(--s-line-2)]">
              <span className="size-8 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center"><Icon size={17} aria-hidden className="text-[var(--s-brand)]" /></span>
              {t(label, { ctx: "site" })}
            </a>
          ))}
          <Link href="/#serve" onClick={() => setOpen(false)} className="flex items-center gap-3 text-[var(--s-ink)] text-[16px] font-medium py-3.5 border-b border-[var(--s-line-2)]">
            <span className="size-8 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center"><Stethoscope size={17} aria-hidden className="text-[var(--s-brand)]" /></span>
            {t("Industries", { ctx: "site" })}
          </Link>
          <Link href="/about-medoro" onClick={() => setOpen(false)} className="flex items-center gap-3 text-[var(--s-ink)] text-[16px] font-medium py-3.5 border-b border-[var(--s-line-2)]">
            <span className="size-8 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center"><Building2 size={17} aria-hidden className="text-[var(--s-brand)]" /></span>
            {t("About Medoro", { ctx: "site" })}
          </Link>
          <span className="pt-3 pb-1 text-[12px] font-semibold uppercase tracking-[.08em] text-[var(--s-muted)]">{t("Resources", { ctx: "site" })}</span>
          {RESOURCES_MENU.map(({ Icon, label, href }) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="flex items-center gap-3 text-[var(--s-ink)] text-[16px] font-medium py-3 border-b border-[var(--s-line-2)]">
              <span className="size-8 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center"><Icon size={17} aria-hidden className="text-[var(--s-brand)]" /></span>
              {t(label, { ctx: "site" })}
            </a>
          ))}
          <Link href="/#contact" onClick={() => setOpen(false)} className="flex items-center gap-3 text-[var(--s-ink)] text-[16px] font-medium py-3.5 border-b border-[var(--s-line-2)]">
            <span className="size-8 rounded-lg bg-[var(--s-brand-tint)] flex items-center justify-center"><Mail size={17} aria-hidden className="text-[var(--s-brand)]" /></span>
            {t("Contact", { ctx: "site" })}
          </Link>
          <Link href="/signin" onClick={() => setOpen(false)} className="text-[var(--s-ink)] text-[16px] font-medium py-3.5 border-b border-[var(--s-line-2)]">{t("Log in")}</Link>
          <Link href="/signin?next=/hms" onClick={() => setOpen(false)} className="text-[var(--s-brand)] text-[16px] font-semibold py-3.5 border-b border-[var(--s-line-2)]">{t("Sign in to HMS")}</Link>
          <Link href="/hospital-signup" onClick={() => setOpen(false)} className="text-[var(--s-ink)] text-[16px] font-medium py-3.5 border-b border-[var(--s-line-2)]">{t("Create hospital workspace")}</Link>
          <a href="/trial" onClick={() => setOpen(false)} className="text-[var(--s-brand)] text-[16px] font-semibold py-3.5 border-b border-[var(--s-line-2)]">{t("Start 7-day free trial")}</a>
          <Link href="/staff/employee" onClick={() => setOpen(false)} className="text-[var(--s-ink)] text-[16px] font-medium py-3.5 border-b border-[var(--s-line-2)]">{t("Medoro employee login")}</Link>
          <Link href="/operating-partner/login" onClick={() => setOpen(false)} className="text-[var(--s-ink)] text-[16px] font-medium py-3.5 border-b border-[var(--s-line-2)]">{t("Operating partner login")}</Link>
          <Link href="/signin?view=employee" onClick={() => setOpen(false)} className="text-[var(--s-ink)] text-[16px] font-medium py-3.5 border-b border-[var(--s-line-2)]">{t("Staff login")}</Link>
        </nav>
        <SiteLangSwitch className="min-[560px]:hidden mt-4" />
      </div>
    </header>
  );
}

/** Reveal fallback (browsers without scroll-driven animations), counters and one-shot "play" blocks. */
export function SiteMotion() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const native = typeof CSS !== "undefined" && CSS.supports("animation-timeline: view()");
    const below = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.92;
    const fmt = (el: HTMLElement, n: number) => {
      el.textContent = (el.dataset.prefix ?? "") + Math.round(n).toLocaleString("en-IN") + (el.dataset.suffix ?? "");
    };

    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (!e.isIntersecting) return;
          const el = e.target as HTMLElement;
          io.unobserve(el);
          el.classList.add("is-in");
          if (el.dataset.count) {
            const to = Number(el.dataset.count),
              t0 = performance.now(),
              dur = 1100;
            const step = (t: number) => {
              const p = Math.min(1, (t - t0) / dur);
              fmt(el, to * (1 - Math.pow(1 - p, 3)));
              if (p < 1) requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          }
        }),
      { rootMargin: "0px 0px -10% 0px" },
    );

    if (!native && !reduce)
      document.querySelectorAll<HTMLElement>(".site-root [data-reveal], .site-root [data-reveal-3d]").forEach((el) => {
        if (below(el)) {
          el.classList.add("will-reveal");
          io.observe(el);
        }
      });
    document.querySelectorAll<HTMLElement>(".site-root [data-play]").forEach((el) => {
      if (reduce) el.classList.add("is-in");
      else io.observe(el);
    });
    if (!reduce)
      document.querySelectorAll<HTMLElement>(".site-root [data-count]").forEach((el) => {
        if (below(el)) {
          fmt(el, 0);
          io.observe(el);
        }
      });
    return () => io.disconnect();
  }, []);
  return null;
}
