"use client";

import React, { Component, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform float uTime;
  uniform float uScroll;
  uniform vec2 uMouse;
  uniform vec2 uResolution;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
    vec2 uv = vUv;
    vec2 p = (uv - 0.5) * aspect;

    // Scroll-evolving domain warp
    float t = uTime * 0.14 + uScroll * 2.6;
    vec2 q = vec2(fbm(p * 1.45 + vec2(t * 0.6, -t * 0.35)), fbm(p * 1.45 + vec2(-t * 0.4, t * 0.5)));
    float n = fbm(p * 2.1 + 1.4 * q + uScroll * 0.9);

    // Mouse-responsive volumetric cursor emerald aura
    vec2 mousePos = (uMouse - 0.5) * aspect;
    float mDist = length(p - mousePos);
    float mouseGlow = exp(-mDist * 3.1) * 0.28;

    // Subtle precision coordinate grid lines
    vec2 gridUv = fract((p + vec2(0.0, uScroll * 0.5)) * 8.0);
    float gridLine = smoothstep(0.975, 1.0, max(gridUv.x, gridUv.y)) * 0.035;

    // MEDORO color palette interpolation: #07120E -> #0B2119 -> #10B981 -> #D1FAE5
    vec3 colObsidian = vec3(0.027, 0.071, 0.055); // #07120E
    vec3 colDeepGreen = vec3(0.043, 0.129, 0.098); // #0B2119
    vec3 colEmerald = vec3(0.063, 0.725, 0.506); // #10B981
    vec3 colMint = vec3(0.820, 0.980, 0.898); // #D1FAE5

    vec3 col = mix(colObsidian, colDeepGreen, smoothstep(0.18, 0.78, n));
    float ribbon = smoothstep(0.56, 0.88, n + sin(p.x * 2.2 + uScroll * 5.0 + t) * 0.12);
    col = mix(col, colEmerald * 0.48, ribbon * 0.52);
    col += colEmerald * mouseGlow;
    col += colMint * (mouseGlow * 0.22 + gridLine);

    // Soft radial vignette for contrast & editorial typography legibility
    float vig = 1.0 - smoothstep(0.45, 1.25, length(p));
    col *= mix(0.62, 1.0, vig);

    gl_FragColor = vec4(col, 1.0);
  }
`;

class ShaderErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          aria-hidden
          className="fixed inset-0 -z-10 bg-[radial-gradient(ellipse_75%_65%_at_50%_20%,rgba(16,185,129,0.16),#0B2119_50%,#07120E_100%)]"
        />
      );
    }
    return this.props.children;
  }
}

function ShaderBackdropMesh({
  scrollRef,
  mouseRef,
}: {
  scrollRef: React.MutableRefObject<number>;
  mouseRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      uResolution: { value: new THREE.Vector2(1440, 900) },
    }),
    [],
  );

  const particleGeo = useMemo(() => {
    const count = 160;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Deterministic golden-angle spread so SSR/hydration stays clean
      const theta = i * 2.39996323;
      const r = Math.sqrt((i + 0.5) / count) * 9.5;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = (((i * 37) % 100) / 100 - 0.5) * 12;
      positions[i * 3 + 2] = -1.5 - ((i * 19) % 40) * 0.1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  useEffect(() => () => particleGeo.dispose(), [particleGeo]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = state.clock.elapsedTime;
      matRef.current.uniforms.uScroll.value = THREE.MathUtils.lerp(
        matRef.current.uniforms.uScroll.value,
        scrollRef.current,
        dt * 5,
      );
      matRef.current.uniforms.uMouse.value.x = THREE.MathUtils.lerp(
        matRef.current.uniforms.uMouse.value.x,
        mouseRef.current.x,
        dt * 4,
      );
      matRef.current.uniforms.uMouse.value.y = THREE.MathUtils.lerp(
        matRef.current.uniforms.uMouse.value.y,
        1 - mouseRef.current.y,
        dt * 4,
      );
      matRef.current.uniforms.uResolution.value.set(state.size.width, state.size.height);
    }
    if (particlesRef.current) {
      particlesRef.current.rotation.y = state.clock.elapsedTime * 0.025 + scrollRef.current * 0.9;
      particlesRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.18) * 0.35 + scrollRef.current * 1.4;
    }
  });

  return (
    <>
      <mesh frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          ref={matRef}
          vertexShader={VERTEX_SHADER}
          fragmentShader={FRAGMENT_SHADER}
          uniforms={uniforms}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>
      <points ref={particlesRef} geometry={particleGeo}>
        <pointsMaterial
          color="#6EE7B7"
          size={0.055}
          sizeAttenuation
          transparent
          opacity={0.55}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </>
  );
}

/**
 * Persistent Full-Viewport WebGL + GLSL Shader Background (Section 3B):
 * Evolves continuously with time, pointer coordinates, and page scroll progress.
 */
export function PersistentShaderBackground() {
  const scrollRef = useRef(0);
  const mouseRef = useRef({ x: 0.5, y: 0.5 });

  useEffect(() => {
    const onScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollRef.current = Math.max(0, Math.min(1, window.scrollY / max));
    };
    const onMove = (e: PointerEvent) => {
      mouseRef.current.x = e.clientX / Math.max(1, window.innerWidth);
      mouseRef.current.y = e.clientY / Math.max(1, window.innerHeight);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div
      data-testid="persistent-glsl-bg"
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0"
    >
      <ShaderErrorBoundary>
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0, 5], fov: 45 }}
          gl={{ antialias: false, powerPreference: "high-performance" }}
          className="w-full h-full block"
        >
          <ShaderBackdropMesh scrollRef={scrollRef} mouseRef={mouseRef} />
        </Canvas>
      </ShaderErrorBoundary>
    </div>
  );
}
