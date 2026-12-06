/**
 * Decorative animated SVG illustrations and live screen previews for Medoro HMS marketing pages.
 * Palette matches src/components/site/decor.tsx (#0B5E5B, #14B8A6, #8FD3C6, #F5C451, #F28B82)
 * and reuses .site-* motion classes from globals.css (all switched off by reduced-motion rules).
 */
import type { tFor } from "@/lib/tr";

const T = "#0B5E5B";
const T2 = "#14B8A6";
const T3 = "#8FD3C6";
const GOLD = "#F5C451";
const ROSE = "#F28B82";

/** Hospital overview illustration for "Why hospitals switch": campus, ICU pulse, OPD flow, LIS & pharmacy synced. */
export function HospitalCampusArt({ className }: { className?: string }) {
  const track = "M76 238C145 238 165 170 240 170S335 238 404 238";
  const reverse = "M404 238C335 238 315 170 240 170S145 238 76 238";
  return (
    <svg viewBox="0 0 480 300" className={className} aria-hidden focusable="false">
      <rect x="0" y="0" width="480" height="300" rx="28" fill="#F2F9F8" />
      <circle cx="410" cy="60" r="32" fill="#E7F2F0" />
      <circle cx="72" cy="58" r="22" fill="#E7F2F0" />

      {/* ambient sky */}
      <g className="site-float [--dur:12s]">
        <ellipse cx="104" cy="56" rx="30" ry="11" fill="#fff" />
        <ellipse cx="122" cy="49" rx="16" ry="10" fill="#fff" />
      </g>
      <g className="site-float [--dur:14s]" style={{ animationDelay: "-5s" }}>
        <ellipse cx="332" cy="48" rx="26" ry="9" fill="#fff" />
        <ellipse cx="348" cy="42" rx="14" ry="8" fill="#fff" />
      </g>

      {/* data backbone track */}
      <path d={track} stroke="#DCEDEA" strokeWidth="14" fill="none" strokeLinecap="round" />
      <path d={track} stroke="#fff" strokeWidth="2" fill="none" strokeDasharray="6 8" className="site-dash" />

      {/* moving UHID / clinical order packets */}
      {[0, 3.2].map((d) => (
        <g key={d}>
          <animateMotion dur="6.4s" begin={`${d}s`} repeatCount="indefinite" path={track} />
          <circle cx="0" cy="-12" r="7.5" fill={T2} stroke="#fff" strokeWidth="2" />
        </g>
      ))}
      <g>
        <animateMotion dur="6.4s" begin="1.6s" repeatCount="indefinite" path={reverse} />
        <circle cx="0" cy="-12" r="7.5" fill={GOLD} stroke="#D9A93A" strokeWidth="1.5" />
        <text x="0" y="-8.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#94570A">
          ₹
        </text>
      </g>

      {/* left: OPD & ER wing */}
      <g>
        <rect x="28" y="192" width="92" height="58" rx="8" fill="#fff" stroke={T3} strokeWidth="2.5" />
        <rect x="28" y="182" width="92" height="14" rx="5" fill={T} />
        <rect x="40" y="206" width="18" height="14" rx="2" fill="#E7F2F0" stroke={T3} strokeWidth="1.5" />
        <rect x="65" y="206" width="18" height="14" rx="2" fill="#E7F2F0" stroke={T3} strokeWidth="1.5" />
        <rect x="90" y="206" width="18" height="14" rx="2" fill="#E7F2F0" stroke={T3} strokeWidth="1.5" />
        <rect x="62" y="226" width="24" height="24" rx="3" fill={T2} />
        <g className="site-breathe" style={{ transformBox: "fill-box" }}>
          <circle cx="74" cy="166" r="13" fill={ROSE} />
          <path d="M74 160v12M68 166h12" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
        </g>
      </g>

      {/* center: Main Multi-Specialty Hospital + ICU Monitor */}
      <g>
        <rect x="176" y="88" width="128" height="92" rx="10" fill="#fff" stroke={T3} strokeWidth="2.5" />
        <rect x="208" y="72" width="64" height="22" rx="6" fill={T} />
        <path d="M240 76v14M233 83h14" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
        {/* live ECG monitor panel */}
        <rect x="190" y="106" width="100" height="38" rx="7" fill="#062A28" />
        <path
          d="M196 125h18l5-11 7 20 6-14 4 5h48"
          stroke={T2}
          strokeWidth="2.6"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="site-beat"
        />
        <circle cx="278" cy="115" r="3.5" fill="#4ADE80" className="site-twinkle" />
        <g className="site-bob">
          <rect x="192" y="152" width="42" height="18" rx="4" fill="#E7F2F0" />
          <rect x="198" y="158" width="18" height="6" rx="2" fill={T} />
        </g>
        <g className="site-bob [animation-delay:-2s]">
          <rect x="246" y="152" width="42" height="18" rx="4" fill="#FDF2E1" />
          <rect x="252" y="158" width="24" height="6" rx="2" fill={GOLD} />
        </g>
      </g>

      {/* right: LIS Lab & Hospital Pharmacy */}
      <g>
        <rect x="360" y="192" width="92" height="58" rx="8" fill="#fff" stroke={T3} strokeWidth="2.5" />
        <rect x="360" y="182" width="92" height="14" rx="5" fill={T2} />
        <g className="site-bob [animation-delay:-1.2s]">
          <rect x="374" y="206" width="24" height="32" rx="4" fill="#E7F2F0" stroke={T3} strokeWidth="1.5" />
          <path d="M386 212v14M381 222h10" stroke={T} strokeWidth="2.5" strokeLinecap="round" />
        </g>
        <g transform="translate(422 222) rotate(-18)">
          <rect x="-14" y="-6" width="28" height="12" rx="6" fill="#fff" stroke={T2} strokeWidth="2" />
          <path d="M0 -6h8a6 6 0 0 1 0 12H0z" fill={T2} />
        </g>
      </g>

      <path className="site-twinkle" d="M148 118l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill={T2} />
      <path className="site-twinkle [animation-delay:-1.4s]" d="M332 118l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill={GOLD} />
    </svg>
  );
}

