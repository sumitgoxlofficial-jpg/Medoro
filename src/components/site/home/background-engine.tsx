import type { ReactNode } from "react";

/**
 * Reusable Homepage Background Design Engine (Part 4 & Part 15):
 * Coordinates dotted & halftone patterns, layered ambient ivory/mint/forest gradients,
 * fine technical grids and minimal architectural geometry so the homepage transitions
 * continuously without interfering with copy legibility or interaction.
 */

export function DottedPatternBackground({
  variant = "fine",
  fade = "radial",
  className = "",
}: {
  variant?: "fine" | "mint" | "grid";
  fade?: "radial" | "edges" | "none";
  className?: string;
}) {
  const patternClass =
    variant === "mint" ? "home-dots-mint home-dots-pan" : variant === "grid" ? "home-tech-grid" : "home-dots-fine";
  const maskStyle =
    fade === "radial"
      ? { maskImage: "radial-gradient(ellipse 78% 68% at 50% 42%, #000 28%, transparent 82%)" }
      : fade === "edges"
        ? { maskImage: "linear-gradient(180deg, transparent, #000 18%, #000 82%, transparent)" }
        : undefined;

  return <div aria-hidden style={maskStyle} className={`pointer-events-none absolute inset-0 ${patternClass} ${className}`} />;
}

export function HalftonePattern({
  position = "top-right",
  tone = "mint",
  className = "",
}: {
  position?: "top-right" | "bottom-left" | "center";
  tone?: "mint" | "forest";
  className?: string;
}) {
  const fill = tone === "forest" ? "#123C2E" : "#10B981";
  const posClass =
    position === "top-right"
      ? "-right-16 -top-12 w-[420px] h-[340px]"
      : position === "bottom-left"
        ? "-left-16 -bottom-12 w-[420px] h-[340px]"
        : "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[360px]";

  const dots: { cx: number; cy: number; r: number; op: number }[] = [];
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 12; col++) {
      const dist = Math.hypot(col - 5.5, row - 4.5);
      const r = Math.max(0.8, 4.4 - dist * 0.62);
      const op = Math.max(0.05, 0.34 - dist * 0.048);
      dots.push({ cx: 18 + col * 34, cy: 18 + row * 32, r, op });
    }
  }

  return (
    <svg
      aria-hidden
      viewBox="0 0 420 340"
      className={`pointer-events-none absolute ${posClass} max-[767px]:opacity-45 ${className}`}
    >
      {dots.map((d, idx) => (
        <circle key={idx} cx={d.cx} cy={d.cy} r={d.r} fill={fill} opacity={d.op} />
      ))}
    </svg>
  );
}

export function AmbientLighting({
  variant = "ivory",
  intensity = "normal",
}: {
  variant?: "ivory" | "mint" | "forest" | "dark";
  intensity?: "subtle" | "normal";
}) {
  const scaleOpacity = intensity === "subtle" ? 0.55 : 0.9;

  if (variant === "forest" || variant === "dark") {
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="home-orb absolute -left-24 top-6 size-[360px] max-[767px]:hidden rounded-full bg-[#10B981]/20 blur-[90px]"
          style={{ opacity: scaleOpacity }}
        />
        <div
          className="home-orb absolute right-[6%] bottom-0 size-[300px] max-[767px]:hidden rounded-full bg-[#D1FAE5]/12 blur-[85px]"
          style={{ animationDelay: "-5s", opacity: scaleOpacity * 0.85 }}
        />
      </div>
    );
  }

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="home-orb absolute -left-24 -top-24 size-[420px] max-[767px]:size-[240px] rounded-full bg-[#D1FAE5]/70 blur-[95px]"
        style={{ opacity: scaleOpacity }}
      />
      <div
        className="home-orb absolute -right-24 top-[22%] size-[360px] max-[767px]:hidden rounded-full bg-[#10B981]/14 blur-[95px]"
        style={{ animationDelay: "-6s", opacity: scaleOpacity }}
      />
    </div>
  );
}

export function FloatingGeometry({ tone = "light" }: { tone?: "light" | "forest" }) {
  const borderClass = tone === "forest" ? "border-[#D1FAE5]/18" : "border-[#123C2E]/10";
  const glassClass = tone === "forest" ? "bg-white/[.03]" : "bg-white/55";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden max-[900px]:hidden">
      <div className={`site-float [--dur:14s] absolute right-[7%] top-[12%] size-32 rounded-3xl border ${borderClass} ${glassClass} backdrop-blur-xs rotate-12`} />
      <div className={`site-float [--dur:18s] absolute left-[5%] bottom-[14%] size-24 rounded-full border border-dashed ${borderClass}`} style={{ animationDelay: "-4s" }} />
    </div>
  );
}

export function AnimatedGradientBackground({
  theme = "ivory",
  children,
}: {
  theme?: "ivory" | "soft" | "mint" | "forest";
  children?: ReactNode;
}) {
  const bg =
    theme === "forest"
      ? "bg-[#123C2E] text-white"
      : theme === "mint"
        ? "bg-[linear-gradient(180deg,#FCFDFC_0%,#F1FAF6_50%,#FCFDFC_100%)] text-[#111827]"
        : theme === "soft"
          ? "bg-[#F8FAF9] text-[#111827]"
          : "bg-[#FCFDFC] text-[#111827]";

  return <div className={`relative overflow-hidden ${bg}`}>{children}</div>;
}

/** Backwards-compatible alias kept for existing imports on the homepage. */
export function CinematicBackdrop({
  variant = "dark",
  intensity = "normal",
}: {
  variant?: "dark" | "light";
  intensity?: "subtle" | "normal";
}) {
  return variant === "light" ? (
    <>
      <DottedPatternBackground variant="fine" fade="radial" />
      <AmbientLighting variant="ivory" intensity={intensity} />
    </>
  ) : (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_65%_at_50%_0%,rgba(16,185,129,.16),rgba(18,60,46,.72)_55%,#0B2119_100%)]"
      />
      <DottedPatternBackground variant="mint" fade="edges" className="opacity-35 max-[767px]:opacity-20" />
      <AmbientLighting variant="forest" intensity={intensity} />
    </>
  );
}
