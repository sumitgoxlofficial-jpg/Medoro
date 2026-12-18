"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";

const HMS_LANG_KEY = "medoro_hms_lang";
const langListeners = new Set<() => void>();

function subscribeHmsLang(cb: () => void) {
  langListeners.add(cb);
  return () => {
    langListeners.delete(cb);
  };
}

function getHmsLangSnapshot(): "en" | "hi" {
  if (typeof window === "undefined") return "en";
  return window.localStorage.getItem(HMS_LANG_KEY) === "hi" ? "hi" : "en";
}

function getHmsLangServerSnapshot(): "en" | "hi" {
  return "en";
}

function toggleHmsLang() {
  const next = getHmsLangSnapshot() === "hi" ? "en" : "hi";
  window.localStorage.setItem(HMS_LANG_KEY, next);
  document.cookie = `medoro_lang=${next}; path=/; max-age=31536000; samesite=lax`;
  for (const cb of langListeners) cb();
}

const HMS_HI: Record<string, string> = {
  Clinical: "क्लिनिकल सेवाएँ",
  "Diagnostics & Rx": "जाँच व फार्मेसी",
  "Operations & Finance": "संचालन व बिलिंग",
  "Governance & Portals": "प्रशासन व पोर्टल",
  "Hospital Overview": "अस्पताल अवलोकन",
  "Hospital Setup": "अस्पताल सेटअप",
  "Patients & EHR": "मरीज़ और EHR",
  "OPD & Queue": "ओपीडी व कतार",
  "Queue Display": "टोकन डिस्प्ले बोर्ड",
  "Doctor Desk": "डॉक्टर डेस्क",
  "IPD, ICU & ER": "आईपीडी, आईसीयू व इमरजेंसी",
  "Lab (LIS)": "लैब (LIS)",
  "RIS / OT / Blood": "रेडियोलॉजी / ओटी / ब्लड बैंक",
  "Hospital Pharmacy": "अस्पताल फार्मेसी",
  "Billing & Beneficiaries": "बिलिंग व बीमा",
  "Stores, HRMS & Support": "स्टोर, CSSD व सहायता",
  "Command Centre & AI": "कमांड सेंटर व AI",
  "Doctors Directory": "डॉक्टर निर्देशिका",
  "Admin & IAM": "प्रशासन व सुरक्षा",
  "Doctor Portal": "डॉक्टर पोर्टल",
  "Patient Portal": "मरीज़ पोर्टल",
  "Find a module…": "मॉड्यूल खोजें…",
  "Search patient UHID / phone…": "UHID या मोबाइल खोजें…",
  Live: "लाइव",
  "Pharmacy App": "फार्मेसी ऐप",
  "HMS AI": "HMS AI",
  "Open Retail Pharmacy (/app)": "रिटेल फार्मेसी खोलें (/app)",
  "Sign out": "साइन आउट",
};

function hmsTr(lang: "en" | "hi", text: string): string {
  return lang === "hi" ? (HMS_HI[text] ?? text) : text;
}
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { cn } from "@/components/ui/cn";
import { ToastProvider } from "@/components/ui/toast";
import { DashBackdrop } from "@/components/welcome-banner";
import { HMS_SCREEN_ICONS, HmsRouteHero, type HmsScreenId } from "./hms-motion-hero";

export type HmsNavItem = {
  id: HmsScreenId;
  href: string;
  label: string;
  abbr: string;
  group: "Clinical" | "Diagnostics & Rx" | "Operations & Finance" | "Governance & Portals";
  sub: string;
};

type Health = "checking" | "ok" | "down";

/** Real server health from /api/ready (database reachable, migrations applied); re-checked every 30 s. */
function useServerHealth(): Health {
  const [h, setH] = useState<Health>("checking");
  useEffect(() => {
    let live = true;
    const check = async () => {
      try {
        const r = await fetch("/api/ready", { cache: "no-store" });
        if (live) setH(r.ok ? "ok" : "down");
      } catch {
        if (live) setH("down");
      }
    };
    void check();
    const t = setInterval(check, 30_000);
    return () => { live = false; clearInterval(t); };
  }, []);
  return h;
}

