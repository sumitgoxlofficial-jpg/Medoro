/**
 * Animated vector graphics, authentic hospital WhatsApp DP artwork, and real-time pipeline
 * diagrams for /pharmaflow.
 */

export function HospitalWhatsappDp({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="shrink-0 rounded-full shadow-inner ring-1 ring-white/30"
      aria-label="City General Hospital profile photo"
    >
      <defs>
        <linearGradient id="cgh-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0E7C77" />
          <stop offset="100%" stopColor="#074441" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="32" fill="url(#cgh-sky)" />
      {/* Stylized hospital campus building silhouette */}
      <rect x="14" y="24" width="36" height="28" rx="4" fill="#FFFFFF" />
      <rect x="22" y="14" width="20" height="12" rx="3" fill="#E7F2F0" />
      {/* Red/Emerald medical cross on top pavilion */}
      <path d="M30 16.5h4v2.5h2.5v3.5H34v2.5h-4v-2.5h-2.5V19H30z" fill="#0B5E5B" />
      {/* Hospital windows */}
      <rect x="19" y="29" width="5" height="5" rx="1" fill="#8FD3C6" />
      <rect x="29.5" y="29" width="5" height="5" rx="1" fill="#8FD3C6" />
      <rect x="40" y="29" width="5" height="5" rx="1" fill="#8FD3C6" />
      <rect x="19" y="38" width="5" height="5" rx="1" fill="#8FD3C6" />
      <rect x="40" y="38" width="5" height="5" rx="1" fill="#8FD3C6" />
      {/* Entrance arch */}
      <path d="M28 52v-10a4 4 0 0 1 8 0v10z" fill="#0B5E5B" />
    </svg>
  );
}

