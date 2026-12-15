"use client";

import React, { Component, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { Devices3DRig } from "./device-3d-showcase";
import type { MedoroProductId } from "./ui-canvas-textures";

export type HeroStageTab = MedoroProductId;

const TAB_INDEX: Record<HeroStageTab, number> = {
  hms: 0,
  automation: 1,
  pharmaflow: 2,
  pharmacy: 3,
  distribution: 4,
};

class CanvasErrorBoundary extends Component<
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

function HeroOrbitalCore({
  activeTab,
  pointerRef,
}: {
  activeTab: HeroStageTab;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const clusterRef = useRef<THREE.Group>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);
  const midRingRef = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const satellitesRef = useRef<THREE.Group>(null);

  const activeIdx = TAB_INDEX[activeTab];

  const satelliteCoords = useMemo(() => {
    return [0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2;
      return {
        pos: [Math.cos(a) * 1.45, Math.sin(a * 2) * 0.34, Math.sin(a) * 1.45] as [number, number, number],
        idx: i,
      };
    });
  }, []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    if (clusterRef.current) {
      const targetRotY = pointerRef.current.x * 0.4 + activeIdx * 0.52;
      const targetRotX = -pointerRef.current.y * 0.25 + 0.14;
      clusterRef.current.rotation.y = THREE.MathUtils.lerp(clusterRef.current.rotation.y, targetRotY, dt * 3.5);
      clusterRef.current.rotation.x = THREE.MathUtils.lerp(clusterRef.current.rotation.x, targetRotX, dt * 3.5);
    }

    if (outerRingRef.current) {
      outerRingRef.current.rotation.z = t * 0.28;
      outerRingRef.current.rotation.x = 0.72 + Math.sin(t * 0.45) * 0.1;
    }
    if (midRingRef.current) {
      midRingRef.current.rotation.z = -t * 0.38;
      midRingRef.current.rotation.y = 0.55;
    }
    if (coreRef.current) {
      coreRef.current.rotation.y = t * 0.5;
      const s = 1 + Math.sin(t * 2.2) * 0.05;
      coreRef.current.scale.setScalar(s);
    }
    if (satellitesRef.current) {
      satellitesRef.current.rotation.y = t * 0.32;
    }
  });

  return (
    <group ref={clusterRef} position={[1.85, 1.55, -1.65]} scale={0.78}>
      <Float speed={1.8} rotationIntensity={0.18} floatIntensity={0.3}>
        <mesh ref={outerRingRef}>
          <torusGeometry args={[1.45, 0.036, 24, 96]} />
          <meshStandardMaterial color="#10B981" emissive="#10B981" emissiveIntensity={0.85} metalness={0.7} roughness={0.2} />
        </mesh>
        <mesh ref={midRingRef}>
          <torusGeometry args={[1.15, 0.024, 20, 84]} />
          <meshStandardMaterial color="#D1FAE5" emissive="#10B981" emissiveIntensity={0.65} metalness={0.5} roughness={0.2} />
        </mesh>
        <mesh ref={coreRef}>
          <icosahedronGeometry args={[0.56, 1]} />
          <meshStandardMaterial
            color="#34D399"
            emissive="#10B981"
            emissiveIntensity={0.85}
            metalness={0.45}
            roughness={0.18}
          />
        </mesh>
        <group ref={satellitesRef}>
          {satelliteCoords.map(({ pos, idx }) => {
            const sel = idx === activeIdx;
            return (
              <mesh key={idx} position={pos} scale={sel ? 1.5 : 1}>
                <sphereGeometry args={[0.085, 16, 16]} />
                <meshStandardMaterial
                  color={sel ? "#FFFFFF" : "#6EE7B7"}
                  emissive="#10B981"
                  emissiveIntensity={sel ? 1.5 : 0.6}
                />
              </mesh>
            );
          })}
        </group>
      </Float>
    </group>
  );
}

/**
 * Hero Interactive 3D Stage (Section 3A):
 * Combines sculpted Floating 3D Laptop & 3D Smartphone showing real live Medoro UIs
 * with the floating Medoro Orbital Healthcare Core, volumetric emerald lighting,
 * mouse parallax, and scroll-reactive perspective.
 */
export function Hero3DCanvas({
  activeTab,
  lang = "en",
  className = "",
}: {
  activeTab: HeroStageTab;
  lang?: "en" | "hi";
  className?: string;
}) {
  const pointerRef = useRef({ x: 0, y: 0 });
  const scrollRef = useRef(0.5);

  useEffect(() => {
    const onScroll = () => {
      const p = Math.max(0, Math.min(1, window.scrollY / Math.max(1, window.innerHeight)));
      scrollRef.current = 0.5 + p * 0.8;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const fallbackHalo = (
    <div aria-hidden className="w-full h-full flex items-center justify-center">
      <div className="size-56 rounded-full border border-[#10B981]/50 bg-[radial-gradient(circle,rgba(16,185,129,0.28)_0%,transparent_72%)]" />
    </div>
  );

  return (
    <div
      data-testid="hero-3d-stage"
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
      className={`relative w-full h-full ${className}`}
    >
      <CanvasErrorBoundary fallback={fallbackHalo}>
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [-0.4, 1.05, 4.45], fov: 40 }}
          gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" }}
          style={{ width: "100%", height: "100%", display: "block" }}
        >
          <ambientLight intensity={1.35} color="#FFFFFF" />
          <directionalLight position={[6, 8, 6]} intensity={2.4} color="#FFFFFF" />
          <directionalLight position={[-5, 2, 5]} intensity={1.7} color="#10B981" />
          <pointLight position={[2, 3, 2]} intensity={2.1} color="#D1FAE5" />
          <HeroOrbitalCore activeTab={activeTab} pointerRef={pointerRef} />
          <group position={[0, -0.4, 0]} scale={0.96}>
            <Devices3DRig
              productId={activeTab}
              lang={lang}
              angle="perspective"
              pointerRef={pointerRef}
              scrollRef={scrollRef}
              compact
            />
          </group>
          <Sparkles count={36} scale={[6.5, 4.5, 4]} size={2.4} speed={0.35} opacity={0.65} color="#10B981" />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
