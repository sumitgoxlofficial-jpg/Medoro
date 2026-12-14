"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Orbit, Pause, Play, Rotate3d, Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n-client";
import { Aurora } from "./decor";

/**
 * Interactive cursor-tracked 3D card surface. Sets CSS variables (--rx, --ry, --tz, --mx, --my, --glare)
 * driven smoothly on pointer hover while respecting coarse pointers and prefers-reduced-motion.
 */
export function Tilt3D({
  children,
  className = "",
  maxDeg = 5,
}: {
  children: React.ReactNode;
  className?: string;
  maxDeg?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || reduced() || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    const rx = ((0.5 - py) * 2 * maxDeg).toFixed(2);
    const ry = ((px - 0.5) * 2 * maxDeg).toFixed(2);
    ref.current.style.setProperty("--rx", `${rx}deg`);
    ref.current.style.setProperty("--ry", `${ry}deg`);
    ref.current.style.setProperty("--tz", "-4px");
    ref.current.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    ref.current.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    ref.current.style.setProperty("--glare", "1");
  };

  const reset = () => {
    if (!ref.current) return;
    ref.current.style.setProperty("--rx", "0deg");
    ref.current.style.setProperty("--ry", "0deg");
    ref.current.style.setProperty("--tz", "0px");
    ref.current.style.setProperty("--glare", "0");
  };

  return (
    <div ref={ref} onPointerMove={onMove} onPointerLeave={reset} className={`site-3d-card ${className}`}>
      {children}
    </div>
  );
}

type PhaseDef = {
  id: string;
  code: string;
  title: string;
  summary: string;
  wBias: number;
  highlightNodes: number[];
  color: string;
};

const PHASES: PhaseDef[] = [
  {
    id: "intake",
    code: "T1",
    title: "Patient Intake",
    summary: "Patients book doctors & diagnostic slots via WhatsApp with real-time queue visibility.",
    wBias: 0.3,
    highlightNodes: [0, 1, 2],
    color: "#5EEAD4",
  },
  {
    id: "clinical",
    code: "T2",
    title: "Clinical & Diagnostics",
    summary: "Doctors review UHID records, sign e-Prescriptions & track LIS/RIS diagnostic orders.",
    wBias: 1.05,
    highlightNodes: [1, 2, 3],
    color: "#14B8A6",
  },
  {
    id: "pharmacy",
    code: "T3",
    title: "Hospital Pharmacy Flow",
    summary: "e-Prescriptions route directly to pharmacist verification, preparation & pickup queues.",
    wBias: 1.85,
    highlightNodes: [1, 4, 0],
    color: "#38BDF8",
  },
  {
    id: "supply",
    code: "T4",
    title: "Pharmacy & Supply",
    summary: "Retail medical stores & wholesale distributors manage GST billing, FEFO batches & dispatch.",
    wBias: 2.55,
    highlightNodes: [4, 5, 2],
    color: "#F5C451",
  },
];

const ORBIT_LABELS = ["Patient", "Doctor", "Medoro HMS", "Diagnostics", "PharmaFlow", "Supply Chain"] as const;

// 16 vertices of a 4D hypercube (tesseract) in {-1, +1}^4 and its 32 Hamming-distance-1 edges
const VERTS_4D: [number, number, number, number][] = [];
for (let i = 0; i < 16; i++) {
  VERTS_4D.push([
    i & 1 ? 1 : -1,
    i & 2 ? 1 : -1,
    i & 4 ? 1 : -1,
    i & 8 ? 1 : -1,
  ]);
}
const EDGES_4D: [number, number][] = [];
for (let i = 0; i < 16; i++) {
  for (let b = 0; b < 4; b++) {
    const j = i ^ (1 << b);
    if (i < j) EDGES_4D.push([i, j]);
  }
}

/**
 * Interactive 3D & 4D Connected Healthcare Lattice:
 * Projects a rotating 4D hypercube (tesseract: 4D -> 3D -> 2D) inside a 3D orbital torus of
 * Medoro's six connected healthcare stages across time (T1..T4) and W-axis folding.
 */
