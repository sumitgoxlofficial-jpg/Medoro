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
 * Unified Homepage Motion & Interaction Engine (Phases 3–4):
 * - Automatically choreographs initial Hero entrance on every visit (fresh load, external referral, reload)
 * - Registers one shared GSAP ScrollTrigger + Lenis timeline (desktop) with ResizeObserver & font-ready refresh
 * - Never leaves content hidden if GSAP fails or reduced-motion is enabled (safety clearProps + visibility)
 * - Drives Navigation scroll-spy & hover spotlight micro-interactions on fine pointers
 */
export function HomepageMotionEngine() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    gsap.registerPlugin(ScrollTrigger);
    window.gsap = gsap;
    window.ScrollTrigger = ScrollTrigger;

    const header = document.querySelector<HTMLElement>("header.site-head");
    const onNavScroll = () => {
      if (!header) return;
      if (window.scrollY > 24) header.setAttribute("data-home-scrolled", "true");
      else header.removeAttribute("data-home-scrolled");
    };
    onNavScroll();
    window.addEventListener("scroll", onNavScroll, { passive: true });

    // Scroll-spy for top navigation links on homepage
    const trackedIds = ["hero", "products", "serve", "about", "contact"];
    const navObserver = new IntersectionObserver(
      (entries) => {
        for (const ent of entries) {
          if (ent.isIntersecting) {
            document.body.setAttribute("data-active-section", ent.target.id);
          }
        }
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: 0 },
    );
    trackedIds.forEach((id) => {
      const node = document.getElementById(id);
      if (node) navObserver.observe(node);
    });

    if (reduce) {
      return () => {
        window.removeEventListener("scroll", onNavScroll);
        navObserver.disconnect();
      };
    }

    let isReturning = false;
    try {
      isReturning = window.sessionStorage.getItem("medoro_home_seen") === "1";
      window.sessionStorage.setItem("medoro_home_seen", "1");
    } catch {
      isReturning = false;
    }

    let lenis: Lenis | null = null;
    const isDesktop = window.innerWidth >= 1024;

    if (isDesktop) {
      lenis = new Lenis({
        duration: 1.0,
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

    const cleanups: (() => void)[] = [];
    const ctx = gsap.context(() => {
      // 1. Orchestrated Hero Entrance Timeline (snappier on returning visits in same tab)
      const speed = isReturning ? 0.55 : 1;
      const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });

      const heroBg = document.querySelector("[data-hero-media]");
      const heroNav = document.querySelectorAll("header.site-head .site-nav");
      const heroBadge = document.querySelectorAll("[data-hero-badge]");
      const heroLines = document.querySelectorAll("[data-hero-line]");
      const heroSub = document.querySelectorAll("[data-hero-sub]");
      const heroCtas = document.querySelectorAll("[data-hero-cta]");
      const heroDevices = document.querySelector("[data-hero-devices]");

      if (heroBg) {
        heroTl.from(heroBg, { scale: 1.045, opacity: 0.72, duration: 0.95 * speed, clearProps: "transform" }, 0);
      }
      if (heroNav.length) {
        heroTl.from(heroNav, { y: -8, opacity: 0, stagger: 0.03 * speed, duration: 0.35 * speed, clearProps: "all" }, 0.04);
      }
      if (heroBadge.length) {
        heroTl.from(heroBadge, { y: 12, opacity: 0, duration: 0.42 * speed, clearProps: "all" }, 0.08 * speed);
      }
      if (heroLines.length) {
        heroTl.from(
          heroLines,
          { yPercent: 28, opacity: 0, stagger: 0.085 * speed, duration: 0.62 * speed, clearProps: "all" },
          0.14 * speed,
        );
      }
      if (heroSub.length) {
        heroTl.from(heroSub, { y: 14, opacity: 0, duration: 0.48 * speed, clearProps: "all" }, 0.28 * speed);
      }
      if (heroCtas.length) {
        heroTl.from(
          heroCtas,
          { y: 14, opacity: 0, stagger: 0.07 * speed, duration: 0.45 * speed, clearProps: "all" },
          0.34 * speed,
        );
      }
      if (heroDevices) {
        heroTl.from(
          heroDevices,
          { y: 24, opacity: 0, scale: 0.97, duration: 0.7 * speed, clearProps: "all" },
          0.22 * speed,
        );
      }

      // 2–4 & 6. Viewport-guaranteed GSAP reveals (immune to pinSpacer offsets & hash jumps)
      const revealTargets: {
        el: HTMLElement;
        fromVars: gsap.TweenVars;
        toVars: gsap.TweenVars;
        done: boolean;
      }[] = [];

      const primeBelowFold = (
        el: HTMLElement,
        fromVars: gsap.TweenVars,
        toVars: gsap.TweenVars,
      ) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.96) {
          // Already above or inside viewport on load/HMR — subtle crisp settle, never hide
          gsap.fromTo(el, { y: 10, opacity: 0.85 }, { ...toVars, duration: 0.35, clearProps: "all" });
          return;
        }
        gsap.set(el, fromVars);
        revealTargets.push({ el, fromVars, toVars, done: false });
      };

      gsap.utils.toArray<HTMLElement>("[data-gsap-stagger]").forEach((group) => {
        const items = group.querySelectorAll<HTMLElement>("[data-gsap-item]");
        items.forEach((item, idx) => {
          primeBelowFold(
            item,
            { y: 18, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.48, delay: (idx % 3) * 0.055, ease: "power2.out", clearProps: "all" },
          );
        });
      });

      gsap.utils.toArray<HTMLElement>("[data-gsap-reveal]").forEach((el) => {
        primeBelowFold(
          el,
          { y: 20, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.52, ease: "power2.out", clearProps: "all" },
        );
      });

      gsap.utils.toArray<HTMLElement>("[data-gsap-clip]").forEach((frame) => {
        primeBelowFold(
          frame,
          { clipPath: "inset(5% 2% 5% 2% round 16px)", scale: 1.025 },
          { clipPath: "inset(0% 0% 0% 0% round 16px)", scale: 1, duration: 0.72, ease: "power3.out", clearProps: "clipPath,transform" },
        );
      });

      gsap.utils.toArray<HTMLElement>("[data-footer-stagger]").forEach((footer) => {
        const cols = footer.querySelectorAll<HTMLElement>("[data-footer-col]");
        cols.forEach((col, idx) => {
          primeBelowFold(
            col,
            { y: 16, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.45, delay: Math.min(idx, 5) * 0.04, ease: "power2.out", clearProps: "all" },
          );
        });
      });

      const triggerVisibleReveals = () => {
        const cutoff = window.innerHeight * 0.98;
        for (const item of revealTargets) {
          if (item.done) continue;
          const r = item.el.getBoundingClientRect();
          if (r.top <= cutoff) {
            item.done = true;
            gsap.to(item.el, item.toVars);
          }
        }
      };

      const revealIo = new IntersectionObserver(
        (entries) => {
          for (const ent of entries) {
            if (!ent.isIntersecting) continue;
            const match = revealTargets.find((t) => t.el === ent.target);
            if (match && !match.done) {
              match.done = true;
              gsap.to(match.el, match.toVars);
            }
            revealIo.unobserve(ent.target);
          }
        },
        { rootMargin: "40px 0px 40px 0px", threshold: 0.01 },
      );

      for (const t of revealTargets) revealIo.observe(t.el);
      window.addEventListener("scroll", triggerVisibleReveals, { passive: true });
      cleanups.push(() => {
        revealIo.disconnect();
        window.removeEventListener("scroll", triggerVisibleReveals);
        for (const item of revealTargets) gsap.killTweensOf(item.el);
      });

      // 5. Scroll-scrubbed Optical Dolly Zoom on Desktop Photography
      if (isDesktop) {
        gsap.utils.toArray<HTMLElement>("[data-optical-dolly]").forEach((imgWrap) => {
          gsap.fromTo(
            imgWrap,
            { scale: 1.0 },
            {
              scale: 1.06,
              ease: "none",
              scrollTrigger: {
                trigger: imgWrap,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.65,
                invalidateOnRefresh: true,
                refreshPriority: -1,
              },
            },
          );
        });
      }
    });

    // Pointer-responsive tilt, spotlight & magnetic feedback (fine pointers only)
    if (window.matchMedia("(pointer: fine)").matches) {
      const heroBox = document.querySelector<HTMLElement>("#hero");
      const heroDevicesEl = document.querySelector<HTMLElement>("[data-hero-devices]");
      if (heroBox && heroDevicesEl) {
        const onHeroMove = (e: PointerEvent) => {
          const r = heroBox.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const dx = (e.clientX - r.left) / r.width - 0.5;
          const dy = (e.clientY - r.top) / r.height - 0.5;
          gsap.to(heroDevicesEl, {
            rotateY: dx * 3.5,
            rotateX: -dy * 2.5,
            x: dx * 6,
            y: dy * 4,
            duration: 0.45,
            ease: "power2.out",
            overwrite: "auto",
          });
        };
        const onHeroLeave = () => {
          gsap.to(heroDevicesEl, {
            rotateY: 0,
            rotateX: 0,
            x: 0,
            y: 0,
            duration: 0.6,
            ease: "power2.out",
            overwrite: "auto",
          });
        };
        heroBox.addEventListener("pointermove", onHeroMove, { passive: true });
        heroBox.addEventListener("pointerleave", onHeroLeave, { passive: true });
        cleanups.push(() => {
          heroBox.removeEventListener("pointermove", onHeroMove);
          heroBox.removeEventListener("pointerleave", onHeroLeave);
        });
      }

      const spotCards = Array.from(document.querySelectorAll<HTMLElement>(".site-root .home-spot-card"));
      for (const card of spotCards) {
        const onCardMove = (e: PointerEvent) => {
          const r = card.getBoundingClientRect();
          if (!r.width || !r.height) return;
          card.style.setProperty("--spot-x", `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
          card.style.setProperty("--spot-y", `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
        };
        card.addEventListener("pointermove", onCardMove, { passive: true });
        cleanups.push(() => card.removeEventListener("pointermove", onCardMove));
      }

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

    // Robust refresh across fonts, load, resize & height mutations
    const refresh = () => ScrollTrigger.refresh();
    const rafId = window.requestAnimationFrame(refresh);
    const t1 = window.setTimeout(refresh, 350);
    window.addEventListener("load", refresh, { once: true });
    if (document.fonts?.ready) void document.fonts.ready.then(refresh);

    const mainEl = document.getElementById("main");
    const ro = mainEl && typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => ScrollTrigger.refresh()) : null;
    if (ro && mainEl) ro.observe(mainEl);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.removeEventListener("scroll", onNavScroll);
      window.removeEventListener("load", refresh);
      navObserver.disconnect();
      ro?.disconnect();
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
