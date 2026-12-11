"use client";
import { useEffect, useRef } from "react";

/**
 * Where the hero footage is served from: /site on this site, or, when NEXT_PUBLIC_VIDEO_BASE_URL points at the video
 * host (on Vercel, the Supabase Storage bucket tour-videos), its site/ folder. See .vercelignore.
 */
const VIDEO_HOST = (process.env.NEXT_PUBLIC_VIDEO_BASE_URL ?? "").replace(/\/$/, "");

export type HeroVideoProps = {
  /** Base filename under /site without extension (defaults to "hero-loop"). */
  file?: string;
  /** Poster image path served from /public (defaults to "/site/hero-poster.webp"). */
  poster?: string;
  /** Whether a `.webm` sibling file exists alongside `.mp4`. */
  hasWebm?: boolean;
  /** Dark scrim style over the video: "center" for centered hero copy, "split" for two-column heroes like /hospital. */
  scrim?: "center" | "split";
};

/** Resolves ordered `<source>` candidates, prioritizing `videoHost` when set with `/site` fallback. */
export function heroVideoSources(
  file = "hero-loop",
  hasWebm = true,
  videoHost = VIDEO_HOST,
) {
  const host = videoHost.replace(/\/$/, "");
  const build = (prefix: string) => [
    { src: `${prefix}/${file}.mp4`, type: "video/mp4" },
    ...(hasWebm ? [{ src: `${prefix}/${file}.webm`, type: "video/webm" }] : []),
  ];
  return host ? [...build(`${host}/site`), ...build("/site")] : build("/site");
}

const SCRIM_CLASS: Record<NonNullable<HeroVideoProps["scrim"]>, string> = {
  center:
    "bg-[radial-gradient(ellipse_60%_55%_at_50%_45%,rgba(6,20,18,.72),rgba(6,20,18,.5)_60%,rgba(6,20,18,.3)_100%)] max-[640px]:bg-[rgba(6,20,18,.6)]",
  split:
    "bg-[radial-gradient(ellipse_75%_65%_at_35%_50%,rgba(6,20,18,.78),rgba(6,20,18,.56)_58%,rgba(6,20,18,.36)_100%)] max-[640px]:bg-[rgba(6,20,18,.68)]",
};

/**
 * Full-bleed looping, muted hero background video matching the Medoro landing aesthetic.
 * The poster shows first and stays still for visitors who ask for reduced motion.
 */
export function HeroVideo({
  file = "hero-loop",
  poster = "/site/hero-poster.webp",
  hasWebm = true,
  scrim = "center",
}: HeroVideoProps = {}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current; if (!v) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => { if (mq.matches) v.pause(); else void v.play().catch(() => {}); };
    apply(); mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const sources = heroVideoSources(file, hasWebm);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <video ref={ref} className="absolute inset-0 w-full h-full object-cover" poster={poster} muted loop playsInline preload="auto" disablePictureInPicture tabIndex={-1}>
        {sources.map((s) => (
          <source key={s.src} src={s.src} type={s.type} />
        ))}
      </video>
      {/* Keep white and teal foreground hero text crisp and legible over the moving footage. */}
      <div className={`absolute inset-0 ${SCRIM_CLASS[scrim]}`} />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-[rgba(6,20,18,.55)]" />
    </div>
  );
}
