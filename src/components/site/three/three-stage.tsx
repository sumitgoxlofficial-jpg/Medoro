"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Eye, Maximize2, Minimize2, Pause, Play, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import type * as ThreeTypes from "three";
import { useT } from "@/lib/i18n-client";
import type { SceneAnimHandles } from "./medical-models";

type THREE = typeof ThreeTypes;

export interface CameraHotspot {
  id: string;
  label: string;
  tag: string;
  title: string;
  description: string;
  camPos: [number, number, number];
  lookAt: [number, number, number];
  pinPos: [number, number, number];
}

export interface ThreeStageProps {
  /** Builder callback executed once when the WebGL viewport enters near the screen. */
  buildScene: (THREE: THREE, scene: ThreeTypes.Scene) => SceneAnimHandles;
  hotspots: CameraHotspot[];
  activeId: string;
  onSelect: (id: string) => void;
  /** Optional scroll progress (0..1) that blends continuously between hotspots when auto-scroll is active. */
  scrollProgress?: number | null;
  spokenCaption?: string | null;
  isSpeaking?: boolean;
  fallbackImage?: string;
  fallbackAlt?: string;
  heightClass?: string;
  ariaLabel: string;
}

type PinCoord = { id: string; x: number; y: number; visible: boolean };

/**
 * Reusable PBR Three.js Stage:
 * - Lazy-loaded via IntersectionObserver + dynamic `import("three")` (zero SSR/LCP impact)
 * - `RoomEnvironment` PMREM studio reflections + `ACESFilmicToneMapping` + soft shadow mapping
 * - Damped camera transitions between hotspots or scroll timeline + interactive pointer orbit/zoom
 * - Automatic mobile resolution scaling, offscreen loop pause, reduced-motion compliance, and full GPU disposal.
 */