export function SpatialHealthcare4D() {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [manualPause, setManualPause] = useState<boolean | null>(null);
  const prefersReduced = useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
  const paused = manualPause ?? prefersReduced;
  const [morphW, setMorphW] = useState(35);
  const pointerTilt = useRef({ rx: 0.34, ry: 0.42, targetRx: 0.34, targetRy: 0.42 });
  const activePhaseRef = useRef(0);
  const morphWRef = useRef(35);
  const pausedRef = useRef(paused);

  useEffect(() => {
    activePhaseRef.current = phaseIdx;
  }, [phaseIdx]);

  useEffect(() => {
    morphWRef.current = morphW;
  }, [morphW]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let inView = true;
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(host);

    let raf = 0;
    let time = 0;
    let last = performance.now();

    const translatedLabels = ORBIT_LABELS.map((l) => t(l));

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!pausedRef.current && inView) {
        time += dt;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = host.clientWidth || 640;
      const h = host.clientHeight || 380;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Smooth pointer orientation in 3D space
      pointerTilt.current.rx += (pointerTilt.current.targetRx - pointerTilt.current.rx) * 0.08;
      pointerTilt.current.ry += (pointerTilt.current.targetRy - pointerTilt.current.ry) * 0.08;

      const phase = PHASES[activePhaseRef.current];
      const cx = w * 0.5;
      const cy = h * 0.49;
      const scaleBase = Math.min(w, h) * 0.28;

      // 4D angles modulated by time and W-axis slider
      const wAngle = (morphWRef.current / 100) * Math.PI * 1.4 + phase.wBias + time * 0.42;
      const xyAngle = time * 0.24 + pointerTilt.current.ry;
      const xzAngle = pointerTilt.current.rx;
      const zwAngle = time * 0.31;

      const cosW = Math.cos(wAngle), sinW = Math.sin(wAngle);
      const cosZW = Math.cos(zwAngle), sinZW = Math.sin(zwAngle);
      const cosXY = Math.cos(xyAngle), sinXY = Math.sin(xyAngle);
      const cosXZ = Math.cos(xzAngle), sinXZ = Math.sin(xzAngle);

      // Project 4D vertices -> 3D -> 2D screen coordinates
      const proj4D = VERTS_4D.map(([x0, y0, z0, w0]) => {
        // Rotate XW plane (4th dimension folding)
        const x1 = x0 * cosW - w0 * sinW;
        const w1 = x0 * sinW + w0 * cosW;
        // Rotate ZW plane
        const z1 = z0 * cosZW - w1 * sinZW;
        const w2 = z0 * sinZW + w1 * cosZW;
        // 4D -> 3D stereographic-style perspective
        const d4 = 2.65 / Math.max(0.8, 3.3 - w2);
        let x = x1 * d4;
        let y = y0 * d4;
        let z = z1 * d4;
        // Rotate in 3D (YX & ZX)
        const rx = x * cosXY - z * sinXY;
        const rz = x * sinXY + z * cosXY;
        const ry = y * cosXZ - rz * sinXZ;
        const rz2 = y * sinXZ + rz * cosXZ;
        x = rx;
        y = ry;
        z = rz2;
        const d3 = 3.2 / Math.max(1.0, 4.2 - z);
        return {
          sx: cx + x * scaleBase * d3,
          sy: cy + y * scaleBase * d3,
          depth: z,
          wCoord: w2,
        };
      });

      // Radial core aura glow
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, scaleBase * 1.55);
      glow.addColorStop(0, "rgba(94, 234, 212, 0.20)");
      glow.addColorStop(0.45, "rgba(20, 184, 166, 0.08)");
      glow.addColorStop(1, "rgba(10, 29, 28, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, scaleBase * 1.55, 0, Math.PI * 2);
      ctx.fill();

      // 3D inclined orbital rings around the 4D core
      for (let rIdx = 0; rIdx < 2; rIdx++) {
        const ringRadius = scaleBase * (rIdx === 0 ? 1.48 : 1.18);
        const tilt = rIdx === 0 ? 0.38 : -0.45;
        const spin = time * (rIdx === 0 ? 0.18 : -0.26) + pointerTilt.current.ry * 0.5;
        ctx.beginPath();
        for (let s = 0; s <= 72; s++) {
          const a = (s / 72) * Math.PI * 2;
          const ox = Math.cos(a) * ringRadius;
          const oz = Math.sin(a) * ringRadius;
          const rx = ox * Math.cos(spin) - oz * Math.sin(spin);
          const rz = ox * Math.sin(spin) + oz * Math.cos(spin);
          const ry = Math.sin(a + spin) * ringRadius * tilt;
          const p = 1 / (1 - rz / (scaleBase * 6));
          const px = cx + rx * p;
          const py = cy + ry * p;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = rIdx === 0 ? "rgba(143, 211, 198, 0.22)" : "rgba(245, 196, 81, 0.16)";
        ctx.lineWidth = rIdx === 0 ? 1.3 : 1;
        ctx.setLineDash(rIdx === 0 ? [5, 6] : [2, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Draw 4D hypercube edges depth-sorted
      const sortedEdges = EDGES_4D.map(([a, b]) => ({
        a: proj4D[a],
        b: proj4D[b],
        avgDepth: (proj4D[a].depth + proj4D[b].depth) * 0.5,
      })).sort((u, v) => u.avgDepth - v.avgDepth);

      for (const e of sortedEdges) {
        const alpha = Math.max(0.18, Math.min(0.88, 0.42 + e.avgDepth * 0.28));
        ctx.beginPath();
        ctx.moveTo(e.a.sx, e.a.sy);
        ctx.lineTo(e.b.sx, e.b.sy);
        ctx.strokeStyle = `rgba(94, 234, 212, ${alpha.toFixed(2)})`;
        ctx.lineWidth = Math.max(0.9, 1.5 + e.avgDepth * 0.55);
        ctx.stroke();
      }

      // Draw 4D hypercube vertices
      for (const v of proj4D) {
        const radius = Math.max(1.8, 3.2 + v.depth * 1.1);
        ctx.beginPath();
        ctx.arc(v.sx, v.sy, radius, 0, Math.PI * 2);
        ctx.fillStyle = v.wCoord > 0 ? "#5EEAD4" : "#F5C451";
        ctx.fill();
      }

      // 6 Orbiting 3D Healthcare Ecosystem Nodes
      const orbitNodes = translatedLabels.map((label, i) => {
        const angle = (i / translatedLabels.length) * Math.PI * 2 + time * 0.22 + pointerTilt.current.ry * 0.7;
        const r = scaleBase * 1.48;
        const x3 = Math.cos(angle) * r;
        const z3 = Math.sin(angle) * r;
        const y3 = Math.sin(angle * 2 + time * 0.5) * (scaleBase * 0.26) + Math.cos(pointerTilt.current.rx * 2) * (scaleBase * 0.14) * Math.sin(angle);
        const persp = 1 / Math.max(0.55, 1 - z3 / (scaleBase * 5.2));
        return {
          idx: i,
          label,
          sx: cx + x3 * persp,
          sy: cy + y3 * persp,
          z3,
          persp,
          active: phase.highlightNodes.includes(i),
        };
      });

      // Active workflow spline arcs + flying telemetry pulse along highlighted nodes
      const hl = phase.highlightNodes;
      for (let k = 0; k < hl.length - 1; k++) {
        const n1 = orbitNodes[hl[k]];
        const n2 = orbitNodes[hl[k + 1]];
        if (!n1 || !n2) continue;
        ctx.beginPath();
        ctx.moveTo(n1.sx, n1.sy);
        ctx.quadraticCurveTo(cx, cy - scaleBase * 0.2, n2.sx, n2.sy);
        ctx.strokeStyle = phase.color;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Moving 4D packet dot along quadratic Bezier
        const tt = (time * 0.85 + k * 0.35) % 1;
        const omt = 1 - tt;
        const px = omt * omt * n1.sx + 2 * omt * tt * cx + tt * tt * n2.sx;
        const py = omt * omt * n1.sy + 2 * omt * tt * (cy - scaleBase * 0.2) + tt * tt * n2.sy;
        ctx.beginPath();
        ctx.arc(px, py, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = "#F5C451";
        ctx.fill();
      }

      // Draw orbiting node badges back-to-front
      orbitNodes
        .sort((a, b) => a.z3 - b.z3)
        .forEach((n) => {
          const padX = 11 * n.persp;
          ctx.font = `600 ${Math.round(11.5 * n.persp)}px "IBM Plex Sans", system-ui, sans-serif`;
          const textW = ctx.measureText(n.label).width;
          const pillW = textW + padX * 2;
          const pillH = 26 * n.persp;
          const x = n.sx - pillW * 0.5;
          const y = n.sy - pillH * 0.5;

          ctx.beginPath();
          ctx.roundRect(x, y, pillW, pillH, pillH * 0.5);
          ctx.fillStyle = n.active ? "rgba(11, 94, 91, 0.92)" : "rgba(10, 29, 28, 0.84)";
          ctx.fill();
          ctx.lineWidth = n.active ? 1.6 : 1;
          ctx.strokeStyle = n.active ? phase.color : "rgba(143, 211, 198, 0.38)";
          ctx.stroke();

          ctx.fillStyle = n.active ? "#FFFFFF" : "#D3E2DF";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(n.label, n.sx, n.sy + 0.5);
        });

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [t]);

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = hostRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    pointerTilt.current.targetRy = nx * 1.4;
    pointerTilt.current.targetRx = ny * 1.1;
  };

  const activePhase = PHASES[phaseIdx];

  return (
    <div className="site-dark relative overflow-hidden rounded-2xl bg-[var(--s-dark)] text-white border border-[#14B8A6]/30 shadow-[0_24px_56px_-22px_rgba(11,94,91,.45)]">
      <Aurora dark />
      <div className="relative p-5 min-[760px]:p-6 grid gap-6 min-[980px]:grid-cols-12 items-center">
        {/* Interactive 3D & 4D Canvas Stage */}
        <div
          ref={hostRef}
          onPointerMove={onPointerMove}
          onPointerLeave={() => {
            pointerTilt.current.targetRx = 0.34;
            pointerTilt.current.targetRy = 0.42;
          }}
          className="min-[980px]:col-span-7 relative h-[310px] min-[640px]:h-[370px] rounded-xl border border-white/12 bg-[#061514]/80 overflow-hidden cursor-grab active:cursor-grabbing select-none"
        >
          <canvas ref={canvasRef} className="w-full h-full block" aria-label={t("Interactive 3D and 4D connected healthcare topology visualization")} />
          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0A1D1C]/85 border border-[#5EEAD4]/35 px-2.5 py-1 text-[11.5px] font-semibold text-[#8FF0DD] backdrop-blur">
              <Rotate3d size={13} aria-hidden className="text-[#5EEAD4]" />
              {t("3D & 4D Interactive Topology")}
            </span>
          </div>
          <div className="absolute right-3 top-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setManualPause(!paused)}
              aria-label={paused ? t("Play 4D motion") : t("Pause 4D motion")}
              className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 px-2.5 py-1 text-[11.5px] font-medium text-white cursor-pointer transition-colors backdrop-blur"
            >
              {paused ? <Play size={12} aria-hidden /> : <Pause size={12} aria-hidden />}
              {paused ? t("Play") : t("Pause")}
            </button>
          </div>
          <span className="pointer-events-none absolute left-3 bottom-2.5 rounded-md bg-[#061514]/75 backdrop-blur px-2 py-0.5 text-[11px] text-[#B5C7C3] border border-white/10">
            {t("Move cursor or select a phase to rotate in 3D & fold the 4D axis")}
          </span>
        </div>

        {/* 4D Time-Phase Selector & W-Axis Control */}
        <div className="min-[980px]:col-span-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-[.06em] text-[#8FD3C6]">
              <Orbit size={15} aria-hidden />
              {t("4th Dimension: Workflow Time")}
            </span>
            <span className="site-num text-[12.5px] font-semibold text-[#F5C451]">{activePhase.code}</span>
          </div>

          <div className="grid grid-cols-2 gap-2" role="tablist" aria-label={t("Workflow time phases")}>
            {PHASES.map((p, i) => {
              const selected = i === phaseIdx;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setPhaseIdx(i)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[13px] font-semibold transition-all cursor-pointer border ${
                    selected
                      ? "bg-[#14B8A6]/20 border-[#5EEAD4] text-white shadow-[0_8px_20px_-10px_rgba(94,234,212,.55)]"
                      : "bg-white/[.04] border-white/12 text-[#C3D3D0] hover:bg-white/[.08] hover:border-white/25"
                  }`}
                >
                  <span className="site-num text-[11.5px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-[#5EEAD4]">{p.code}</span>
                  <span className="leading-snug">{t(p.title)}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-white/12 bg-white/[.04] p-3.5 flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-white">
              <Sparkles size={14} aria-hidden className="text-[#F5C451]" />
              {t(activePhase.title)}
            </span>
            <p className="m-0 text-[13.5px] leading-[1.5] text-[#D3E2DF]">{t(activePhase.summary)}</p>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="flex items-center justify-between text-[12.5px] font-medium text-[#B5C7C3]">
              <span>{t("4D W-Axis Fold Depth")}</span>
              <span className="site-num text-[#5EEAD4]">{morphW}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={morphW}
              onChange={(e) => setMorphW(Number(e.target.value))}
              aria-label={t("4D W-Axis Fold Depth")}
              className="w-full accent-[#14B8A6] cursor-pointer"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
