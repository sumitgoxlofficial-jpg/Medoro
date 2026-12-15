"use client";

import React, { Component, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Float, OrbitControls, RoundedBox, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import {
  createAutomationDesktopTexture,
  createPharmaFlowDesktopTexture,
  createPhoneMockTexture,
  type MedoroProductId,
} from "./ui-canvas-textures";

export type DeviceCameraAngle = "perspective" | "front" | "zoom";

class DeviceErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export function useProductTextures(lang: "en" | "hi") {
  const [textures, setTextures] = React.useState<{
    desktop: Partial<Record<MedoroProductId, THREE.Texture>>;
    mobile: Partial<Record<MedoroProductId, THREE.Texture>>;
  }>({ desktop: {}, mobile: {} });

  useEffect(() => {
    let alive = true;
    const loader = new THREE.TextureLoader();

    const loadImg = (url: string) =>
      new Promise<THREE.Texture | null>((resolve) => {
        loader.load(
          url,
          (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 8;
            resolve(tex);
          },
          undefined,
          () => resolve(null),
        );
      });

    const autoDesk = createAutomationDesktopTexture();
    const pfDesk = createPharmaFlowDesktopTexture();
    const autoMob = createPhoneMockTexture("automation");
    const pfMob = createPhoneMockTexture("pharmaflow");

    queueMicrotask(() => {
      if (!alive) return;
      setTextures((prev) => ({
        desktop: { ...prev.desktop, automation: autoDesk, pharmaflow: pfDesk },
        mobile: { ...prev.mobile, automation: autoMob, pharmaflow: pfMob },
      }));
    });

    const urls = {
      hms: "/hms/live-demo-overview.webp",
      pharmacy: lang === "hi" ? "/site/dashboard-hi.webp" : "/site/dashboard.webp",
      distribution: lang === "hi" ? "/site/dist-dashboard-hi.webp" : "/site/dist-dashboard.webp",
      mobStd: "/site/mobile-dashboard.webp",
      mobDist: "/site/dist-mobile-dashboard.webp",
    };

    Promise.all([
      loadImg(urls.hms),
      loadImg(urls.pharmacy),
      loadImg(urls.distribution),
      loadImg(urls.mobStd),
      loadImg(urls.mobDist),
    ]).then(([hmsTex, pharmTex, distTex, mobStdTex, mobDistTex]) => {
      if (!alive) return;
      setTextures({
        desktop: {
          hms: hmsTex ?? autoDesk,
          automation: autoDesk,
          pharmaflow: pfDesk,
          pharmacy: pharmTex ?? autoDesk,
          distribution: distTex ?? pfDesk,
        },
        mobile: {
          hms: mobStdTex ?? autoMob,
          automation: autoMob,
          pharmaflow: pfMob,
          pharmacy: mobStdTex ?? autoMob,
          distribution: mobDistTex ?? pfMob,
        },
      });
    });

    return () => {
      alive = false;
      autoDesk.dispose();
      pfDesk.dispose();
      autoMob.dispose();
      pfMob.dispose();
    };
  }, [lang]);

  return textures;
}

/** Real Sculpted 3D Laptop + Smartphone Rig in WebGL */
export function Devices3DRig({
  productId,
  lang,
  angle,
  pointerRef,
  scrollRef,
  compact = false,
}: {
  productId: MedoroProductId;
  lang: "en" | "hi";
  angle: DeviceCameraAngle;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollRef: React.MutableRefObject<number>;
  compact?: boolean;
}) {
  const textures = useProductTextures(lang);
  const rigRef = useRef<THREE.Group>(null);
  const phoneRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const { camera } = useThree();

  const deskTex = textures.desktop[productId] ?? textures.desktop.automation ?? null;
  const mobTex = textures.mobile[productId] ?? textures.mobile.automation ?? null;

  const targetCam = useMemo(() => {
    if (angle === "zoom") return new THREE.Vector3(0.15, 0.72, compact ? 3.5 : 3.25);
    if (angle === "front") return new THREE.Vector3(0, 0.65, compact ? 4.6 : 4.4);
    return new THREE.Vector3(compact ? -0.45 : -0.85, compact ? 1.15 : 1.25, compact ? 4.75 : 4.65);
  }, [angle, compact]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    camera.position.lerp(targetCam, dt * 3.5);
    camera.lookAt(0, 0.55, 0);

    if (rigRef.current) {
      const baseRotY = angle === "front" ? 0 : angle === "zoom" ? 0.06 : -0.18;
      const scrollTwist = (scrollRef.current - 0.5) * 0.25;
      const aimY = baseRotY + pointerRef.current.x * 0.34 + scrollTwist;
      const aimX = (angle === "front" ? 0.02 : 0.08) - pointerRef.current.y * 0.22;
      rigRef.current.rotation.y = THREE.MathUtils.lerp(rigRef.current.rotation.y, aimY, dt * 4);
      rigRef.current.rotation.x = THREE.MathUtils.lerp(rigRef.current.rotation.x, aimX, dt * 4);
    }

    if (phoneRef.current) {
      phoneRef.current.position.y = 0.62 + Math.sin(t * 1.65) * 0.065;
      phoneRef.current.rotation.y = 0.28 + Math.sin(t * 0.9) * 0.08 + pointerRef.current.x * 0.25;
    }

    if (haloRef.current) {
      haloRef.current.rotation.z = t * 0.18;
    }
  });

  return (
    <group ref={rigRef} position={[0, 0, 0]}>
      <Float speed={1.35} rotationIntensity={0.08} floatIntensity={0.18}>
        {/* Illuminated Ambient Halo Behind Laptop */}
        <mesh ref={haloRef} position={[0, 0.72, -1.2]}>
          <torusGeometry args={[2.15, 0.024, 18, 96]} />
          <meshStandardMaterial color="#10B981" emissive="#10B981" emissiveIntensity={0.85} metalness={0.5} roughness={0.2} />
        </mesh>

        {/* Sculpted Brushed-Titanium 3D Laptop Assembly */}
        <group position={[0.16, 0, 0]}>
          {/* Laptop Base Deck */}
          <RoundedBox args={[3.15, 0.1, 2.08]} radius={0.04} position={[0, 0.05, 0.68]}>
            <meshStandardMaterial color="#1B2A25" metalness={0.82} roughness={0.22} />
          </RoundedBox>
          {/* Recessed Keyboard Area */}
          <mesh position={[0, 0.103, 0.52]}>
            <boxGeometry args={[2.68, 0.01, 1.05]} />
            <meshStandardMaterial color="#0A1411" metalness={0.3} roughness={0.65} />
          </mesh>
          {/* Glass Trackpad */}
          <mesh position={[0, 0.104, 1.32]}>
            <boxGeometry args={[0.92, 0.01, 0.56]} />
            <meshStandardMaterial color="#12241E" metalness={0.65} roughness={0.18} />
          </mesh>
          {/* Emerald Accent Hinge Bar */}
          <mesh position={[0, 0.12, -0.32]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.032, 0.032, 2.6, 16]} />
            <meshStandardMaterial color="#10B981" emissive="#10B981" emissiveIntensity={0.65} metalness={0.7} roughness={0.2} />
          </mesh>

          {/* Hinged 3D Display Lid */}
          <group position={[0, 0.12, -0.32]} rotation={[-0.18, 0, 0]}>
            <RoundedBox args={[3.15, 2.02, 0.065]} radius={0.04} position={[0, 1.01, 0]}>
              <meshStandardMaterial color="#0D1915" metalness={0.85} roughness={0.2} />
            </RoundedBox>
            {/* Actual Emissive UI Screen Plane */}
            <mesh position={[0, 1.01, 0.036]}>
              <planeGeometry args={[2.98, 1.86]} />
              <meshBasicMaterial
                key={deskTex ? deskTex.uuid : "desk-fallback"}
                map={deskTex}
                color={deskTex ? "#FFFFFF" : "#0B2119"}
                toneMapped={false}
              />
            </mesh>
          </group>
        </group>

        {/* Coordinated Sculpted 3D Smartphone */}
        <group ref={phoneRef} position={[-1.72, 0.62, 0.85]} rotation={[0, 0.28, -0.04]}>
          <RoundedBox args={[0.72, 1.48, 0.07]} radius={0.06}>
            <meshStandardMaterial color="#0E1D18" metalness={0.85} roughness={0.18} />
          </RoundedBox>
          {/* Metallic Emerald Bumper Rim */}
          <RoundedBox args={[0.74, 1.5, 0.04]} radius={0.06} position={[0, 0, -0.008]}>
            <meshStandardMaterial color="#10B981" emissive="#059669" emissiveIntensity={0.45} metalness={0.7} roughness={0.2} />
          </RoundedBox>
          {/* Actual Mobile UI Screen */}
          <mesh position={[0, 0, 0.038]}>
            <planeGeometry args={[0.64, 1.38]} />
            <meshBasicMaterial
              key={mobTex ? mobTex.uuid : "mob-fallback"}
              map={mobTex}
              color={mobTex ? "#FFFFFF" : "#0B2119"}
              toneMapped={false}
            />
          </mesh>
        </group>
      </Float>

      <Sparkles count={28} scale={[6, 3.6, 4]} size={2.2} speed={0.28} opacity={0.55} color="#D1FAE5" />
    </group>
  );
}

