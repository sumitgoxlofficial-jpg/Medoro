"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

export type DepthFocusZone = {
  /** Normalized image coordinates (0..1) */
  x: number;
  y: number;
  /** Radius of foreground protrusion (0.12..0.48) */
  radius?: number;
  /** Peak protrusion weight (0.3..1.0) */
  strength?: number;
};

export interface WebGLDepthStageProps {
  src: string;
  alt: string;
  /** Architectural depth heuristic profile */
  profile?: "exterior" | "corridor" | "equipment" | "room";
  /** Primary hardware / equipment bulge center in UV space */
  focus?: DepthFocusZone;
  /** Optical camera zoom (1.0 = default, 1.08 = hero push-in, 1.18 = hotspot focus) */
  zoom?: number;
  /** Zoom focus target in UV space (0.5, 0.5 default) */
  focusOrigin?: { x: number; y: number };
  /** Pointer tracking amplitude (0..1) */
  parallaxIntensity?: number;
  /** Listen to pointer across entire ancestor window (recommended for full-bleed Hero) */
  globalPointer?: boolean;
  /** Optional priority loading for LCP */
  priority?: boolean;
  className?: string;
  imgClassName?: string;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying float vDepth;
  uniform vec2 uMouse;
  uniform float uDepthAmp;
  uniform vec2 uFocusPoint;
  uniform float uFocusRadius;
  uniform float uFocusStrength;
  uniform float uProfile; // 0=exterior, 1=corridor, 2=equipment, 3=room

  float computeSpatialDepth(vec2 uv) {
    // Base floor-to-ceiling / vanishing perspective gradient
    float floorNear = smoothstep(0.95, 0.25, uv.y) * 0.35;
    float edgeCenter = 1.0 - smoothstep(0.0, 0.85, length(uv - vec2(0.5, 0.48)));

    float profileDepth = edgeCenter * 0.45 + (1.0 - uv.y) * 0.28;
    if (uProfile < 0.5) {
      // Exterior: building foreground crisp slant + receding sky
      profileDepth = smoothstep(0.18, 0.85, 1.0 - uv.y) * 0.55 + (1.0 - abs(uv.x - 0.55)) * 0.25;
    } else if (uProfile < 1.5) {
      // Corridor: deep receding center + proud side walls & foreground floor
      float radial = length((uv - vec2(0.5, 0.46)) * vec2(1.1, 0.95));
      profileDepth = smoothstep(0.05, 0.72, radial) * 0.72 + floorNear * 0.35;
    } else if (uProfile < 2.5) {
      // Equipment / MRI / CT gantry: strong cylindrical / volumetric bulge at focal coordinate
      float d = length((uv - uFocusPoint) * vec2(1.15, 1.0));
      float gantry = exp(- (d * d) / max(0.02, uFocusRadius * uFocusRadius)) * uFocusStrength;
      profileDepth = gantry + floorNear * 0.28;
    } else {
      // Surgical room / interior bay: layered central table/lights + surround frame
      float d = length((uv - uFocusPoint) * vec2(1.05, 1.15));
      float centerObj = exp(- (d * d) / max(0.025, uFocusRadius * uFocusRadius)) * uFocusStrength;
      profileDepth = centerObj * 0.8 + edgeCenter * 0.25;
    }
    return clamp(profileDepth, 0.0, 1.0);
  }

