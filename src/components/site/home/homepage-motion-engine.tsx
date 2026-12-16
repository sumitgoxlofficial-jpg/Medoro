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
 * - Registers GSAP + ScrollTrigger and syncs Lenis smooth scrolling on desktop
 * - Drives restrained architectural reveals (`[data-gsap-stagger]`, `[data-gsap-reveal]`)
 * - Drives optical camera dolly-zooms (`[data-optical-dolly]`) on real hospital photography
 * - Respects `prefers-reduced-motion` without hiding initial hero visibility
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
        wheelMultiplier: 0.92,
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
      gsap.utils.toArray<HTMLElement>("[data-gsap-stagger]").forEach((group) => {
        const items = group.querySelectorAll<HTMLElement>("[data-gsap-item]");
        if (!items.length) return;
        gsap.fromTo(
          items,
          { y: 22, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            stagger: 0.06,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: group,
              start: "top 86%",
              once: true,
            },
          },
        );
      });

      gsap.utils.toArray<HTMLElement>("[data-gsap-reveal]").forEach((el) => {
        gsap.fromTo(
          el,
          { y: 20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.7,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: el,
              start: "top 88%",
              once: true,
            },
          },
        );
      });

      // Subtle documentary camera dolly zoom on architectural hospital media
      if (isDesktop) {
        gsap.utils.toArray<HTMLElement>("[data-optical-dolly]").forEach((frame) => {
          gsap.fromTo(
            frame,
            { scale: 1.0 },
            {
              scale: 1.07,
              ease: "none",
              scrollTrigger: {
                trigger: frame,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.65,
              },
            },
          );
        });
      }
    });

    const cleanups: (() => void)[] = [];
    if (window.matchMedia("(pointer: fine)").matches) {
      const magnetics = Array.from(document.querySelectorAll<HTMLElement>(".site-root .home-magnetic"));
      for (const el of magnetics) {
        const onMove = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) return;
          el.style.setProperty("--mag-x", `${(((e.clientX - r.left) / r.width - 0.5) * 6).toFixed(1)}px`);
          el.style.setProperty("--mag-y", `${(((e.clientY - r.top) / r.height - 0.5) * 5).toFixed(1)}px`);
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

    const refreshId = window.setTimeout(() => ScrollTrigger.refresh(), 400);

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
