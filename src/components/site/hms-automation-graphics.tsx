/**
 * Animated vector graphics and authentic WhatsApp chat visuals for /hospital/automation.
 * Styled in Medoro's palette (#0B5E5B, #14B8A6, #25D366) and responsive across mobile & desktop Chrome.
 */

export function HeroSignalBridgeArt() {
  return (
    <div aria-hidden className="pointer-events-none my-1 hidden items-center justify-center sm:flex lg:hidden xl:flex">
      <svg viewBox="0 0 64 180" className="h-36 w-12 overflow-visible">
        <defs>
          <linearGradient id="wa-bridge-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#25D366" />
            <stop offset="100%" stopColor="#14B8A6" />
          </linearGradient>
        </defs>
        <path
          d="M4 34 C 30 34, 34 62, 60 62"
          fill="none"
          stroke="url(#wa-bridge-grad)"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeDasharray="5 5"
          className="site-dash"
        />
        <path
          d="M4 90 C 28 90, 36 90, 60 90"
          fill="none"
          stroke="#25D366"
          strokeOpacity="0.65"
          strokeWidth="2.2"
          strokeDasharray="5 5"
          className="site-dash"
        />
        <path
          d="M4 146 C 30 146, 34 118, 60 118"
          fill="none"
          stroke="#8FD3C6"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeDasharray="5 5"
          className="site-dash"
        />
        <circle r="4" fill="#25D366">
          <animateMotion dur="2.1s" repeatCount="indefinite" path="M4 34 C 30 34, 34 62, 60 62" />
        </circle>
        <circle r="4.5" fill="#9EE8DC">
          <animateMotion dur="1.7s" begin="0.4s" repeatCount="indefinite" path="M4 90 C 28 90, 36 90, 60 90" />
        </circle>
        <circle r="4" fill="#F5C451">
          <animateMotion dur="2.3s" begin="0.9s" repeatCount="indefinite" path="M60 118 C 34 118, 30 146, 4 146" />
        </circle>
      </svg>
    </div>
  );
}