/** Crisp SVG + UI live mockup for the HMS hero browser window. Renders reliably at every resolution. */
export function HmsHeroBoardPreview({ t }: { t: ReturnType<typeof tFor> }) {
  const kpis = [
    { label: t("Today’s OPD"), val: "148", delta: "+12%", c: "#0B5E5B", bg: "#E7F2F0" },
    { label: t("Beds Occupied"), val: "412 / 500", delta: "82%", c: "#2459C9", bg: "#EAF0FC" },
    { label: t("LIS Pending"), val: "19", delta: t("2 urgent"), c: "#94570A", bg: "#FDF2E1" },
    { label: t("e-Rx Queue"), val: "34", delta: "FEFO", c: "#18794E", bg: "#DCF2E7" },
  ];
  const bars = [
    { d: "Med", h: 72, c: "#0B5E5B" },
    { d: "Card", h: 58, c: "#14B8A6" },
    { d: "Ortho", h: 46, c: "#0B5E5B" },
    { d: "Peds", h: 52, c: "#14B8A6" },
    { d: "ER", h: 66, c: "#F5C451" },
    { d: "Surg", h: 41, c: "#0B5E5B" },
  ];

  return (
    <div className="bg-[#F4F7F6] text-[var(--s-ink)] p-3 grid grid-cols-1 min-[520px]:grid-cols-[128px_minmax(0,1fr)] gap-3 select-none">
      {/* #0B5E5B sidebar matching /hms */}
      <div className="hidden min-[520px]:flex flex-col gap-1.5 rounded-xl bg-[#0B5E5B] text-white p-2.5 text-[11px]">
        <div className="px-2 py-1.5 rounded-lg bg-white/10 font-semibold text-[11.5px] truncate">Medoro HMS</div>
        {[
          [t("Command Centre"), true],
          [t("OPD Queue"), false],
          [t("Doctor Desk"), false],
          [t("LIS Lab"), false],
          [t("Pharmacy"), false],
          [t("IPD & ICU"), false],
          [t("RIS & OT"), false],
          [t("Billing & TPA"), false],
        ].map(([label, active]) => (
          <div
            key={String(label)}
            className={`px-2 py-1.5 rounded-md truncate ${
              active ? "bg-white text-[#0B5E5B] font-semibold shadow-sm" : "text-white/80"
            }`}
          >
            {String(label)}
          </div>
        ))}
        <div className="mt-auto rounded-lg bg-white/10 px-2 py-1.5 text-[10px] text-[#8FD3C6]">
          <span className="inline-block size-1.5 rounded-full bg-[#4ADE80] mr-1.5" />
          PostgreSQL · Sync OK
        </div>
      </div>

      {/* Main dashboard pane */}
      <div className="flex flex-col gap-2.5 min-w-0">
        {/* Welcome dark teal bar */}
        <div className="rounded-xl bg-gradient-to-r from-[#0B5E5B] to-[#0E7C77] text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <span className="text-[12px] font-semibold truncate">{t("Bokaro General Hospital · MAIN Campus")}</span>
            <span className="text-[10.5px] text-white/80 truncate">{t("ABAC Multi-Hospital · 48 Ward & ICU Beds Live")}</span>
          </div>
          <span className="flex-none rounded-md bg-white text-[#0B5E5B] px-2.5 py-1 text-[10.5px] font-semibold">
            + UHID
          </span>
        </div>

        {/* KPI tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {kpis.map((k) => (
            <div key={k.label} className="rounded-lg bg-white border border-[#E2E8E6] p-2 flex flex-col gap-1">
              <span className="text-[10px] text-[#5B6865] truncate">{k.label}</span>
              <div className="flex items-baseline justify-between gap-1">
                <strong className="site-num text-[13.5px] text-[#0E1614] whitespace-nowrap">{k.val}</strong>
                <span className="rounded px-1.5 py-0.5 text-[9.5px] font-semibold whitespace-nowrap" style={{ background: k.bg, color: k.c }}>
                  {k.delta}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2">
          <div className="rounded-lg bg-white border border-[#E2E8E6] p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[10.5px]">
              <strong className="text-[#0E1614]">{t("Department Patient Flow")}</strong>
              <span className="text-[#5B6865]">{t("Today")}</span>
            </div>
            <div className="h-[88px] flex items-end gap-2 pt-2 border-b border-[#E9EEEC] px-1">
              {bars.map((b) => (
                <div key={b.d} className="flex-1 flex flex-col items-center gap-1">
                  <div
                    className="w-full max-w-[20px] rounded-t"
                    style={{ height: `${b.h}%`, background: b.c }}
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-between px-1 text-[9.5px] text-[#5B6865]">
              {bars.map((b) => (
                <span key={b.d} className="flex-1 text-center truncate">{b.d}</span>
              ))}
            </div>
          </div>

          {/* ICU / Ward ring + quick status */}
          <div className="rounded-lg bg-white border border-[#E2E8E6] p-2.5 flex flex-col justify-between gap-1.5">
            <strong className="text-[10.5px] text-[#0E1614]">{t("Ward & ICU Split")}</strong>
            <div className="flex items-center gap-2.5">
              <svg viewBox="0 0 64 64" className="size-14 flex-none" aria-hidden>
                <circle cx="32" cy="32" r="24" fill="none" stroke="#E7F2F0" strokeWidth="9" />
                <circle
                  cx="32"
                  cy="32"
                  r="24"
                  fill="none"
                  stroke="#0B5E5B"
                  strokeWidth="9"
                  strokeDasharray="115 151"
                  transform="rotate(-90 32 32)"
                />
                <circle
                  cx="32"
                  cy="32"
                  r="24"
                  fill="none"
                  stroke="#F5C451"
                  strokeWidth="9"
                  strokeDasharray="24 151"
                  strokeDashoffset="-115"
                  transform="rotate(-90 32 32)"
                />
                <text x="32" y="36" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0E1614">
                  82%
                </text>
              </svg>
              <div className="flex flex-col gap-1 text-[9.5px] min-w-0">
                <span className="flex items-center gap-1.5 text-[#0E1614]">
                  <span className="size-2 rounded-full bg-[#0B5E5B]" /> {t("General Wards · 344")}
                </span>
                <span className="flex items-center gap-1.5 text-[#0E1614]">
                  <span className="size-2 rounded-full bg-[#F5C451]" /> {t("ICU / NICU · 68")}
                </span>
                <span className="flex items-center gap-1.5 text-[#5B6865]">
                  <span className="size-2 rounded-full bg-[#CFE6E3]" /> {t("Ready Beds · 88")}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Mobile overlay frame showing Patient Portal / UHID QR pass inside .site-phone. */
export function HmsPhoneCardPreview({ t }: { t: ReturnType<typeof tFor> }) {
  return (
    <div className="p-2 bg-white text-[#0E1614] flex flex-col gap-1.5 text-[9px] select-none">
      <div className="rounded-lg bg-[#0B5E5B] text-white px-2 py-1.5 flex items-center justify-between">
        <span className="font-semibold">UHID Card</span>
        <span className="site-num text-[#8FD3C6]">BGH-2041</span>
      </div>
      <div className="rounded-md bg-[#F2F9F8] border border-[#CFE6E3] p-1.5 flex flex-col gap-1 items-center text-center">
        {/* Mini QR grid */}
        <svg viewBox="0 0 36 36" className="size-10" aria-hidden>
          <rect width="36" height="36" rx="4" fill="#fff" />
          <path d="M4 4h10v10H4zM22 4h10v10H22zM4 22h10v10H4z" fill="none" stroke="#0B5E5B" strokeWidth="2.5" />
          <path d="M7 7h4v4H7zM25 7h4v4h-4zM7 25h4v4H7zM18 18h4v4h-4zM24 24h8v8h-8zM18 26h4v6h-4z" fill="#0B5E5B" />
        </svg>
        <strong className="text-[9.5px] leading-tight">Rohan Verma</strong>
        <span className="text-[8px] text-[#5B6865]">{t("Token #A-14 · Cardiology")}</span>
      </div>
      <div className="rounded bg-[#DCF2E7] text-[#146C43] px-1.5 py-1 font-semibold text-center">
        {t("e-Rx & Report Ready")}
      </div>
    </div>
  );
}
