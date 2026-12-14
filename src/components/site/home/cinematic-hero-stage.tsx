"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Compass, Flag, Hospital, MessageCircle, PlayCircle, ScanBarcode, Warehouse } from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { WA_DEMO } from "@/components/site/brand";
import { HeroVideo } from "@/components/site/hero-video";

type HeroTab = "hms" | "pharmacy" | "distribution";

/**
 * Homepage Section 01 — Cinematic Hero Stage:
 * Preserves the full-bleed Medoro HeroVideo backdrop, upgrades depth with subtle emerald orbital lighting,
 * lazy Three.js spatial particles/rings on desktop, animated MEDORO mark reveal, and a mouse-reactive 3D
 * showcase of real Medoro interfaces across HMS, Pharmacy, and Distribution.
 */
export function CinematicHeroStage() {
  const t = useT();
  const lang = useLang();
  const [tab, setTab] = useState<HeroTab>("hms");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = heroRef.current;
    if (!canvas || !host) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.innerWidth < 900) return;

    let disposed = false;
    let raf = 0;
    let pointerX = 0;
    let pointerY = 0;
    let renderer: import("three").WebGLRenderer | null = null;
    let scene: import("three").Scene | null = null;
    let cleanupFns: (() => void)[] = [];

    const start = async () => {
      try {
        const THREE = await import("three");
        if (disposed || !canvasRef.current) return;

        renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, alpha: true, antialias: true, powerPreference: "low-power" });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        const w = host.clientWidth || 1280;
        const h = host.clientHeight || 720;
        renderer.setSize(w, h, false);

        scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 40);
        camera.position.set(0, 0, 7.5);

        const light = new THREE.AmbientLight(0xffffff, 0.75);
        scene.add(light);
        const rim = new THREE.DirectionalLight(0x5eead4, 2.1);
        rim.position.set(4, 3, 5);
        scene.add(rim);

        const group = new THREE.Group();
        group.position.set(2.15, 0.05, 0);
        scene.add(group);

        // Precision machined emerald orbital medical geometry
        const outerGeo = new THREE.TorusGeometry(1.95, 0.022, 16, 96);
        const outerMat = new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x0b5e5b,
          emissiveIntensity: 0.55,
          metalness: 0.72,
          roughness: 0.24,
          transparent: true,
          opacity: 0.45,
        });
        const outerRing = new THREE.Mesh(outerGeo, outerMat);
        outerRing.rotation.set(0.85, 0.35, 0);
        group.add(outerRing);

        const innerGeo = new THREE.TorusGeometry(1.38, 0.015, 16, 72);
        const innerMat = new THREE.MeshStandardMaterial({
          color: 0xd1fae5,
          emissive: 0x14b8a6,
          emissiveIntensity: 0.45,
          metalness: 0.65,
          roughness: 0.22,
          transparent: true,
          opacity: 0.38,
        });
        const innerRing = new THREE.Mesh(innerGeo, innerMat);
        innerRing.rotation.set(-0.7, 0.65, 0);
        group.add(innerRing);

        // Lightweight metallic emerald floating nodes (36 instanced-feel spheres)
        const particleGroup = new THREE.Group();
        const nodeGeo = new THREE.SphereGeometry(0.032, 10, 10);
        const nodeMat = new THREE.MeshStandardMaterial({
          color: 0x5eead4,
          emissive: 0x10b981,
          emissiveIntensity: 0.7,
          roughness: 0.2,
          metalness: 0.5,
          transparent: true,
          opacity: 0.72,
        });
        for (let i = 0; i < 36; i++) {
          const dot = new THREE.Mesh(nodeGeo, nodeMat);
          const angle = (i / 36) * Math.PI * 2;
          const radius = 2.4 + (i % 5) * 0.55;
          dot.position.set(
            Math.cos(angle) * radius * 1.15,
            ((i % 7) - 3) * 0.72,
            Math.sin(angle) * 1.4 - 0.5,
          );
          particleGroup.add(dot);
        }
        scene.add(particleGroup);

        const onPointer = (e: PointerEvent) => {
          const r = host.getBoundingClientRect();
          if (!r.width || !r.height) return;
          pointerX = ((e.clientX - r.left) / r.width - 0.5) * 0.45;
          pointerY = ((e.clientY - r.top) / r.height - 0.5) * 0.35;
        };
        const onResize = () => {
          if (!renderer || !host) return;
          const nw = host.clientWidth || 1280;
          const nh = host.clientHeight || 720;
          renderer.setSize(nw, nh, false);
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
        };

        let visible = true;
        const io = new IntersectionObserver(
          (es) => {
            visible = es[0]?.isIntersecting ?? true;
          },
          { threshold: 0.05 },
        );
        io.observe(host);

        host.addEventListener("pointermove", onPointer, { passive: true });
        window.addEventListener("resize", onResize, { passive: true });

        cleanupFns = [
          () => io.disconnect(),
          () => host.removeEventListener("pointermove", onPointer),
          () => window.removeEventListener("resize", onResize),
          () => {
            outerGeo.dispose();
            outerMat.dispose();
            innerGeo.dispose();
            innerMat.dispose();
            nodeGeo.dispose();
            nodeMat.dispose();
            renderer?.dispose();
          },
        ];

        const t0 = performance.now();
        const tick = () => {
          if (disposed) return;
          raf = requestAnimationFrame(tick);
          if (!visible || !renderer || !scene) return;
          const tSec = (performance.now() - t0) * 0.001;
          outerRing.rotation.z = tSec * 0.14;
          innerRing.rotation.y = -tSec * 0.19;
          particleGroup.rotation.y = tSec * 0.035 + pointerX * 0.3;
          group.rotation.y += (pointerX * 0.45 - group.rotation.y) * 0.05;
          group.rotation.x += (-pointerY * 0.35 - group.rotation.x) * 0.05;
          renderer.render(scene, camera);
        };
        raf = requestAnimationFrame(tick);
      } catch {
        // Fallback gracefully to the pure CSS + HeroVideo atmosphere if WebGL context is unavailable.
      }
    };

    const timer = window.setTimeout(start, 220);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      if (raf) cancelAnimationFrame(raf);
      for (const fn of cleanupFns) fn();
    };
  }, []);

  const preview =
    tab === "hms"
      ? {
          src: "/hms/live-demo-overview.webp",
          mobileSrc: "/site/mobile-dashboard.webp",
          title: t("Medoro HMS Overview"),
          note: t("Real-time ward beds, OPD & e-Rx"),
        }
      : tab === "pharmacy"
        ? {
            src: lang === "hi" ? "/site/dashboard-hi.webp" : "/site/dashboard.webp",
            mobileSrc: "/site/mobile-dashboard.webp",
            title: t("Medoro Pharmacy"),
            note: t("FEFO batches, POS & GST accounts"),
          }
        : {
            src: lang === "hi" ? "/site/dist-dashboard-hi.webp" : "/site/dist-dashboard.webp",
            mobileSrc: "/site/dist-mobile-dashboard.webp",
            title: t("Medoro Distribution"),
            note: t("Wholesale billing, godowns & dispatch"),
          };

  return (
    <section
      ref={heroRef}
      aria-labelledby="hero-title"
      className="site-dark relative overflow-hidden bg-[#07120E] text-white min-[1000px]:min-h-[calc(100svh-65px)] min-[1000px]:flex min-[1000px]:items-center"
    >
      <HeroVideo />
      {/* Atmospheric emerald lighting gradients & orbital WebGL background */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_35%,rgba(16,185,129,.18),transparent_52%),radial-gradient(circle_at_18%_75%,rgba(11,33,25,.75),transparent_58%)]"
      />
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 w-full h-full opacity-75 max-[899px]:hidden" />

      <div className="relative w-full max-w-[1200px] min-[1360px]:max-w-[1320px] mx-auto px-6 max-[640px]:px-4 pt-[clamp(44px,6vw,84px)] pb-[clamp(64px,8vw,108px)] grid grid-cols-1 min-[1024px]:grid-cols-12 gap-x-10 gap-y-12 items-center">
        {/* Left column: Animated Logo reveal, Headline, Description & Primary CTAs */}
        <div className="min-[1024px]:col-span-6 flex flex-col items-start text-left max-[1023px]:items-center max-[1023px]:text-center gap-5">
          <div className="site-up flex flex-wrap items-center max-[1023px]:justify-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#0B2119]/90 border border-[#10B981]/35 pl-1.5 pr-3 py-1 shadow-[0_0_24px_-6px_rgba(16,185,129,.45)]">
              <span className="size-7 rounded-full bg-white/95 flex items-center justify-center p-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- local static brand mark */}
                <img src="/medoro-mark.png" alt="" className="w-full h-full object-contain site-breathe" />
              </span>
              <span className="text-[12.5px] font-semibold tracking-wide text-[#D1FAE5]">MEDORO</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 backdrop-blur border border-white/20 px-3 py-1 text-[13px] font-semibold text-[#8FF0DD]">
              <Flag size={13} aria-hidden />
              {t("Made in India · Medical Software & Healthcare Technology")}
            </span>
          </div>

          <h1 id="hero-title" className="m-0 flex flex-col gap-3 items-start max-[1023px]:items-center">
            <span className="site-up text-[14.5px] font-medium text-[#D3E2DF] [--d:1]">
              {t("Connected software for hospitals, healthcare professionals, pharmacies and patients")}
            </span>
            <span className="site-display site-up block text-[clamp(38px,5vw,66px)] leading-[1.03] [--d:1] [text-shadow:0_4px_28px_rgba(0,0,0,.45)]">
              <span className="block">{t("Powering the Future of")}</span>
              <span className="block text-[#5EEAD4]">{t("Connected Healthcare.")}</span>
            </span>
          </h1>

          <p className="site-up m-0 text-[clamp(16.5px,1.35vw,19px)] leading-[1.6] text-[#E2ECEA] max-w-[600px] [--d:2] [text-shadow:0_1px_12px_rgba(0,0,0,.55)]">
            {t("Medoro develops intelligent healthcare software solutions that connect hospitals, healthcare professionals, pharmacies and patients through advanced technology, integrated systems and intelligent workflow automation.")}
          </p>

          <div className="site-up flex gap-3 flex-wrap justify-start max-[1023px]:justify-center pt-1 [--d:3]">
            <a
              href="#ecosystem"
              className="home-magnetic site-link-arrow inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-[#10B981] text-[#07120E] text-[15.5px] font-bold transition-colors hover:bg-[#34D399] hover:text-[#07120E] shadow-[0_12px_30px_-10px_rgba(16,185,129,.65)]"
            >
              <Compass size={17} aria-hidden />
              {t("Explore MEDORO")}
            </a>
            <a
              href="#products"
              className="home-magnetic inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-white/12 backdrop-blur border border-white/25 text-white text-[15.5px] font-semibold transition-colors hover:bg-white/20 hover:text-white"
            >
              {t("Explore Products")}
              <ArrowRight size={17} aria-hidden />
            </a>
            <a
              href={WA_DEMO}
              className="home-magnetic inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-white text-[#07120E] text-[15.5px] font-semibold transition-colors hover:bg-[#D1FAE5] hover:text-[#07120E]"
            >
              <MessageCircle size={17} aria-hidden className="text-[#0B5E5B]" />
              {t("Book a Demo")}
            </a>
          </div>

          <a
            href="#videos"
            className="site-up [--d:4] inline-flex items-center gap-2 text-[14.5px] font-semibold text-[#D1FAE5] hover:text-white underline underline-offset-4 decoration-[#10B981]/50"
          >
            <PlayCircle size={16} aria-hidden className="text-[#10B981]" />
            {t("Watch product videos")}
          </a>
        </div>

        {/* Right column: Interactive 3D Floating Product Dashboard Mockup + Mobile Preview */}
        <div className="min-[1024px]:col-span-6 relative site-up [--d:2]" data-parallax-depth="0.45">
          <div className="site-3d-card site-dark rounded-2xl border border-[#10B981]/30 bg-[#0B2119]/85 backdrop-blur-md p-3 shadow-[0_32px_70px_-24px_rgba(0,0,0,.85)]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 px-1 border-b border-white/10">
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-[#10B981]" />
                <span className="text-[12px] font-semibold text-[#D1FAE5]">{t("Interactive Live UI")}</span>
                <span className="text-[12px] text-[#9FB5B1] hidden min-[480px]:inline">· {preview.note}</span>
              </div>
              <div className="flex items-center gap-1 bg-black/35 rounded-lg p-0.5 border border-white/10">
                {(
                  [
                    ["hms", Hospital, "HMS"],
                    ["pharmacy", ScanBarcode, "Pharmacy"],
                    ["distribution", Warehouse, "Distribution"],
                  ] as const
                ).map(([k, Icon, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-semibold cursor-pointer transition-colors ${
                      tab === k ? "bg-[#10B981] text-[#07120E]" : "text-[#C3D3D0] hover:text-white"
                    }`}
                  >
                    <Icon size={12} aria-hidden />
                    <span>{t(lbl)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="relative mt-2.5 rounded-xl overflow-hidden border border-white/15 bg-[#07120E] aspect-[16/10]">
              {(
                [
                  ["hms", "/hms/live-demo-overview.webp", t("Medoro HMS Overview")],
                  ["pharmacy", lang === "hi" ? "/site/dashboard-hi.webp" : "/site/dashboard.webp", t("Medoro Pharmacy")],
                  ["distribution", lang === "hi" ? "/site/dist-dashboard-hi.webp" : "/site/dist-dashboard.webp", t("Medoro Distribution")],
                ] as const
              ).map(([k, src, alt]) => (
                <Image
                  key={k}
                  src={src}
                  alt={alt}
                  width={1600}
                  height={1000}
                  priority
                  sizes="(min-width: 1024px) 580px, calc(100vw - 48px)"
                  className={`absolute inset-0 block w-full h-full object-cover object-top transition-opacity duration-300 ${
                    tab === k ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                />
              ))}
            </div>

            <div className="pt-2.5 px-1 min-[640px]:pl-28 flex items-center justify-between gap-3 text-[12px] text-[#B5C7C3]">
              <span className="font-semibold text-white">{preview.title}</span>
              <a href="#product-demo" className="inline-flex items-center gap-1 font-semibold text-[#5EEAD4] hover:text-white">
                {t("Open interactive tour")}
                <ArrowRight size={13} aria-hidden />
              </a>
            </div>
          </div>

          {/* Floating Mobile Device Preview (placed bottom-left to stay clear of the WhatsApp FAB) */}
          <div className="site-bob hidden min-[640px]:block absolute -left-4 -bottom-6 w-[clamp(88px,8vw,112px)] z-10 pointer-events-none">
            <div className="site-phone border border-white/25">
              <div>
                <Image
                  src={preview.mobileSrc}
                  alt={t("Mobile view")}
                  width={480}
                  height={1040}
                  priority
                  sizes="112px"
                  className="block w-full h-auto"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Smooth architectural gradient transition into the white sections below */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-b from-transparent to-[#07120E]/85" />
    </section>
  );
}