export function LiveArchitectureGraphic() {
  const nodes = [
    { x: 54, y: 84, label: "Patient WhatsApp", sub: "Zero-app chat", color: "#25D366" },
    { x: 240, y: 84, label: "Meta Cloud API", sub: "HMAC-SHA256", color: "#14B8A6" },
    { x: 434, y: 84, label: "Medoro Slot Engine", sub: "Atomic DB locks", color: "#F5C451" },
    { x: 622, y: 84, label: "OPD · LIS · RIS", sub: "Tokens & Reports", color: "#8FD3C6" },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#0D2624]/90 p-4 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#9EE8DC]">
        <span className="font-semibold tracking-wide uppercase">Real-Time WhatsApp ↔ HMS Telemetry Pipeline</span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#7CE5D5]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#25D366]" /> End-to-end encrypted webhook bus
        </span>
      </div>
      <div className="w-full overflow-x-auto no-scrollbar">
        <svg viewBox="0 0 680 156" className="h-auto min-w-[560px] w-full" aria-label="Medoro WhatsApp and HMS data flow diagram">
          <defs>
            <linearGradient id="wa-pipe" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#25D366" stopOpacity="0.8" />
              <stop offset="50%" stopColor="#14B8A6" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#8FD3C6" stopOpacity="0.8" />
            </linearGradient>
          </defs>

          {/* Connecting Rails */}
          <path d="M90 66 H590" fill="none" stroke="url(#wa-pipe)" strokeWidth="2.5" strokeDasharray="6 6" className="site-dash" />
          <path d="M590 102 H90" fill="none" stroke="#25D366" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="5 7" className="site-dash" />

          {/* Moving packets */}
          <circle r="5" fill="#25D366">
            <animateMotion dur="3.4s" repeatCount="indefinite" path="M90 66 H590" />
          </circle>
          <circle r="4.5" fill="#F5C451">
            <animateMotion dur="3.4s" begin="1.7s" repeatCount="indefinite" path="M90 66 H590" />
          </circle>
          <circle r="4.5" fill="#8FD3C6">
            <animateMotion dur="3.2s" begin="0.8s" repeatCount="indefinite" path="M590 102 H90" />
          </circle>

          {nodes.map((n, idx) => (
            <g key={n.label}>
              <circle cx={n.x} cy={66} r="18" fill={n.color} fillOpacity="0.16" className="wa-ring" style={{ animationDelay: `${idx * 0.45}s` }} />
              <rect
                x={n.x - 52}
                y="24"
                width="104"
                height="84"
                rx="14"
                fill="#113230"
                stroke={n.color}
                strokeOpacity="0.6"
                strokeWidth="1.5"
              />
              <circle cx={n.x} cy="48" r="10" fill={n.color} />
              <circle cx={n.x} cy="48" r="4" fill="#0A1D1C" />
              <text x={n.x} y="78" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">
                {n.label}
              </text>
              <text x={n.x} y="95" textAnchor="middle" fill="#9EE8DC" fontSize="9.5">
                {n.sub}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

const WEEKLY_SERIES = [
  { day: "Mon", opd: 58, diag: 34 },
  { day: "Tue", opd: 64, diag: 42 },
  { day: "Wed", opd: 72, diag: 48 },
  { day: "Thu", opd: 61, diag: 39 },
  { day: "Fri", opd: 79, diag: 52 },
  { day: "Sat", opd: 68, diag: 46 },
];

export function AdminAnalyticsGraphic() {
  return (
    <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#E5ECEA] bg-[#F8FBFA] p-4 sm:grid-cols-[minmax(0,1fr)_220px] sm:p-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[12px] font-semibold tracking-wide text-[#0B5E5B] uppercase">
              Weekly WhatsApp Automation Volume
            </div>
            <div className="text-[13.5px] text-[#556260]">OPD Appointments vs Diagnostic Orders</div>
          </div>
          <div className="flex items-center gap-3 text-[11.5px] text-[#36403E]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0B5E5B]" /> OPD
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#25D366]" /> Diagnostics
            </span>
          </div>
        </div>

        <svg viewBox="0 0 360 128" className="mt-3 h-28 w-full" aria-label="Sample weekly WhatsApp volume chart">
          <line x1="16" y1="102" x2="346" y2="102" stroke="#D5E0DD" strokeWidth="1" />
          <line x1="16" y1="62" x2="346" y2="62" stroke="#E9F0EE" strokeDasharray="3 3" strokeWidth="1" />
          <line x1="16" y1="22" x2="346" y2="22" stroke="#E9F0EE" strokeDasharray="3 3" strokeWidth="1" />
          {WEEKLY_SERIES.map((item, i) => {
            const x = 30 + i * 54;
            const opdH = Math.round(item.opd * 0.95);
            const diagH = Math.round(item.diag * 0.95);
            return (
              <g key={item.day}>
                <rect
                  x={x}
                  y={102 - opdH}
                  width="15"
                  height={opdH}
                  rx="4"
                  fill="#0B5E5B"
                  className="wa-bar-rise"
                  style={{ ["--d" as string]: i }}
                />
                <rect
                  x={x + 19}
                  y={102 - diagH}
                  width="15"
                  height={diagH}
                  rx="4"
                  fill="#25D366"
                  className="wa-bar-rise"
                  style={{ ["--d" as string]: i + 1 }}
                />
                <text x={x + 17} y="119" textAnchor="middle" fill="#556260" fontSize="10" fontWeight="600">
                  {item.day}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Circular Delivery Rate Gauge */}
      <div className="flex items-center justify-center gap-4 rounded-xl border border-[#DCE6E3] bg-white p-3.5 sm:flex-col sm:gap-2">
        <div className="relative flex h-20 w-20 items-center justify-center">
          <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90">
            <circle cx="40" cy="40" r="32" fill="none" stroke="#E7F2F0" strokeWidth="7" />
            <circle
              cx="40"
              cy="40"
              r="32"
              fill="none"
              stroke="#0B5E5B"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray="201"
              strokeDashoffset="4"
            />
          </svg>
          <span className="site-num absolute text-[15px] font-bold text-[#0E1614]">98.6%</span>
        </div>
        <div className="text-left sm:text-center">
          <div className="text-[12.5px] font-semibold text-[#0E1614]">Cloud API Delivery</div>
          <div className="text-[11.5px] text-[#556260]">412 / 418 sample messages</div>
        </div>
      </div>
    </div>
  );
}
