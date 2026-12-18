"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

export function CareGlobe() {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [manual, setManual] = useState<boolean | null>(null);

  useEffect(() => {
    const clip = video.current!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    function sync() {
      if (visible && !document.hidden && (manual ?? !reduced.matches)) {
        void clip.play().catch(() => {});
      } else clip.pause();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(clip);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
    };
  }, [manual]);

  return (
    <div className="gc-earth" data-playing={playing}>
      <video ref={video} muted playsInline loop preload="none" poster="/globalcare/routes.webp"
        src="/globalcare/routes.mp4" aria-label="Illustrative travel routes to New Delhi"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <button type="button" aria-label={playing ? "Pause animation" : "Play animation"}
        onClick={() => setManual(!playing)}>
        {playing ? <Pause size={16} /> : <Play size={16} />}
      </button>
    </div>
  );
}
