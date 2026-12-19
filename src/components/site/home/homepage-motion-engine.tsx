"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { scrollScenes } from "./scroll-scenes";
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

    // The hero already has a WhatsApp demo link. Keep the floating shortcut off its controls.
    const hero = document.getElementById("hero");
    const fab = document.querySelector<HTMLElement>(".home-architectural .site-fab");
    const heroObserver = new IntersectionObserver(([entry]) => {
      fab?.toggleAttribute("data-clear-of-hero", !entry.isIntersecting);
    });
    if (hero) heroObserver.observe(hero);

    if (reduce) {
      return () => {
        window.removeEventListener("scroll", onNavScroll);
        navObserver.disconnect();
        heroObserver.disconnect();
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
      scrollScenes();
      gsap.from("header.site-head .site-nav", {
        y:-8,opacity:0,stagger:.035,duration:isReturning ? .2 : .42,clearProps:"opacity,transform",
      });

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
            group.closest("#technology") ? { y: 40, opacity: 0, scale:.97 }
              : group.closest("#ecosystem, #company") ? { x:-26, opacity:0 }
              : group.closest("#why") ? { clipPath:"inset(0 0 100% 0)", opacity:.6 }
              : { y: 24, opacity: 0 },
            { x:0, y:0, scale:1, opacity:1, ...(group.closest("#why") ? {clipPath:"inset(0 0 0% 0)"} : {}), duration:.75,delay:(idx%4)*.085,ease:"power3.out",clearProps:"opacity,transform,clipPath" },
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
      const heroDevicesEl = document.querySelector<HTMLElement>("[data-dashboard]");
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
    // Avoid re-pinning every frame while the preview expands during scrolling.
    let resizeTimer: number;
    const ro = mainEl && typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(refresh, 160);
    }) : null;

    // Re-align anchors after the hero has expanded and the story pin has settled.
    let anchorFrame: number;
    const alignAnchor = () => {
      cancelAnimationFrame(anchorFrame);
      const target = document.getElementById(location.hash.slice(1));
      if (!target || !mainEl?.contains(target)) return;
      anchorFrame = requestAnimationFrame(() => {
        anchorFrame = requestAnimationFrame(() => {
          refresh();
          const y = target.getBoundingClientRect().top + scrollY - (header?.offsetHeight ?? 72);
          if (lenis) lenis.scrollTo(y, { immediate: true });
          else window.scrollTo({ top: y, behavior: "instant" });
        });
      });
    };
    window.addEventListener("hashchange", alignAnchor);
    if (location.hash) alignAnchor();
    if (ro && mainEl) ro.observe(mainEl);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.removeEventListener("scroll", onNavScroll);
      window.removeEventListener("load", refresh);
      navObserver.disconnect();
      heroObserver.disconnect();
      ro?.disconnect();
      clearTimeout(resizeTimer);
      cancelAnimationFrame(anchorFrame);
      window.removeEventListener("hashchange", alignAnchor);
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