/** Standalone Interactive 3D Device Canvas for Product Studio (Section 3E) */
export function Device3DShowcase({
  productId,
  lang,
  angle,
  onSelectOrbit,
}: {
  productId: MedoroProductId;
  lang: "en" | "hi";
  angle: DeviceCameraAngle;
  onSelectOrbit?: () => void;
}) {
  const pointerRef = useRef({ x: 0, y: 0 });
  const scrollRef = useRef(0.5);
  const hostRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);

  useEffect(() => {
    const onScroll = () => {
      const el = hostRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const p = 1 - (r.top + r.height * 0.5) / (vh + r.height);
      scrollRef.current = Math.max(0, Math.min(1, p));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const fallback = (
    <div className="h-[380px] rounded-2xl border border-[#10B981]/30 bg-[#0B2119] text-[#D1FAE5] flex items-center justify-center p-6">
      <span>Medoro 3D Device Stage ({productId})</span>
    </div>
  );

  return (
    <div
      ref={hostRef}
      data-testid="product-3d-devices"
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        if (!r.width || !r.height) return;
        pointerRef.current.x = (e.clientX - r.left) / r.width - 0.5;
        pointerRef.current.y = (e.clientY - r.top) / r.height - 0.5;
      }}
      onPointerLeave={() => {
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
      }}
      className="relative h-[360px] sm:h-[430px] w-full rounded-2xl overflow-hidden border border-[#10B981]/25 bg-[radial-gradient(ellipse_80%_75%_at_50%_40%,rgba(16,185,129,0.16),#0B2119_55%,#07120E_100%)]"
    >
      <DeviceErrorBoundary fallback={fallback}>
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [-0.85, 1.25, 4.65], fov: 40 }}
          gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" }}
          className="w-full h-full block"
        >
          <ambientLight intensity={1.0} color="#FFFFFF" />
          <directionalLight position={[6, 8, 6]} intensity={2.1} color="#FFFFFF" />
          <directionalLight position={[-6, 3, 5]} intensity={1.4} color="#10B981" />
          <pointLight position={[0, 3, 2]} intensity={1.5} color="#D1FAE5" />
          <Devices3DRig
            productId={productId}
            lang={lang}
            angle={angle}
            pointerRef={pointerRef}
            scrollRef={scrollRef}
          />
          <OrbitControls
            ref={controlsRef}
            enableZoom={false}
            enablePan={false}
            minPolarAngle={0.65}
            maxPolarAngle={Math.PI / 2 - 0.05}
            onStart={() => onSelectOrbit?.()}
          />
        </Canvas>
      </DeviceErrorBoundary>
    </div>
  );
}