export function PharmaFlowPipelineGraphic() {
  const nodes = [
    { x: 56, label: "Doctor Signs Rx", sub: "0.0s · OPD Desk", color: "#25D366" },
    { x: 204, label: "Outbox Sync", sub: "<1s FEFO Check", color: "#14B8A6" },
    { x: 356, label: "Patient Books", sub: "WhatsApp / Link", color: "#F5C451" },
    { x: 508, label: "Counter Prep", sub: "Batch Locked", color: "#8FD3C6" },
    { x: 644, label: "Pay & Collect", sub: "Token Call-Out", color: "#25D366" },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#0D2624]/95 p-4 text-white sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#9EE8DC]">
        <span className="font-semibold tracking-wide uppercase">
          Live PharmaFlow Prescription-to-Counter Architecture
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#7CE5D5]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#25D366]" /> Transactional Outbox · Zero Lost Scripts
        </span>
      </div>

      <div className="no-scrollbar w-full overflow-x-auto">
        <svg viewBox="0 0 700 144" className="h-auto min-w-[580px] w-full" aria-label="PharmaFlow end-to-end signal diagram">
          <defs>
            <linearGradient id="pf-pipe-grad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#25D366" />
              <stop offset="50%" stopColor="#14B8A6" />
              <stop offset="100%" stopColor="#8FD3C6" />
            </linearGradient>
          </defs>

          <path d="M86 58 H614" fill="none" stroke="url(#pf-pipe-grad)" strokeOpacity="0.6" strokeWidth="2.4" strokeDasharray="6 6" className="site-dash" />
          <path d="M614 92 H86" fill="none" stroke="#8FD3C6" strokeOpacity="0.35" strokeWidth="1.8" strokeDasharray="4 7" className="site-dash" />

          <circle r="5" fill="#25D366">
            <animateMotion dur="3.6s" repeatCount="indefinite" path="M86 58 H614" />
          </circle>
          <circle r="4" fill="#F5C451">
            <animateMotion dur="3.6s" begin="1.8s" repeatCount="indefinite" path="M86 58 H614" />
          </circle>
          <circle r="4" fill="#9EE8DC">
            <animateMotion dur="3.4s" begin="0.9s" repeatCount="indefinite" path="M614 92 H86" />
          </circle>

          {nodes.map((n, idx) => (
            <g key={n.label}>
              <circle cx={n.x} cy="48" r="16" fill={n.color} fillOpacity="0.16" className="wa-ring" style={{ animationDelay: `${idx * 0.4}s` }} />
              <rect
                x={n.x - 50}
                y="22"
                width="100"
                height="82"
                rx="13"
                fill="#113230"
                stroke={n.color}
                strokeOpacity="0.65"
                strokeWidth="1.4"
              />
              <circle cx={n.x} cy="45" r="9.5" fill={n.color} />
              <circle cx={n.x} cy="45" r="3.8" fill="#0A1D1C" />
              <text x={n.x} y="73" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="700">
                {n.label}
              </text>
              <text x={n.x} y="90" textAnchor="middle" fill="#9EE8DC" fontSize="9">
                {n.sub}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

const SLOTS_TELEMETRY = [
  { slot: "10–11", walkin: 76, booked: 42 },
  { slot: "11–12", walkin: 92, booked: 48 },
  { slot: "12–01", walkin: 88, booked: 44 },
  { slot: "04–05", walkin: 82, booked: 39 },
  { slot: "05–06", walkin: 94, booked: 46 },
];

export function PharmaFlowTelemetryGraphic() {
  return (
    <div className="mb-10 grid grid-cols-1 gap-4 rounded-3xl border border-[#D4E2DF] bg-[#F7FAF9] p-4 sm:grid-cols-[minmax(0,1fr)_250px] sm:p-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11.5px] font-semibold tracking-wider text-[#0B5E5B] uppercase">
              OPD Pharmacy Queue Load Distribution (Sample Illustration)
            </span>
            <h3 className="m-0 mt-0.5 text-[16.5px] font-semibold text-[#0E1614]">
              Walk-in surge peaks vs. scheduled PharmaFlow collection slots
            </h3>
          </div>
          <div className="flex items-center gap-3 text-[11.5px] text-[#36403E]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#CBD5D3]" /> Unscheduled counter surge
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0B5E5B]" /> Pre-prepared PharmaFlow slots
            </span>
          </div>
        </div>

        <svg viewBox="0 0 380 124" className="mt-3 h-28 w-full" aria-label="Sample queue smoothing illustration">
          <line x1="18" y1="100" x2="362" y2="100" stroke="#D5E0DD" strokeWidth="1" />
          <line x1="18" y1="58" x2="362" y2="58" stroke="#E9F0EE" strokeDasharray="3 3" strokeWidth="1" />
          {SLOTS_TELEMETRY.map((s, i) => {
            const x = 34 + i * 66;
            const wh = Math.round(s.walkin * 0.85);
            const bh = Math.round(s.booked * 0.85);
            return (
              <g key={s.slot}>
                <rect
                  x={x}
                  y={100 - wh}
                  width="18"
                  height={wh}
                  rx="4"
                  fill="#CBD5D3"
                  className="wa-bar-rise"
                  style={{ ["--d" as string]: i }}
                />
                <rect
                  x={x + 22}
                  y={100 - bh}
                  width="18"
                  height={bh}
                  rx="4"
                  fill="#0B5E5B"
                  className="wa-bar-rise"
                  style={{ ["--d" as string]: i + 1 }}
                />
                <text x={x + 20} y="116" textAnchor="middle" fill="#556260" fontSize="10" fontWeight="600">
                  {s.slot}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex items-center justify-center gap-4 rounded-2xl border border-[#DCE6E3] bg-white p-4 sm:flex-col sm:gap-2.5">
        <div className="relative flex h-20 w-20 items-center justify-center">
          <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90">
            <circle cx="40" cy="40" r="32" fill="none" stroke="#E7F2F0" strokeWidth="7" />
            <circle cx="40" cy="40" r="32" fill="none" stroke="#25D366" strokeWidth="7" strokeLinecap="round" strokeDasharray="201" strokeDashoffset="0" />
          </svg>
          <span className="site-num absolute text-[15px] font-bold text-[#0E1614]">100%</span>
        </div>
        <div className="text-left sm:text-center">
          <div className="text-[13px] font-semibold text-[#0E1614]">Atomic FEFO Lock</div>
          <div className="text-[11.5px] text-[#556260]">Row-locked batch reservation before dispense</div>
        </div>
      </div>
    </div>
  );
}