  void main() {
    vUv = uv;
    float d = computeSpatialDepth(uv);
    vDepth = d;
    vec3 pos = position;
    // Physically push foreground hospital architecture / MRI equipment along +Z
    pos.z += d * uDepthAmp * 0.36;
    // Slight dynamic camera micro-rotation via vertex shear for deep crisp perspective
    pos.x += uMouse.x * d * 0.04;
    pos.y -= uMouse.y * d * 0.03;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying float vDepth;
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform float uMix;
  uniform vec2 uMouse;
  uniform vec2 uResolution;
  uniform vec2 uTexSizeA;
  uniform vec2 uTexSizeB;
  uniform float uZoom;
  uniform vec2 uFocusOrigin;
  uniform float uTime;
  uniform float uDepthAmp;
  uniform vec2 uFocusPoint;
  uniform float uFocusRadius;
  uniform float uFocusStrength;
  uniform float uProfile;

  // Compute object-fit: cover UV mapping without distortion
  vec2 coverUv(vec2 uv, vec2 res, vec2 texRes) {
    vec2 s = res;
    vec2 i = max(texRes, vec2(1.0));
    float rs = s.x / max(s.y, 1.0);
    float ri = i.x / max(i.y, 1.0);
    vec2 newUv = uv;
    if (rs > ri) {
      float scale = ri / rs;
      newUv.y = (uv.y - 0.5) * scale + 0.5;
    } else {
      float scale = rs / ri;
      newUv.x = (uv.x - 0.5) * scale + 0.5;
    }
    return newUv;
  }

  void main() {
    // Base zoom focused around target hotspot + gentle edge overscan so parallax never clips black
    float effZoom = max(1.05, uZoom);
    vec2 zoomedUv = (vUv - uFocusOrigin) / effZoom + uFocusOrigin;

    // Sample structural luminance contrast to reinforce physical relief near gantry/architecture edges
    vec2 baseUvA = coverUv(zoomedUv, uResolution, uTexSizeA);
    vec2 baseUvB = coverUv(zoomedUv, uResolution, uTexSizeB);

    vec3 colRawA = texture2D(uTexA, clamp(baseUvA, 0.002, 0.998)).rgb;
    vec3 colRawB = texture2D(uTexB, clamp(baseUvB, 0.002, 0.998)).rgb;
    float luma = mix(
      dot(colRawA, vec3(0.299, 0.587, 0.114)),
      dot(colRawB, vec3(0.299, 0.587, 0.114)),
      uMix
    );

    // Combine macroscopic spatial depth + subtle optical surface elevation
    float localDepth = clamp(vDepth * 0.78 + luma * 0.22, 0.0, 1.0);

    // Multi-plane parallax shift controlled smoothly by pointer coordinates
    vec2 parallaxOffset = (localDepth - 0.42) * uMouse * (0.028 * uDepthAmp);
    vec2 uvA = coverUv(zoomedUv - parallaxOffset, uResolution, uTexSizeA);
    vec2 uvB = coverUv(zoomedUv - parallaxOffset, uResolution, uTexSizeB);

    vec3 texA = texture2D(uTexA, clamp(uvA, 0.002, 0.998)).rgb;
    vec3 texB = texture2D(uTexB, clamp(uvB, 0.002, 0.998)).rgb;
    vec3 color = mix(texA, texB, smoothstep(0.0, 1.0, uMix));

    // Dynamic architectural optical specular sweep following pointer + breathing ambient glow
    vec2 lightCenter = vec2(0.5 + uMouse.x * 0.34, 0.44 - uMouse.y * 0.26);
    float lightDist = length((vUv - lightCenter) * vec2(1.0, 1.25));
    float specular = exp(-lightDist * lightDist * 4.5) * smoothstep(0.35, 0.95, luma) * 0.095;

    // Subtle cool-emerald optical lens reflection along MRI gantry / surgical steel highlights
    vec3 opticalTint = vec3(0.86, 0.98, 0.94);
    color += opticalTint * specular;

    // Restrained peripheral depth vignette to enhance architectural stage focus
    float edgeVignette = smoothstep(0.95, 0.35, length(vUv - 0.5) * 1.15);
    color *= mix(0.88, 1.03, edgeVignette);

    gl_FragColor = vec4(color, 1.0);
  }
`;

const PROFILE_ID: Record<NonNullable<WebGLDepthStageProps["profile"]>, number> = {
  exterior: 0,
  corridor: 1,
  equipment: 2,
  room: 3,
};

/**
 * Photorealistic Three.js 2.5D Depth-Displacement & Mouse-Orbit Stage:
 * Renders real hospital, MRI, surgical theatre, and pharmacy photography inside a true
 * PerspectiveCamera + subdivided 3D displacement mesh with specular light sweep and
 * depth-layered optical motes, seamless texture crossfading, and zero primitive shapes.
 */
export function WebGLDepthStage({
  src,
  alt,
  profile = "equipment",
  focus = { x: 0.55, y: 0.48, radius: 0.34, strength: 0.85 },
  zoom = 1.0,
  focusOrigin = { x: 0.5, y: 0.5 },
  parallaxIntensity = 1.0,
  globalPointer = false,
  priority = false,
  className = "",
  imgClassName = "",
}: WebGLDepthStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const [webglReady, setWebglReady] = useState(false);
  const [webglSupported, setWebglSupported] = useState(true);

  const propsRef = useRef({
    profile,
    focus,
    zoom,
    focusOrigin,
    parallaxIntensity,
  });
  const targetSrcRef = useRef(src);
  const updateSrcCallbackRef = useRef<((nextSrc: string) => void) | null>(null);

  useEffect(() => {
    propsRef.current = { profile, focus, zoom, focusOrigin, parallaxIntensity };
    targetSrcRef.current = src;
    updateSrcCallbackRef.current?.(src);
  }, [profile, focus, zoom, focusOrigin, parallaxIntensity, src]);

  useEffect(() => {
    const root = containerRef.current;
    const host = canvasHostRef.current;
    if (!root || !host) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    let disposed = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.PerspectiveCamera | null = null;
    let material: THREE.ShaderMaterial | null = null;
    let planeGeo: THREE.PlaneGeometry | null = null;
    let particleGeo: THREE.BufferGeometry | null = null;
    let particleMat: THREE.PointsMaterial | null = null;
    const texCache = new Map<string, THREE.Texture>();
    const loader = new THREE.TextureLoader();

    let isVisible = true;
    let activeTexA: THREE.Texture | null = null;
    let activeTexB: THREE.Texture | null = null;
    let mixValue = 0;
    let mixing = false;

    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    let currentZoom = propsRef.current.zoom;
    const currentOrigin = {
      x: propsRef.current.focusOrigin.x,
      y: propsRef.current.focusOrigin.y,
    };

    const loadTex = (url: string): Promise<THREE.Texture> => {
      const existing = texCache.get(url);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve, reject) => {
        loader.load(
          url,
          (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            texCache.set(url, tex);
            resolve(tex);
          },
          undefined,
          reject,
        );
      });
    };

    const init = async () => {
      try {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("webgl2", {
          alpha: true, antialias: true, powerPreference: "high-performance",
        });
        if (!context) return;
        renderer = new THREE.WebGLRenderer({
          canvas,
          context,
          antialias: true,
          powerPreference: "high-performance",
          alpha: true,
        });
      } catch {
        if (!disposed) setWebglSupported(false);
        return;
      }
      if (disposed) {
        renderer.dispose();
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      const w = Math.max(host.clientWidth, 320);
      const h = Math.max(host.clientHeight, 200);
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      host.innerHTML = "";
      host.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 20);
      camera.position.set(0, 0, 3.12);

      // Build aspect-matched subdivided mesh so PerspectiveCamera frustum stays completely filled
      planeGeo = new THREE.PlaneGeometry(4.0, 2.25, 96, 54);
      const initTex = await loadTex(targetSrcRef.current).catch(() => null);
      if (disposed || !initTex) return;

      activeTexA = initTex;
      activeTexB = initTex;
      const texImg = initTex.image as { width?: number; height?: number } | undefined;
      const tw = texImg?.width ?? 1600;
      const th = texImg?.height ?? 900;

      material = new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms: {
          uTexA: { value: activeTexA },
          uTexB: { value: activeTexB },
          uMix: { value: 0 },
          uMouse: { value: new THREE.Vector2(0, 0) },
          uResolution: { value: new THREE.Vector2(w, h) },
          uTexSizeA: { value: new THREE.Vector2(tw, th) },
          uTexSizeB: { value: new THREE.Vector2(tw, th) },
          uZoom: { value: currentZoom },
          uFocusOrigin: { value: new THREE.Vector2(currentOrigin.x, currentOrigin.y) },
          uTime: { value: 0 },
          uDepthAmp: { value: 1.0 },
          uFocusPoint: {
            value: new THREE.Vector2(
              propsRef.current.focus.x,
              1 - propsRef.current.focus.y,
            ),
          },
          uFocusRadius: { value: propsRef.current.focus.radius ?? 0.34 },
          uFocusStrength: { value: propsRef.current.focus.strength ?? 0.85 },
          uProfile: { value: PROFILE_ID[propsRef.current.profile] },
        },
      });

      const mesh = new THREE.Mesh(planeGeo, material);
      const syncPlaneScale = (vw: number, vh: number) => {
        if (!camera) return;
        const dist = camera.position.z;
        const vFov = (camera.fov * Math.PI) / 180;
        const planeHeight = 2 * Math.tan(vFov / 2) * dist * 1.12;
        const planeWidth = planeHeight * (vw / Math.max(vh, 1));
        mesh.scale.set(planeWidth / 4.0, planeHeight / 2.25, 1);
      };
      syncPlaneScale(w, h);
      scene.add(mesh);

      // Subtle atmospheric 3D airborne motes (sparse, calm optical glint)
      const count = 28;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 4.2;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 2.4;
        positions[i * 3 + 2] = 0.25 + Math.random() * 0.85;
      }
      particleGeo = new THREE.BufferGeometry();
      particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      particleMat = new THREE.PointsMaterial({
        color: 0xdcf5ed,
        size: 0.018,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });
      const points = new THREE.Points(particleGeo, particleMat);
      scene.add(points);

      updateSrcCallbackRef.current = (nextSrc: string) => {
        void loadTex(nextSrc).then((nextTex) => {
          if (disposed || !material) return;
          if (nextTex === activeTexA && !mixing) return;
          if (mixing && activeTexB) {
            activeTexA = activeTexB;
            material.uniforms.uTexA.value = activeTexA;
            material.uniforms.uTexSizeA.value.copy(material.uniforms.uTexSizeB.value);
          }
          activeTexB = nextTex;
          const img = nextTex.image as { width?: number; height?: number } | undefined;
          material.uniforms.uTexB.value = nextTex;
          material.uniforms.uTexSizeB.value.set(img?.width ?? 1600, img?.height ?? 900);
          mixValue = 0;
          mixing = true;
        });
      };

      const onResize = () => {
        if (!renderer || !camera || !material || !host) return;
        const rw = Math.max(host.clientWidth, 320);
        const rh = Math.max(host.clientHeight, 200);
        renderer.setSize(rw, rh, false);
        camera.aspect = rw / rh;
        camera.updateProjectionMatrix();
        material.uniforms.uResolution.value.set(rw, rh);
        syncPlaneScale(rw, rh);
      };

      const resizeObs = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
      resizeObs?.observe(host);

      const clock = new THREE.Clock();
      setWebglReady(true);

      const renderLoop = () => {
        if (disposed) return;
        rafId = window.requestAnimationFrame(renderLoop);
        if (!isVisible || !renderer || !scene || !camera || !material) return;

        const dt = Math.min(clock.getDelta(), 0.05);
        const elapsed = clock.elapsedTime;
        const p = propsRef.current;

        // Ambient breathing micro-drift even when mouse is idle so real motion stays continuous
        const idleX = Math.sin(elapsed * 0.38) * 0.14;
        const idleY = Math.cos(elapsed * 0.29) * 0.1;

        const goalX = (pointerTarget.x + idleX) * p.parallaxIntensity;
        const goalY = (pointerTarget.y + idleY) * p.parallaxIntensity;
        pointerSmooth.x += (goalX - pointerSmooth.x) * Math.min(1, dt * 5.2);
        pointerSmooth.y += (goalY - pointerSmooth.y) * Math.min(1, dt * 5.2);

        currentZoom += (p.zoom - currentZoom) * Math.min(1, dt * 4.5);
        currentOrigin.x += (p.focusOrigin.x - currentOrigin.x) * Math.min(1, dt * 4.5);
        currentOrigin.y += (p.focusOrigin.y - currentOrigin.y) * Math.min(1, dt * 4.5);

        if (mixing) {
          mixValue = Math.min(1, mixValue + dt * 1.9);
          material.uniforms.uMix.value = mixValue;
          if (mixValue >= 1 && activeTexB) {
            activeTexA = activeTexB;
            material.uniforms.uTexA.value = activeTexA;
            material.uniforms.uTexSizeA.value.copy(material.uniforms.uTexSizeB.value);
            material.uniforms.uMix.value = 0;
            mixing = false;
          }
        }

        // True 3D perspective camera orbit driven directly by mouse coordinates
        camera.position.x = pointerSmooth.x * 0.14;
        camera.position.y = -pointerSmooth.y * 0.09;
        camera.lookAt(pointerSmooth.x * 0.04, -pointerSmooth.y * 0.03, 0);

        // Gentle drift on depth particles
        points.rotation.y = pointerSmooth.x * 0.04 + Math.sin(elapsed * 0.2) * 0.015;
        points.position.y = Math.sin(elapsed * 0.35) * 0.04;

        material.uniforms.uMouse.value.set(pointerSmooth.x, pointerSmooth.y);
        material.uniforms.uZoom.value = currentZoom;
        material.uniforms.uFocusOrigin.value.set(currentOrigin.x, 1 - currentOrigin.y);
        material.uniforms.uTime.value = elapsed;
        material.uniforms.uDepthAmp.value = p.parallaxIntensity;
        material.uniforms.uProfile.value = PROFILE_ID[p.profile];
        material.uniforms.uFocusPoint.value.set(p.focus.x, 1 - p.focus.y);
        material.uniforms.uFocusRadius.value = p.focus.radius ?? 0.34;
        material.uniforms.uFocusStrength.value = p.focus.strength ?? 0.85;

        renderer.render(scene, camera);
      };

      rafId = window.requestAnimationFrame(renderLoop);

      return () => {
        resizeObs?.disconnect();
      };
    };

    const pointerListenerTarget: HTMLElement | Window = globalPointer ? window : root;
    const onPointerMove = (e: Event) => {
      const pe = e as PointerEvent;
      const r = root.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = ((pe.clientX - r.left) / r.width - 0.5) * 2;
      const ny = ((pe.clientY - r.top) / r.height - 0.5) * 2;
      pointerTarget.x = Math.max(-1, Math.min(1, nx));
      pointerTarget.y = Math.max(-1, Math.min(1, ny));
    };
    const onPointerLeave = () => {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    };

    pointerListenerTarget.addEventListener("pointermove", onPointerMove, { passive: true });
    if (!globalPointer) {
      root.addEventListener("pointerleave", onPointerLeave, { passive: true });
    }

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
      },
      { rootMargin: "220px 0px" },
    );
    io.observe(root);

    let extraCleanup: (() => void) | undefined;
    void init().then((fn) => {
      extraCleanup = fn;
    });

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      io.disconnect();
      pointerListenerTarget.removeEventListener("pointermove", onPointerMove);
      if (!globalPointer) root.removeEventListener("pointerleave", onPointerLeave);
      extraCleanup?.();
      planeGeo?.dispose();
      material?.dispose();
      particleGeo?.dispose();
      particleMat?.dispose();
      texCache.forEach((tex) => tex.dispose());
      texCache.clear();
      renderer?.dispose();
    };
  }, [globalPointer]);

  const fallbackImgStyle = useMemo(
    () => ({
      transformOrigin: `${focusOrigin.x * 100}% ${focusOrigin.y * 100}%`,
      transform: `scale(${zoom})`,
    }),
    [focusOrigin.x, focusOrigin.y, zoom],
  );

  return (
    <div ref={containerRef} className={`relative overflow-hidden ${className}`}>
      {/* Immediate LCP / reduced-motion photorealistic hospital layer */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        fetchPriority={priority ? "high" : "auto"}
        style={fallbackImgStyle}
        className={`absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out ${imgClassName}`}
      />
      {/* Live Three.js WebGL 3D depth-displacement + perspective orbit canvas */}
      {webglSupported && (
        <div
          ref={canvasHostRef}
          aria-hidden="true"
          className={`absolute inset-0 w-full h-full transition-opacity duration-500 ${
            webglReady ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}