export function HmsShell({
  orgName,
  hospitalCount,
  userName,
  userEmail,
  role,
  navItems,
  canUseAi,
  canViewPatients,
  children,
}: {
  orgName: string;
  hospitalCount: number;
  userName: string;
  userEmail: string;
  role: string;
  navItems: HmsNavItem[];
  canUseAi: boolean;
  canViewPatients: boolean;
  children: React.ReactNode;
}) {
  return (
    <ToastProvider>
      <HmsShellInner
        orgName={orgName}
        hospitalCount={hospitalCount}
        userName={userName}
        userEmail={userEmail}
        role={role}
        navItems={navItems}
        canUseAi={canUseAi}
        canViewPatients={canViewPatients}
      >
        {children}
      </HmsShellInner>
    </ToastProvider>
  );
}

function HmsShellInner({
  orgName,
  hospitalCount,
  userName,
  userEmail,
  role,
  navItems,
  canUseAi,
  canViewPatients,
  children,
}: {
  orgName: string;
  hospitalCount: number;
  userName: string;
  userEmail: string;
  role: string;
  navItems: HmsNavItem[];
  canUseAi: boolean;
  canViewPatients: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const health = useServerHealth();
  const [narrow, setNarrow] = useState(false);
  const [phone, setPhone] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [find, setFind] = useState("");
  const [menu, setMenu] = useState(false);
  const [, start] = useTransition();
  const hmsLang = useSyncExternalStore(subscribeHmsLang, getHmsLangSnapshot, getHmsLangServerSnapshot);

  const rail = narrow && !phone;

  useEffect(() => {
    const onResize = () => {
      setNarrow(window.innerWidth < 1180);
      setPhone(window.innerWidth < 768);
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "");
      if (e.key === "F2" && canViewPatients && !typing) {
        e.preventDefault();
        router.push("/hms/patients");
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j" && canUseAi) {
        e.preventDefault();
        router.push("/hms/command-centre");
      } else if (e.key === "Escape") {
        setDrawer(false);
        setMenu(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canUseAi, canViewPatients, router]);

  const finding = find.trim().toLowerCase();
  const shown = finding
    ? navItems.filter((n) => `${n.label} ${n.sub}`.toLowerCase().includes(finding))
    : navItems;

  const activeItem =
    navItems.find((n) => n.href !== "/hms" && (path === n.href || path.startsWith(n.href + "/"))) ??
    navItems.find((n) => n.href === path) ??
    navItems[0];

  const pageTitle = activeItem ? hmsTr(hmsLang, activeItem.label) : "Medoro HMS";
  const initials =
    userName
      .split(" ")
      .map((x) => x[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "MD";

  return (
    <div
      className="grid h-dvh w-full overflow-hidden bg-bg text-[14px]"
      style={{ gridTemplateColumns: (phone ? "" : rail ? "76px " : "236px ") + "minmax(0,1fr)" }}
    >
      {phone && drawer ? (
        <div
          className="fixed inset-0 z-[79] bg-[rgba(16,24,40,.35)]"
          onClick={() => setDrawer(false)}
          aria-hidden
        />
      ) : null}

      <aside data-workspace=""
        className={cn(
          "bg-[#0B5E5B] text-white flex flex-col min-h-0",
          phone && "fixed inset-y-0 left-0 z-[80] w-[272px] max-w-[85vw] shadow-pop transition-transform duration-200",
          phone && !drawer && "-translate-x-full invisible",
        )}
        aria-label="HMS Navigation"
      >
        <div className="h-14 flex items-center px-2.5 border-b border-white/10 flex-none">
          <div className="flex items-center gap-[9px] w-full p-1.5 rounded-lg">
            <span className="size-8 rounded-[8px] bg-white flex items-center justify-center flex-none p-[2px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/medoro-mark.png" alt="Medoro" className="w-full h-auto rounded-[6px]" />
            </span>
            {!rail ? (
              <span className="flex flex-col min-w-0 flex-1 leading-tight">
                <span className="text-[14px] font-bold text-white truncate">{orgName}</span>
                <span className="text-[10px] tracking-[.08em] uppercase text-white/55 whitespace-nowrap">
                  Medoro HMS · {hospitalCount} {hospitalCount === 1 ? "unit" : "units"}
                </span>
              </span>
            ) : null}
            {phone ? (
              <button
                onClick={() => setDrawer(false)}
                aria-label="Close menu"
                className="size-10 -mr-1 rounded-lg flex items-center justify-center text-white/70 cursor-pointer hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            ) : null}
          </div>
        </div>

        {!rail ? (
          <div className="px-2.5 pt-2.5 pb-1 flex-none">
            <label className="relative block">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/50 pointer-events-none" aria-hidden />
              <input
                value={find}
                onChange={(e) => setFind(e.target.value)}
                placeholder={hmsTr(hmsLang, "Find a module…")}
                aria-label="Find a module"
                autoComplete="off"
                spellCheck={false}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setFind("");
                  if (e.key === "Enter" && shown[0]) {
                    router.push(shown[0].href);
                    setFind("");
                    setDrawer(false);
                  }
                }}
                className="w-full h-8 pl-8 pr-2 rounded-lg bg-white/10 border border-white/10 text-[12.5px] text-white placeholder:text-white/50 transition-colors hover:bg-white/[.14] focus:outline-none! focus:bg-white/[.16] focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/30"
              />
            </label>
          </div>
        ) : null}

        <nav className="side-scroll flex flex-col gap-0.5 px-2.5 pb-2 flex-1 overflow-y-auto overflow-x-hidden">
          {finding && shown.length === 0 ? (
            <div className="px-2 py-6 text-center text-[12.5px] text-white/60">No module matches “{find.trim()}”</div>
          ) : null}
          {shown.map((n, i) => {
            const active = activeItem?.id === n.id;
            const head = !rail && !finding && (i === 0 || shown[i - 1].group !== n.group);
            const hidden = !rail && !finding && closed[n.group] && !active;
            const Icon = HMS_SCREEN_ICONS[n.id];
            return (
              <div key={n.id} className="contents">
                {head ? (
                  <button
                    onClick={() => setClosed((x) => ({ ...x, [n.group]: !x[n.group] }))}
                    aria-expanded={!closed[n.group]}
                    className={cn(
                      "group/head flex items-center justify-between gap-1 px-2 pb-1 text-[10.5px] font-bold uppercase tracking-[.12em] text-white/45 hover:text-white/80 cursor-pointer text-left",
                      i === 0 ? "pt-2" : "mt-1.5 pt-3",
                    )}
                  >
                    <span>{hmsTr(hmsLang, n.group)}</span>
                    {closed[n.group] ? (
                      <ChevronRight size={12} className="opacity-60 group-hover/head:opacity-100" />
                    ) : (
                      <ChevronDown size={12} className="opacity-60 group-hover/head:opacity-100" />
                    )}
                  </button>
                ) : null}
                {!hidden ? (
                  <Link
                    href={n.href}
                    prefetch={false}
                    onClick={() => setDrawer(false)}
                    title={n.label}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex flex-none items-center rounded-lg text-[13.5px] no-underline transition-colors",
                      phone ? "min-h-[44px]" : "min-h-[34px]",
                      rail ? "flex-col gap-1 px-1 py-[7px]" : "gap-[11px] px-2.5 py-1.5",
                      active
                        ? "bg-white text-[#0B5E5B] font-semibold shadow-sm"
                        : "text-white/80 font-medium hover:bg-white/10 hover:text-white",
                    )}
                  >
                    <Icon size={17} strokeWidth={active ? 2.1 : 1.8} className="flex-none" />
                    {!rail ? (
                      <span className="flex-1 truncate">{hmsTr(hmsLang, n.label)}</span>
                    ) : (
                      <span className="text-[10px] leading-none whitespace-nowrap">{n.abbr}</span>
                    )}
                  </Link>
                ) : null}
              </div>
            );
          })}
        </nav>

        {!rail ? (
          <div className="mx-2.5 mb-2 mt-1 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11.5px] text-[#8FD3C6]">
              <span className={`inline-block size-2 rounded-full ${health === "ok" ? "bg-[#4ADE80]" : health === "down" ? "bg-[#F87171]" : "bg-[#FBBF24]"}`} />
              <span className="truncate" data-testid="server-health" data-state={health}>
                {health === "ok" ? "Server & database ready" : health === "down" ? "Server not ready" : "Checking server…"}
              </span>
            </div>
            <Link
              href="/hms/admin"
              className="flex items-center gap-2 h-8 px-2.5 rounded-lg bg-white/10 border border-white/15 text-[11.5px] text-white/85 no-underline transition-colors hover:bg-white/[.14] hover:text-white"
            >
              <ShieldCheck size={13} className="text-[#5EEAD4]" />
              <span className="truncate">Access control &amp; audit log</span>
            </Link>
          </div>
        ) : null}

        <div className="relative border-t border-white/10 px-2.5 py-2 flex-none">
          {menu ? (
            <>
              <div className="fixed inset-0 z-[70]" onClick={() => setMenu(false)} />
              <div className="absolute left-2 bottom-[calc(100%+6px)] w-64 bg-white border border-line rounded-[10px] shadow-pop z-[71] p-1 flex flex-col text-ink">
                <div className="flex items-center gap-2.5 p-2.5">
                  <span className="size-[34px] rounded-full bg-teal-tint text-teal text-[12px] font-bold flex items-center justify-center flex-none">
                    {initials}
                  </span>
                  <div className="flex flex-col min-w-0 leading-tight">
                    <span className="text-[13.5px] font-semibold text-ink-strong truncate">{userName}</span>
                    <span className="text-[12px] text-faint truncate">{userEmail || role}</span>
                  </div>
                </div>
                <div className="h-px bg-line-soft -mx-1 my-1" />
                <Link
                  href="/app"
                  className="flex items-center gap-2.5 h-[34px] px-2.5 rounded-md text-[13px] text-ink no-underline hover:bg-page"
                >
                  <ArrowLeftRight size={15} className="text-faint" />
                  <span>{hmsTr(hmsLang, "Open Retail Pharmacy (/app)")}</span>
                </Link>
                <button
                  onClick={() => start(() => signOut())}
                  className="flex items-center gap-2.5 h-[34px] px-2.5 rounded-md text-[13px] text-bad hover:bg-bad-bg cursor-pointer text-left"
                >
                  <LogOut size={15} />
                  <span>{hmsTr(hmsLang, "Sign out")}</span>
                </button>
              </div>
            </>
          ) : null}

          <button
            onClick={() => setMenu((x) => !x)}
            className={cn(
              "flex items-center gap-[10px] p-1.5 w-full rounded-lg cursor-pointer text-left transition-colors hover:bg-white/10",
              menu && "bg-white/10",
            )}
          >
            <span className="size-7 rounded-full bg-white/20 text-white text-[11px] font-bold flex items-center justify-center flex-none">
              {initials}
            </span>
            {!rail ? (
              <>
                <div className="flex flex-col min-w-0 flex-1 leading-tight">
                  <div className="text-[13px] font-semibold truncate text-white">{userName}</div>
                  <div className="text-[11.5px] text-white/60 truncate">{role}</div>
                </div>
                <Ellipsis size={16} className="text-white/60" />
              </>
            ) : null}
          </button>
        </div>
      </aside>

      <div className="flex flex-col min-w-0 min-h-0">
        <header
          className={cn(
            "app-head relative flex items-center h-14 bg-white border-b border-line flex-none",
            phone ? "gap-1 px-2" : "gap-2.5 px-5",
          )}
        >
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="site-head-tint absolute inset-0 opacity-70" />
            <div className="site-head-dots absolute inset-y-0 right-0 w-[24%] [transform:scaleX(-1)]" />
            <div className="site-head-line absolute inset-x-0 -bottom-px h-[2px] opacity-60" />
          </div>

          <div className={cn("relative flex items-center gap-1.5 text-[13.5px] min-w-0", phone ? "flex-1" : "flex-none")}>
            {!narrow ? (
              <>
                <span className="text-faint whitespace-nowrap max-w-[160px] truncate">{orgName}</span>
                <ChevronRight size={14} className="text-[#A3AAB1]" />
              </>
            ) : null}
            {phone ? (
              <button
                onClick={() => setDrawer(true)}
                aria-label="Open menu"
                aria-expanded={drawer}
                className="size-10 -ml-1 rounded-lg flex items-center justify-center text-ink-2 cursor-pointer hover:bg-chip flex-none"
              >
                <Menu size={20} />
              </button>
            ) : null}
            <span key={pageTitle} className="app-title font-semibold whitespace-nowrap truncate text-ink-strong">
              {pageTitle}
            </span>
          </div>

          {canViewPatients && !phone ? (
            <Link
              href="/hms/patients"
              className="app-search group relative ml-4 mr-auto flex items-center gap-2 w-[min(360px,30vw)] min-w-[140px] h-[34px] px-2.5 border border-line bg-page/90 rounded-lg text-fainter text-[13px] no-underline transition-[border-color,background-color,box-shadow] duration-300 hover:border-teal-border hover:bg-white hover:shadow-[0_0_0_3px_rgba(20,184,166,.12)]"
            >
              <Search size={15} className="transition-transform duration-300 group-hover:scale-110 group-hover:text-teal" />
              <span className="flex-1 truncate">{hmsTr(hmsLang, "Search patient UHID / phone…")}</span>
              <span className="font-mono text-[11px] border border-[#E3E6E9] bg-white rounded px-[5px] text-faint">F2</span>
            </Link>
          ) : phone ? null : (
            <div className="mx-auto" />
          )}

          <div className="relative flex items-center gap-2 flex-none">
            <button
              type="button"
              onClick={toggleHmsLang}
              aria-label="Toggle HMS interface language"
              className="inline-flex items-center h-8 px-2.5 rounded-[7px] border border-line bg-white text-[12px] font-semibold text-ink-2 cursor-pointer hover:bg-page"
            >
              {hmsLang === "hi" ? "हिंदी · EN" : "EN · हिंदी"}
            </button>
            <div className="flex items-center gap-1.5 h-[30px] px-[9px] rounded-[7px] text-[12.5px] font-medium whitespace-nowrap text-ok">
              <span className={`size-[7px] rounded-full ${health === "ok" ? "bg-[#22A06B] shadow-[0_0_0_3px_#DCF2E7] animate-pulse-dot" : health === "down" ? "bg-[#DC2626] shadow-[0_0_0_3px_#FDE2E2]" : "bg-[#D97706]"}`} />
              {!narrow ? <span>{health === "ok" ? hmsTr(hmsLang, "Live") : health === "down" ? "Offline" : "…"}</span> : null}
            </div>
            <Link
              href="/app"
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[7px] border border-line bg-white text-[12.5px] font-medium text-ink-2 no-underline hover:bg-page"
            >
              <ArrowLeftRight size={13} /> {hmsTr(hmsLang, "Pharmacy App")}
            </Link>
            {canUseAi ? (
              <Link
                href="/hms/command-centre"
                title="HMS AI & Command Centre (Ctrl+J)"
                className="app-ai relative overflow-hidden flex items-center gap-1.5 h-9 sm:h-8 px-3 rounded-[7px] bg-teal text-white text-[13px] font-semibold no-underline whitespace-nowrap shadow-[0_1px_2px_rgba(16,24,40,.08)] transition-[filter,transform,box-shadow] duration-300 hover:brightness-110 hover:-translate-y-px"
              >
                <Sparkles size={14} className="site-sparkle" />
                {!narrow ? <span>{hmsTr(hmsLang, "HMS AI")}</span> : null}
              </Link>
            ) : null}
          </div>
        </header>

        <div className="relative flex-1 min-h-0 flex flex-col bg-page">
          <DashBackdrop />
          <main data-workspace="" className="relative flex-1 overflow-auto px-7 pt-6 pb-12 min-h-0 max-[640px]:px-4 app-motion">
            <HmsRouteHero pathname={path} />
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
