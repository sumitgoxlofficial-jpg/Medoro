"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

declare global {
  interface Window {
    gsap?: typeof gsap;
    ScrollTrigger?: typeof ScrollTrigger;
    __MEDORO_LENIS__?: Lenis;
  }
}

/**
 * Homepage-only Motion Engine:
 * - Registers GSAP + ScrollTrigger globally for verified scroll-driven choreography
 * - Initializes Lenis smooth inertial scrolling synced cleanly with gsap.ticker
 * - Drives `[data-gsap-stagger]`, `[data-gsap-reveal]`, `[data-gsap-beam]`, and `[data-parallax-depth]`
 * - Powers `.site-3d-card` cursor tilt + `.home-magnetic` spring hover follow
 */
export function HomepageMotionEngine() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    gsap.registerPlugin(ScrollTrigger);
    window.gsap = gsap;
    window.ScrollTrigger = ScrollTrigger;

    if (reduce) {
      return;
    }

    let lenis: Lenis | null = null;
    const isDesktop = window.innerWidth >= 1024;

    if (isDesktop) {
      lenis = new Lenis({
        duration: 1.05,
        easing: (x) => Math.min(1, 1.001 - Math.pow(2, -10 * x)),
        smoothWheel: true,
        wheelMultiplier: 0.95,
      });
      window.__MEDORO_LENIS__ = lenis;
      lenis.on("scroll", ScrollTrigger.update);
    }

    const tick = (time: number) => {
      lenis?.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      // Staggered card & step entrances
      gsap.utils.toArray<HTMLElement>("[data-gsap-stagger]").forEach((group) => {
        const items = group.querySelectorAll<HTMLElement>("[data-gsap-item]");
        if (!items.length) return;
        gsap.fromTo(
          items,
          { y: 34, opacity: 0, scale: 0.97 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.72,
            stagger: 0.08,
            ease: "power3.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: group,
              start: "top 84%",
              once: true,
            },
          },
        );
      });

      // Individual reveal blocks
      gsap.utils.toArray<HTMLElement>("[data-gsap-reveal]").forEach((el) => {
        gsap.fromTo(
          el,
          { y: 28, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.75,
            ease: "power3.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: el,
              start: "top 86%",
              once: true,
            },
          },
        );
      });

      // Scrubbed depth parallax nodes
      if (isDesktop) {
        gsap.utils.toArray<HTMLElement>("[data-parallax-depth]").forEach((node) => {
          const depth = Number(node.dataset.parallaxDepth || "0.4");
          gsap.fromTo(
            node,
            { y: depth * -26 },
            {
              y: depth * 26,
              ease: "none",
              scrollTrigger: {
                trigger: node,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.6,
              },
            },
          );
        });
      }
    });

    // Pointer micro-interactions on fine pointers
    const cleanups: (() => void)[] = [];
    if (window.matchMedia("(pointer: fine)").matches) {
      const cards = Array.from(document.querySelectorAll<HTMLElement>(".site-root .site-3d-card"));
      for (const card of cards) {
        const onMove = (e: PointerEvent) => {
          const r = card.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const px = (e.clientX - r.left) / r.width;
          const py = (e.clientY - r.top) / r.height;
          card.style.setProperty("--rx", `${((0.5 - py) * 6).toFixed(2)}deg`);
          card.style.setProperty("--ry", `${((px - 0.5) * 7).toFixed(2)}deg`);
          card.style.setProperty("--tz", "-4px");
          card.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
          card.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
          card.style.setProperty("--glare", "1");
        };
        const onLeave = () => {
          card.style.setProperty("--rx", "0deg");
          card.style.setProperty("--ry", "0deg");
          card.style.setProperty("--tz", "0px");
          card.style.setProperty("--glare", "0");
        };
        card.addEventListener("pointermove", onMove, { passive: true });
        card.addEventListener("pointerleave", onLeave, { passive: true });
        cleanups.push(() => {
          card.removeEventListener("pointermove", onMove);
          card.removeEventListener("pointerleave", onLeave);
        });
      }

      const magnetics = Array.from(document.querySelectorAll<HTMLElement>(".site-root .home-magnetic"));
      for (const el of magnetics) {
        const onMove = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) return;
          el.style.setProperty("--mag-x", `${(((e.clientX - r.left) / r.width - 0.5) * 9).toFixed(1)}px`);
          el.style.setProperty("--mag-y", `${(((e.clientY - r.top) / r.height - 0.5) * 7).toFixed(1)}px`);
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

    const refreshId = window.setTimeout(() => ScrollTrigger.refresh(), 450);

    return () => {
      window.clearTimeout(refreshId);
      for (const fn of cleanups) fn();
      ctx.revert();
      gsap.ticker.remove(tick);
      if (lenis) {
        lenis.destroy();
        delete window.__MEDORO_LENIS__;
      }
    };
  }, []);

  return null;
}