export function ThreeStage({
  buildScene,
  hotspots,
  activeId,
  onSelect,
  scrollProgress = null,
  spokenCaption = null,
  isSpeaking = false,
  fallbackImage = "/hms/live-demo-overview.webp",
  fallbackAlt = "Medoro 3D product environment preview",
  heightClass = "h-[360px] min-[640px]:h-[450px] min-[1024px]:h-[510px]",
  ariaLabel,
}: ThreeStageProps) {
  const t = useT();
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [ready, setReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [manualPause, setManualPause] = useState<boolean | null>(null);
  const [zoomMul, setZoomMul] = useState(1);
  const [pins, setPins] = useState<PinCoord[]>([]);

  const prefersReduced = useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
  const paused = manualPause ?? prefersReduced;

  const activeIdRef = useRef(activeId);
  const scrollProgressRef = useRef(scrollProgress);
  const pausedRef = useRef(paused);
  const zoomRef = useRef(zoomMul);
  const orbitOffsetRef = useRef({ yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0, dragging: false, lastX: 0, lastY: 0 });
  const hotspotsRef = useRef(hotspots);
  const buildSceneRef = useRef(buildScene);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    scrollProgressRef.current = scrollProgress;
  }, [scrollProgress]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    zoomRef.current = zoomMul;
  }, [zoomMul]);

  useEffect(() => {
    hotspotsRef.current = hotspots;
  }, [hotspots]);

  useEffect(() => {
    buildSceneRef.current = buildScene;
  }, [buildScene]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    let disposed = false;
    let renderer: ThreeTypes.WebGLRenderer | null = null;
    let sceneRef: ThreeTypes.Scene | null = null;
    let ro: ResizeObserver | null = null;
    let rafId = 0;
    let inView = false;
    let initialized = false;

    const cleanupGPU = () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro?.disconnect();
      if (sceneRef) {
        sceneRef.traverse((obj) => {
          const maybeMesh = obj as unknown as Partial<ThreeTypes.Mesh>;
          if (maybeMesh.geometry) maybeMesh.geometry.dispose();
          if (maybeMesh.material) {
            const mats = Array.isArray(maybeMesh.material) ? maybeMesh.material : [maybeMesh.material];
            for (const m of mats) {
              const sm = m as unknown as Partial<ThreeTypes.MeshStandardMaterial>;
              sm.map?.dispose();
              sm.emissiveMap?.dispose();
              m.dispose();
            }
          }
        });
      }
      renderer?.dispose();
    };

    const startEngine = async () => {
      if (initialized || disposed) return;
      initialized = true;
      try {
        const THREE = await import("three");
        if (disposed) return;

        const isMobile = window.innerWidth < 768;
        renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: !isMobile,
          powerPreference: "high-performance",
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color("#102927");
        scene.fog = new THREE.Fog("#102927", 24, 58);
        sceneRef = scene;

        const hemi = new THREE.HemisphereLight("#FFFFFF", "#79918C", 0.5);
        scene.add(hemi);

        const keyLight = new THREE.DirectionalLight("#FFF8EC", 0.9);
        keyLight.position.set(10, 12, 9);
        scene.add(keyLight);

        const handles = buildSceneRef.current(THREE, scene);

        const firstSpot = hotspotsRef.current[0];
        const camera = new THREE.PerspectiveCamera(42, (host.clientWidth || 800) / (host.clientHeight || 480), 0.1, 90);
        const curPos = new THREE.Vector3(...(firstSpot?.camPos ?? [0, 1.85, 4.15]));
        const curLook = new THREE.Vector3(...(firstSpot?.lookAt ?? [0, 1.82, 0.0]));
        camera.position.copy(curPos);
        camera.lookAt(curLook);

        const tmpPos = new THREE.Vector3();
        const tmpLook = new THREE.Vector3();
        const pinVec = new THREE.Vector3();

        const syncSize = () => {
          if (!renderer || !host) return;
          const w = host.clientWidth || 640;
          const h = host.clientHeight || 420;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        syncSize();

        ro = new ResizeObserver(syncSize);
        ro.observe(host);

        if (handles.readyPromises?.length) {
          Promise.race([
            Promise.all(handles.readyPromises),
            new Promise<void>((resolve) => setTimeout(resolve, 25000)),
          ]).then(() => {
            if (!disposed) setReady(true);
          });
        } else {
          setReady(true);
        }

        let lastTime = performance.now();
        let simTime = 0;
        let frameCount = 0;

        const animate = (now: number) => {
          if (disposed) return;
          rafId = requestAnimationFrame(animate);
          if (!inView && frameCount > 2) return;

          const camDt = Math.min(0.25, Math.max(0.016, (now - lastTime) / 1000));
          const dt = Math.min(0.05, camDt);
          lastTime = now;
          frameCount++;

          if (!pausedRef.current) {
            simTime += dt;
            // Subtle optical telemetry motion synced inside real photorealistic bays
            if (handles.scannerRing) {
              const s = 0.96 + Math.sin(simTime * 1.8) * 0.05;
              handles.scannerRing.scale.set(s, s, 1);
            }
            if (handles.laserBeam) {
              handles.laserBeam.position.y = 2.08 + Math.sin(simTime * 1.6) * 0.24;
            }
            if (handles.labSweep) {
              handles.labSweep.position.x = -1.18 + Math.sin(simTime * 1.9) * 0.28;
            }
            if (handles.pharmacyLaser) {
              const s = 0.75 + Math.abs(Math.sin(simTime * 3.4)) * 0.45;
              handles.pharmacyLaser.scale.set(s, 1, 1);
            }
            if (handles.conveyorGlows) {
              handles.conveyorGlows.forEach((gGlow, idx) => {
                const phase = (simTime * 0.55 + idx * 0.33) % 1;
                gGlow.position.x = 0.35 + phase * 1.95;
                gGlow.position.y = 0.92 - phase * 0.24;
              });
            }
          }

          // Camera target calculation (Scroll timeline vs Selected Hotspot)
          const spots = hotspotsRef.current;
          const sp = scrollProgressRef.current;
          if (sp !== null && sp !== undefined && spots.length > 1) {
            const clamped = Math.max(0, Math.min(1, sp));
            const exactIdx = clamped * (spots.length - 1);
            const i0 = Math.floor(exactIdx);
            const i1 = Math.min(spots.length - 1, i0 + 1);
            const frac = exactIdx - i0;
            const s0 = spots[i0];
            const s1 = spots[i1];
            tmpPos.set(...s0.camPos).lerp(new THREE.Vector3(...s1.camPos), frac);
            tmpLook.set(...s0.lookAt).lerp(new THREE.Vector3(...s1.lookAt), frac);
          } else {
            const target = spots.find((s) => s.id === activeIdRef.current) ?? spots[0];
            if (target) {
              tmpPos.set(...target.camPos);
              tmpLook.set(...target.lookAt);
            }
          }

          // Apply interactive pointer orbit yaw/pitch + smooth architectural auto-motion dolly/pan + zoom multiplier
          const orb = orbitOffsetRef.current;
          orb.yaw += (orb.targetYaw - orb.yaw) * 0.1;
          orb.pitch += (orb.targetPitch - orb.pitch) * 0.1;

          const activeMotion = !pausedRef.current && !orb.dragging;
          const amp = sp === null ? 0.22 : 0.08;
          const breatheX = activeMotion ? Math.sin(simTime * 0.46) * amp : 0;
          const breatheY = activeMotion ? Math.cos(simTime * 0.36) * 0.055 : 0;
          const dollyBreath = activeMotion && sp === null ? 1 - Math.sin(simTime * 0.34) * 0.055 : 1;

          const dx = tmpPos.x - tmpLook.x;
          const dy = tmpPos.y - tmpLook.y;
          const dz = tmpPos.z - tmpLook.z;
          const zFactor = 1 / zoomRef.current;
          const cosY = Math.cos(orb.yaw);
          const sinY = Math.sin(orb.yaw);
          const rotX = (dx * cosY - dz * sinY) * zFactor + breatheX;
          const rotZ = (dx * sinY + dz * cosY) * zFactor * dollyBreath;
          const rotY = Math.max(-0.45, Math.min(0.65, dy * zFactor + orb.pitch * 1.35 + breatheY));

          const finalCam = new THREE.Vector3(tmpLook.x + rotX, Math.max(0.65, tmpLook.y + rotY), tmpLook.z + rotZ);
          const damp = pausedRef.current && !orb.dragging ? 0.85 : 1 - Math.exp(-7.5 * camDt);
          curPos.lerp(finalCam, damp);
          curLook.lerp(tmpLook, damp);

          camera.position.copy(curPos);
          camera.lookAt(curLook);
          camera.updateMatrixWorld(true);

          renderer?.render(scene, camera);

          // Update projected HTML 3D hotspot coordinates cleanly at 20Hz to keep React tree calm
          if (frameCount % 3 === 1) {
            const narrow = host.clientWidth < 520;
            const padX = narrow ? 20 : 14;
            const minDx = narrow ? 32 : 22;
            const maxPins = narrow ? 2 : 3;
            const raw = spots.map((s) => {
              pinVec.set(...s.pinPos).project(camera);
              const inFrustum =
                pinVec.z > -1 &&
                pinVec.z < 1 &&
                Math.abs(pinVec.x) <= (narrow ? 0.78 : 0.88) &&
                Math.abs(pinVec.y) <= 0.80;
              const x = Math.max(padX, Math.min(100 - padX, (pinVec.x * 0.5 + 0.5) * 100));
              const y = Math.max(16, Math.min(82, (-pinVec.y * 0.5 + 0.5) * 100));
              return { id: s.id, x, y, depth: pinVec.z, inFrustum, active: s.id === activeIdRef.current };
            });

            const prioritized = [...raw].sort((a, b) => {
              if (a.active !== b.active) return a.active ? -1 : 1;
              return a.depth - b.depth;
            });

            const kept = new Map<string, boolean>();
            const placed: Array<{ x: number; y: number }> = [];
            for (const c of prioritized) {
              if (!c.inFrustum) {
                kept.set(c.id, false);
                continue;
              }
              if (c.active) {
                placed.push({ x: c.x, y: c.y });
                kept.set(c.id, true);
                continue;
              }
              const collides = placed.some((p) => Math.abs(p.x - c.x) < minDx && Math.abs(p.y - c.y) < 12);
              if (!collides && placed.length < maxPins) {
                placed.push({ x: c.x, y: c.y });
                kept.set(c.id, true);
              } else {
                kept.set(c.id, false);
              }
            }

            setPins(
              raw.map((r) => ({
                id: r.id,
                x: r.x,
                y: r.y,
                visible: kept.get(r.id) ?? false,
              })),
            );
          }
        };

        rafId = requestAnimationFrame(animate);
      } catch {
        setWebglFailed(true);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries[0]?.isIntersecting ?? false;
        inView = hit;
        if (hit && !initialized) void startEngine();
      },
      { rootMargin: "500px 0px" },
    );
    io.observe(host);

    return () => {
      disposed = true;
      io.disconnect();
      cleanupGPU();
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const o = orbitOffsetRef.current;
    o.dragging = true;
    o.lastX = e.clientX;
    o.lastY = e.clientY;
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const o = orbitOffsetRef.current;
    if (!o.dragging) return;
    const dx = e.clientX - o.lastX;
    const dy = e.clientY - o.lastY;
    o.lastX = e.clientX;
    o.lastY = e.clientY;
    o.targetYaw = Math.max(-0.26, Math.min(0.26, o.targetYaw - dx * 0.0038));
    o.targetPitch = Math.max(-0.11, Math.min(0.13, o.targetPitch + dy * 0.0035));
  };
  const onPointerUp = () => {
    orbitOffsetRef.current.dragging = false;
  };
  const resetView = () => {
    orbitOffsetRef.current.targetYaw = 0;
    orbitOffsetRef.current.targetPitch = 0;
    setZoomMul(1);
  };

  return (
    <div
      ref={hostRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-[var(--s-line)] bg-[#EBF1F0] shadow-[0_24px_60px_-24px_rgba(11,94,91,.3)] select-none cursor-grab active:cursor-grabbing`}
      aria-label={ariaLabel}
    >
      {/* Fallback / initial poster while WebGL initializes */}
      {(!ready || webglFailed) && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#E7F2F0]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fallbackImage} alt={fallbackAlt} className="h-full w-full object-cover opacity-90" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#081C1B]/70 via-transparent to-transparent flex items-end p-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/95 px-3.5 py-1.5 text-[13px] font-semibold text-[var(--s-ink)] shadow">
              <Eye size={15} aria-hidden className="text-[var(--s-brand)]" />
              {webglFailed ? t("Interactive product overview") : t("Initializing 3D environment…")}
            </span>
          </div>
        </div>
      )}

      <canvas ref={canvasRef} data-ready={ready && !webglFailed ? "1" : "0"} className="w-full h-full block" />

      {/* Projected 3D Hotspot Pins */}
      {ready && !webglFailed && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {pins.map((p) => {
            if (!p.visible) return null;
            const spot = hotspots.find((h) => h.id === p.id);
            if (!spot) return null;
            const active = p.id === activeId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(p.id);
                }}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold transition-all duration-200 cursor-pointer shadow-md border ${
                  active
                    ? "bg-[var(--s-brand)] text-white border-white scale-110 z-20"
                    : "bg-white/92 text-[var(--s-ink)] border-[#B7DCD7] hover:border-[var(--s-brand)] hover:scale-105 z-10"
                }`}
              >
                <span className={`size-2 rounded-full ${active ? "bg-[#5EEAD4]" : "bg-[var(--s-brand)]"}`} />
                <span className="whitespace-nowrap">{t(spot.label)}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Compact Top-Right 3D Camera Controls */}
      {ready && !webglFailed && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute right-3 top-3 z-30 flex items-center gap-1 rounded-xl bg-white/90 backdrop-blur border border-[var(--s-line)] p-1 shadow-sm"
        >
          <button
            type="button"
            onClick={() => setManualPause(!paused)}
            title={paused ? t("Resume 3D motion") : t("Pause 3D motion")}
            aria-label={paused ? t("Resume 3D motion") : t("Pause 3D motion")}
            className="size-8 rounded-lg flex items-center justify-center text-[var(--s-ink)] hover:bg-[var(--s-soft)] cursor-pointer"
          >
            {paused ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />}
          </button>
          <button
            type="button"
            onClick={() => setZoomMul((z) => Math.min(1.65, Number((z + 0.15).toFixed(2))))}
            title={t("Zoom in")}
            aria-label={t("Zoom in")}
            className="size-8 rounded-lg flex items-center justify-center text-[var(--s-ink)] hover:bg-[var(--s-soft)] cursor-pointer"
          >
            <ZoomIn size={15} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setZoomMul((z) => Math.max(0.95, Number((z - 0.15).toFixed(2))))}
            title={t("Zoom out")}
            aria-label={t("Zoom out")}
            className="size-8 rounded-lg flex items-center justify-center text-[var(--s-ink)] hover:bg-[var(--s-soft)] cursor-pointer"
          >
            <ZoomOut size={15} aria-hidden />
          </button>
          <button
            type="button"
            onClick={resetView}
            title={t("Reset 3D camera")}
            aria-label={t("Reset 3D camera")}
            className="size-8 rounded-lg flex items-center justify-center text-[var(--s-ink)] hover:bg-[var(--s-soft)] cursor-pointer"
          >
            <RotateCcw size={15} aria-hidden />
          </button>
        </div>
      )}

      {/* Bottom Gesture Hint & Optional Live Voice Subtitle */}
      {ready && !webglFailed && (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-wrap items-end justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#081C1B]/80 backdrop-blur px-2.5 py-1 text-[11.5px] font-medium text-[#E2ECEA] border border-white/15">
            {zoomMul > 1.05 ? <Maximize2 size={12} aria-hidden /> : <Minimize2 size={12} aria-hidden />}
            {t("Drag to orbit · Click hotspots to inspect departments")}
          </span>
          {spokenCaption ? (
            <div className="max-w-[460px] rounded-xl bg-[#071D1B]/88 backdrop-blur px-3 py-2 text-[12px] leading-[1.4] text-white border border-[#2DD4BF]/30 shadow-lg flex items-center gap-2">
              <span className={`size-2 rounded-full flex-none ${isSpeaking ? "bg-[#5EEAD4] animate-pulse" : "bg-[#9FB5B1]"}`} />
              <span className="line-clamp-2">{spokenCaption}</span>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
