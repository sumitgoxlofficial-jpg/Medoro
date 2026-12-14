"use client";
import { useEffect } from "react";

/**
 * Homepage-only cinematic micro-interaction engine:
 * - Cursor-tracked 3D card tilt and emerald specular glare (`.site-3d-card`)
 * - Subtle magnetic hover follow on primary CTAs (`.home-magnetic`)
 * - RAF-throttled scroll parallax (`data-parallax-depth`)
 * Disabled automatically on coarse/touch viewports and `prefers-reduced-motion: reduce`.
 */
export function HomepageCinematicFX() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    if (reduce) return;

    const cleanups: (() => void)[] = [];

    if (finePointer) {
      const cards = Array.from(document.querySelectorAll<HTMLElement>(".site-root .site-3d-card"));
      for (const card of cards) {
        let rafId = 0;
        const onMove = (e: PointerEvent) => {
          if (rafId) cancelAnimationFrame(rafId);
          rafId = requestAnimationFrame(() => {
            const r = card.getBoundingClientRect();
            if (!r.width || !r.height) return;
            const px = (e.clientX - r.left) / r.width;
            const py = (e.clientY - r.top) / r.height;
            const rx = (0.5 - py) * 6.5;
            const ry = (px - 0.5) * 7.5;
            card.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
            card.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
            card.style.setProperty("--tz", "-4px");
            card.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
            card.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
            card.style.setProperty("--glare", "1");
          });
        };
        const onLeave = () => {
          if (rafId) cancelAnimationFrame(rafId);
          card.style.setProperty("--rx", "0deg");
          card.style.setProperty("--ry", "0deg");
          card.style.setProperty("--tz", "0px");
          card.style.setProperty("--glare", "0");
        };
        card.addEventListener("pointermove", onMove, { passive: true });
        card.addEventListener("pointerleave", onLeave, { passive: true });
        cleanups.push(() => {
          if (rafId) cancelAnimationFrame(rafId);
          card.removeEventListener("pointermove", onMove);
          card.removeEventListener("pointerleave", onLeave);
        });
      }

      const magnetics = Array.from(document.querySelectorAll<HTMLElement>(".site-root .home-magnetic"));
      for (const el of magnetics) {
        const onMove = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const dx = ((e.clientX - r.left) / r.width - 0.5) * 10;
          const dy = ((e.clientY - r.top) / r.height - 0.5) * 7;
          el.style.setProperty("--mag-x", `${dx.toFixed(1)}px`);
          el.style.setProperty("--mag-y", `${dy.toFixed(1)}px`);
        };
        const onLeave = () => {
          el.style.setProperty("--mag-x", "0px");
          el.style.setProperty("--mag-y", "0px");
        };
        el.addEventListener("pointermove", onMove, { passive: true });
        el.addEventListener("pointerleave", onLeave, { passive: true });
        cleanups.push(() => {
          el.removeEventListener("pointermove", onMove);
          el.removeEventListener("pointerleave", onLeave);
        });
      }
    }

    const parallaxNodes = Array.from(document.querySelectorAll<HTMLElement>("[data-parallax-depth]"));
    if (parallaxNodes.length > 0 && window.innerWidth >= 1024) {
      let scrollRaf = 0;
      const updateParallax = () => {
        scrollRaf = 0;
        const vh = window.innerHeight || 800;
        for (const node of parallaxNodes) {
          const depth = Number(node.dataset.parallaxDepth || "0");
          const r = node.getBoundingClientRect();
          const centerOffset = (r.top + r.height * 0.5 - vh * 0.5) / vh;
          const shift = Math.max(-28, Math.min(28, centerOffset * depth * -34));
          node.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
        }
      };
      const onScroll = () => {
        if (!scrollRaf) scrollRaf = requestAnimationFrame(updateParallax);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      cleanups.push(() => {
        if (scrollRaf) cancelAnimationFrame(scrollRaf);
        window.removeEventListener("scroll", onScroll);
      });
    }

    return () => {
      for (const fn of cleanups) fn();
    };
  }, []);

  return null;
}
