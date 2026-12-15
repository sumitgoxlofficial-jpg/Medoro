"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, Compass, Flag, Hospital, MessageCircle, Pill, PlayCircle, ScanBarcode, Warehouse,
} from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { WA_DEMO } from "@/components/site/brand";
import {
  AmbientLighting, DottedPatternBackground, FloatingGeometry, HalftonePattern,
} from "./background-engine";
import { Interactive3DPanel, LaptopPresentation, SmartphonePresentation, type ScreenSlide } from "./device-mockups";

type HeroTab = "hms" | "automation" | "pharmaflow" | "pharmacy" | "distribution";

/**
 * Homepage Part 5 — Bright Editorial Ivory Hero:
 * Light ivory (#FCFDFC) surface with fine mint dotted & halftone accents, gentle WebGL emerald
 * orbital rings on desktop, animated MEDORO mark, oversized display + italic serif typography,
 * and coordinated Laptop + Smartphone Medoro UI presentations.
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
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.innerWidth < 1024) return;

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
        camera.position.set(0, 0, 7.6);

        const light = new THREE.AmbientLight(0xffffff, 0.9);
        scene.add(light);
        const rim = new THREE.DirectionalLight(0x10b981, 1.6);
        rim.position.set(4, 3, 5);
        scene.add(rim);

        const group = new THREE.Group();
        group.position.set(2.35, 0.05, -0.4);
        scene.add(group);

        const outerGeo = new THREE.TorusGeometry(2.15, 0.016, 16, 96);
        const outerMat = new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x123c2e,
          emissiveIntensity: 0.2,
          metalness: 0.45,
          roughness: 0.35,
          transparent: true,
          opacity: 0.24,
        });
        const outerRing = new THREE.Mesh(outerGeo, outerMat);
        outerRing.rotation.set(0.9, 0.35, 0);
        group.add(outerRing);

        const particleGroup = new THREE.Group();
        const nodeGeo = new THREE.SphereGeometry(0.028, 8, 8);
        const nodeMat = new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x123c2e,
          emissiveIntensity: 0.25,
          roughness: 0.35,
          metalness: 0.35,
          transparent: true,
          opacity: 0.38,
        });
        for (let i = 0; i < 24; i++) {
          const dot = new THREE.Mesh(nodeGeo, nodeMat);
          const angle = (i / 24) * Math.PI * 2;
          const radius = 2.3 + (i % 4) * 0.55;
          dot.position.set(Math.cos(angle) * radius, ((i % 6) - 2.5) * 0.65, Math.sin(angle) * 1.2 - 0.6);
          particleGroup.add(dot);
        }
        scene.add(particleGroup);

        const onPointer = (e: PointerEvent) => {
          const r = host.getBoundingClientRect();
          if (!r.width || !r.height) return;
          pointerX = ((e.clientX - r.left) / r.width - 0.5) * 0.35;
          pointerY = ((e.clientY - r.top) / r.height - 0.5) * 0.25;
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
          outerRing.rotation.z = tSec * 0.12;
          particleGroup.rotation.y = tSec * 0.03 + pointerX * 0.25;
          group.rotation.y += (pointerX * 0.35 - group.rotation.y) * 0.05;
          group.rotation.x += (-pointerY * 0.25 - group.rotation.x) * 0.05;
          renderer.render(scene, camera);
        };
        raf = requestAnimationFrame(tick);
      } catch {
        // Fallback gracefully to pure CSS dotted/gradient atmosphere
      }
    };

    const timer = window.setTimeout(start, 240);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      if (raf) cancelAnimationFrame(raf);
      for (const fn of cleanupFns) fn();
    };
  }, []);

  const laptopSlides: ScreenSlide[] = [
    { id: "hms", src: "/hms/live-demo-overview.webp", alt: t("Medoro HMS Overview") },
    { id: "automation", src: "/three/reception.webp", alt: t("Medoro Hospital Automation") },
    { id: "pharmaflow", src: "/three/hospital-pharmacy.webp", alt: t("Medoro PharmaFlow") },
    { id: "pharmacy", src: lang === "hi" ? "/site/dashboard-hi.webp" : "/site/dashboard.webp", alt: t("Medoro Pharmacy") },
    { id: "distribution", src: lang === "hi" ? "/site/dist-dashboard-hi.webp" : "/site/dist-dashboard.webp", alt: t("Medoro Distribution") },
  ];

  const phoneSlides: ScreenSlide[] = [
    { id: "hms", src: "/site/mobile-dashboard.webp", alt: t("Mobile view") },
    { id: "automation", src: "/site/mobile-dashboard.webp", alt: t("Mobile view") },
    { id: "pharmaflow", src: "/site/mobile-dashboard.webp", alt: t("Mobile view") },
    { id: "pharmacy", src: "/site/mobile-dashboard.webp", alt: t("Mobile view") },
    { id: "distribution", src: "/site/dist-mobile-dashboard.webp", alt: t("Mobile view") },
  ];

  const meta =
    tab === "hms"
      ? { title: t("Medoro HMS Overview"), note: t("Real-time ward beds, OPD & e-Rx") }
      : tab === "automation"
        ? { title: t("Medoro Hospital Automation"), note: t("WhatsApp booking, queues & report delivery") }
        : tab === "pharmaflow"
          ? { title: t("Medoro PharmaFlow"), note: t("e-Rx to pharmacy verification & pickup queues") }
          : tab === "pharmacy"
            ? { title: t("Medoro Pharmacy"), note: t("FEFO batches, POS & GST accounts") }
            : { title: t("Medoro Distribution"), note: t("Wholesale billing, godowns & dispatch") };

  return (
    <section
      ref={heroRef}
      aria-labelledby="hero-title"
      className="relative overflow-hidden bg-[#FCFDFC] text-[#111827] border-b border-[#E3ECE8] min-[1000px]:min-h-[calc(100svh-65px)] min-[1000px]:flex min-[1000px]:items-center"
    >
      <DottedPatternBackground variant="mint" fade="radial" />
      <HalftonePattern position="top-right" tone="mint" />
      <HalftonePattern position="bottom-left" tone="forest" className="opacity-40" />
      <AmbientLighting variant="ivory" />
      <FloatingGeometry tone="light" />
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 w-full h-full max-[1023px]:hidden" />

      <div className="relative w-full max-w-[1200px] min-[1360px]:max-w-[1320px] mx-auto px-6 max-[640px]:px-4 pt-[clamp(44px,6vw,84px)] pb-[clamp(64px,8vw,108px)] grid grid-cols-1 min-[1024px]:grid-cols-12 gap-x-10 gap-y-12 items-center">
        {/* Left Editorial Typography & CTAs */}
        <div className="min-[1024px]:col-span-6 flex flex-col items-start text-left max-[1023px]:items-center max-[1023px]:text-center gap-5">
          <div className="site-up flex flex-wrap items-center max-[1023px]:justify-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#123C2E] px-2.5 py-1 shadow-xs">
              <span className="size-6 rounded-full bg-white flex items-center justify-center p-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- local static brand mark */}
                <img src="/medoro-mark.png" alt="" className="w-full h-full object-contain site-breathe" />
              </span>
              <span className="text-[12px] font-bold tracking-wider text-[#D1FAE5] pr-1">MEDORO</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F8FAF9] border border-[#CFE2DA] px-3 py-1 text-[13px] font-semibold text-[#123C2E]">
              <Flag size={13} aria-hidden className="text-[#10B981]" />
              {t("Made in India · Medical Software & Healthcare Technology")}
            </span>
          </div>

          <h1 id="hero-title" className="m-0 flex flex-col gap-3 items-start max-[1023px]:items-center">
            <span className="site-up text-[14.5px] font-medium text-[#667085] [--d:1]">
              {t("Connected software for hospitals, healthcare professionals, pharmacies and patients")}
            </span>
            <span className="site-display site-up block text-[clamp(40px,5.2vw,68px)] leading-[1.01] tracking-[-0.02em] text-[#111827] [--d:1]">
              <span className="block">{t("One Technology Ecosystem.")}</span>
              <span className="block">
                <span className="home-editorial-italic text-[#123C2E]">{t("Transforming")}</span>{" "}
                <span className="text-[#10B981]">{t("Healthcare.")}</span>
              </span>
            </span>
          </h1>

          <p className="site-up m-0 text-[clamp(17px,1.4vw,19.5px)] leading-[1.6] text-[#667085] max-w-[560px] [--d:2]">
            {t("Intelligent software. Connected operations. A smarter future for healthcare.")}
          </p>

          <div className="site-up flex gap-3 flex-wrap justify-start max-[1023px]:justify-center pt-1 [--d:3]">
            <a
              href="#ecosystem"
              className="home-magnetic site-link-arrow inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-[#123C2E] text-white text-[15.5px] font-semibold transition-colors hover:bg-[#0B2119] hover:text-white shadow-[0_14px_30px_-14px_rgba(18,60,46,.55)]"
            >
              <Compass size={17} aria-hidden className="text-[#10B981]" />
              {t("Explore MEDORO")}
            </a>
            <a
              href="#product-demo"
              className="home-magnetic inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-[#D1FAE5]/70 border border-[#10B981]/40 text-[#123C2E] text-[15.5px] font-semibold transition-colors hover:bg-[#D1FAE5] hover:text-[#123C2E]"
            >
              {t("Experience Our Products")}
              <ArrowRight size={17} aria-hidden />
            </a>
            <a
              href={WA_DEMO}
              className="home-magnetic inline-flex items-center gap-2 h-12 px-4 rounded-xl border border-[#D4E2DC] bg-white text-[#111827] text-[15px] font-semibold transition-colors hover:border-[#123C2E] hover:text-[#123C2E]"
            >
              <MessageCircle size={16} aria-hidden className="text-[#10B981]" />
              {t("Book a Demo")}
            </a>
          </div>

          <a
            href="#videos"
            className="site-up [--d:4] inline-flex items-center gap-2 text-[14.5px] font-semibold text-[#123C2E] hover:text-[#10B981] underline underline-offset-4 decoration-[#10B981]/45"
          >
            <PlayCircle size={16} aria-hidden className="text-[#10B981]" />
            {t("Watch product videos")}
          </a>
        </div>

        {/* Right Coordinated Laptop + Smartphone Interface Showcase */}
        <div className="min-[1024px]:col-span-6 relative site-up [--d:2]" data-parallax-depth="0.4">
          <Interactive3DPanel className="rounded-3xl border border-[#DCE8E3] bg-white/90 backdrop-blur-md p-4 shadow-[0_32px_70px_-30px_rgba(18,60,46,.22)]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 px-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="size-2.5 rounded-full bg-[#10B981]" />
                <span className="text-[12.5px] font-semibold text-[#123C2E]">{t("Interactive Live UI")}</span>
                <span className="text-[12px] text-[#667085] truncate hidden min-[480px]:inline">· {meta.note}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F8FAF9] border border-[#E2ECE8] p-1">
                {(
                  [
                    ["hms", Hospital, "HMS"],
                    ["automation", MessageCircle, "Automation"],
                    ["pharmaflow", Pill, "PharmaFlow"],
                    ["pharmacy", ScanBarcode, "Pharmacy"],
                    ["distribution", Warehouse, "Distribution"],
                  ] as const
                ).map(([k, Icon, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={tab === k}
                    onClick={() => setTab(k)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer transition-colors ${
                      tab === k ? "bg-[#123C2E] text-white" : "bg-transparent text-[#667085] hover:text-[#111827]"
                    }`}
                  >
                    <Icon size={12} aria-hidden />
                    <span>{t(lbl)}</span>
                  </button>
                ))}
              </div>
            </div>

            <LaptopPresentation
              title={`medoro.in · ${meta.title}`}
              badge={t("Verified UI")}
              slides={laptopSlides}
              activeId={tab}
              priority
              sizes="(min-width: 1024px) 580px, calc(100vw - 48px)"
            />

            <div className="pt-3 px-1 min-[640px]:pl-28 flex items-center justify-between gap-3 text-[12.5px]">
              <span className="font-semibold text-[#111827]">{meta.title}</span>
              <a href="#product-demo" className="inline-flex items-center gap-1 font-semibold text-[#123C2E] hover:text-[#10B981]">
                {t("Open interactive tour")}
                <ArrowRight size={13} aria-hidden />
              </a>
            </div>
          </Interactive3DPanel>

          {/* Coordinated Smartphone Frame */}
          <div className="site-bob hidden min-[640px]:block absolute -left-4 -bottom-6 w-[clamp(86px,8vw,108px)] z-10 pointer-events-none">
            <SmartphonePresentation slides={phoneSlides} activeId={tab} priority />
          </div>
        </div>
      </div>
    </section>
  );
}
