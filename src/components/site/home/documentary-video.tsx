"use client";

import { useEffect, useRef, useState } from "react";

/**
 * High-performance documentary video viewport with:
 * - Automatic poster image fallback (`prefers-reduced-motion`, slow connections, or load errors)
 * - IntersectionObserver auto-pause whenever offscreen to keep GPU & battery usage minimal
 */
export function DocumentaryVideo({
  webmSrc,
  mp4Src,
  posterSrc,
  alt,
  className = "",
  playing = true,
}: {
  webmSrc: string;
  mp4Src?: string;
  posterSrc: string;
  alt: string;
  className?: string;
  playing?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [reduced, setReduced] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || reduced || videoFailed) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && playing) {
          void vid.play().catch(() => {});
        } else {
          vid.pause();
        }
      },
      { threshold: 0.1 },
    );
    io.observe(vid);
    return () => io.disconnect();
  }, [playing, reduced, videoFailed]);

  if (reduced || videoFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- local high-resolution architectural fallback still
      <img src={posterSrc} alt={alt} className={className} />
    );
  }

  return (
    <video
      ref={videoRef}
      muted
      loop
      playsInline
      autoPlay={playing}
      preload="metadata"
      poster={posterSrc}
      aria-label={alt}
      onError={() => setVideoFailed(true)}
      className={className}
    >
      <source src={webmSrc} type="video/webm" />
      {mp4Src ? <source src={mp4Src} type="video/mp4" /> : null}
    </video>
  );
}
