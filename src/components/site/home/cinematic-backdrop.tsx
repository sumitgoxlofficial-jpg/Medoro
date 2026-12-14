/**
 * Reusable atmospheric background system for homepage sections:
 * obsidian-emerald depth (#07120E / #0B2119), animated dot grids, glowing orbs (#10B981 / #D1FAE5),
 * and volumetric light trails engineered to never interfere with copy contrast or pointer clicks.
 */
export function CinematicBackdrop({
  variant = "dark",
  intensity = "normal",
}: {
  variant?: "dark" | "light";
  intensity?: "subtle" | "normal";
}) {
  if (variant === "light") {
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="site-dots absolute inset-0 opacity-45" />
        <div
          className="home-orb absolute -left-24 -top-24 size-[360px] rounded-full bg-[#10B981]/10 blur-[70px]"
          style={{ opacity: intensity === "subtle" ? 0.5 : 0.85 }}
        />
        <div
          className="home-orb absolute -right-28 bottom-0 size-[420px] rounded-full bg-[#D1FAE5]/45 blur-[85px]"
          style={{ animationDelay: "-5s", opacity: intensity === "subtle" ? 0.45 : 0.8 }}
        />
      </div>
    );
  }

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_65%_at_50%_0%,rgba(16,185,129,.14),rgba(11,33,25,.65)_50%,#07120E_100%)]" />
      <div className="home-grid-dark absolute inset-0 opacity-35 max-[767px]:opacity-20" />
      <div
        className="home-orb absolute -left-20 top-10 size-[340px] max-[767px]:hidden rounded-full bg-[#10B981]/20 blur-[90px]"
        style={{ opacity: intensity === "subtle" ? 0.45 : 0.85 }}
      />
      <div
        className="home-orb absolute right-[8%] top-[18%] size-[280px] max-[767px]:hidden rounded-full bg-[#D1FAE5]/10 blur-[80px]"
        style={{ animationDelay: "-4s", opacity: intensity === "subtle" ? 0.4 : 0.75 }}
      />
      <div
        className="home-beam absolute -inset-y-16 left-[15%] w-[34%] max-[767px]:hidden bg-gradient-to-r from-transparent via-[#10B981]/12 to-transparent blur-2xl"
      />
    </div>
  );
}
