/**
 * Minimal strictly-typed ambient declarations for `three` (0.170.0) and `RoomEnvironment`
 * so `tsc` and Next.js builds remain lockfile-invariant without external `@types/three`.
 */
declare module "three/examples/jsm/environments/RoomEnvironment.js" {
  import type * as THREE from "three";
  export class RoomEnvironment extends THREE.Scene {
    constructor(renderer?: THREE.WebGLRenderer);
    dispose(): void;
  }
}

declare module "three" {
  export const ACESFilmicToneMapping: number;
  export const PCFSoftShadowMap: number;
  export const SRGBColorSpace: string;
  export const DoubleSide: number;
  export const BackSide: number;
  export const FrontSide: number;
  export const RepeatWrapping: number;
  export const ClampToEdgeWrapping: number;
  export const AdditiveBlending: number;

  export class Vector2 {
    x: number;
    y: number;
    constructor(x?: number, y?: number);
    set(x: number, y: number): this;
  }

  export class Vector3 {
    x: number;
    y: number;
    z: number;
    constructor(x?: number, y?: number, z?: number);
    set(x: number, y: number, z: number): this;
    copy(v: Vector3): this;
    lerp(v: Vector3, alpha: number): this;
    clone(): Vector3;
    project(camera: Camera): this;
  }

  export class Color {
    constructor(color?: string | number);
    set(color: string | number): this;
  }

  export class Fog {
    constructor(color: string | number, near?: number, far?: number);
  }

  export interface Disposable {
    dispose(): void;
  }

  export class Object3D {
    position: Vector3;
    rotation: { x: number; y: number; z: number; set(x: number, y: number, z: number): void };
    scale: Vector3;
    name: string;
    visible: boolean;
    castShadow: boolean;
    receiveShadow: boolean;
    children: Object3D[];
    userData: Record<string, unknown>;
    add(...objects: Object3D[]): this;
    remove(...objects: Object3D[]): this;
    traverse(cb: (obj: Object3D) => void): void;
  }

  export class Scene extends Object3D {
    background: Color | Texture | null;
    environment: Texture | null;
    fog: Fog | null;
  }

  export class Group extends Object3D {}

  export class Camera extends Object3D {
    lookAt(x: number | Vector3, y?: number, z?: number): void;
    updateMatrixWorld(force?: boolean): void;
  }

  export class PerspectiveCamera extends Camera {
    fov: number;
    aspect: number;
    near: number;
    far: number;
    constructor(fov?: number, aspect?: number, near?: number, far?: number);
    updateProjectionMatrix(): void;
  }

  export class BufferAttribute {
    count: number;
    needsUpdate: boolean;
    getX(index: number): number;
    getY(index: number): number;
    getZ(index: number): number;
    setZ(index: number, z: number): this;
  }

  export class BufferGeometry implements Disposable {
    attributes: Record<string, BufferAttribute>;
    computeVertexNormals(): void;
    dispose(): void;
  }
  export class BoxGeometry extends BufferGeometry {
    constructor(width?: number, height?: number, depth?: number, wSeg?: number, hSeg?: number, dSeg?: number);
  }
  export class CylinderGeometry extends BufferGeometry {
    constructor(rt?: number, rb?: number, h?: number, rSeg?: number, hSeg?: number, openEnded?: boolean, thetaStart?: number, thetaLen?: number);
  }
  export class TorusGeometry extends BufferGeometry {
    constructor(radius?: number, tube?: number, rSeg?: number, tSeg?: number, arc?: number);
  }
  export class SphereGeometry extends BufferGeometry {
    constructor(radius?: number, wSeg?: number, hSeg?: number);
  }
  export class PlaneGeometry extends BufferGeometry {
    constructor(width?: number, height?: number, wSeg?: number, hSeg?: number);
  }
  export class RingGeometry extends BufferGeometry {
    constructor(inner?: number, outer?: number, thetaSeg?: number);
  }

  export class Texture implements Disposable {
    colorSpace: string;
    wrapS: number;
    wrapT: number;
    repeat: Vector2;
    anisotropy: number;
    image: HTMLImageElement | HTMLCanvasElement | undefined;
    needsUpdate: boolean;
    dispose(): void;
  }

  export class CanvasTexture extends Texture {
    constructor(canvas: HTMLCanvasElement);
  }

  export class TextureLoader {
    load(
      url: string,
      onLoad?: (texture: Texture) => void,
      onProgress?: () => void,
      onError?: (err: unknown) => void,
    ): Texture;
  }

  export class Material implements Disposable {
    dispose(): void;
  }

  export interface MeshStandardMaterialParameters {
    color?: string | number;
    roughness?: number;
    metalness?: number;
    map?: Texture | null;
    roughnessMap?: Texture | null;
    bumpMap?: Texture | null;
    bumpScale?: number;
    emissive?: string | number;
    emissiveMap?: Texture | null;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: number;
  }

  export class MeshStandardMaterial extends Material {
    color: Color;
    emissive: Color;
    emissiveIntensity: number;
    map: Texture | null;
    emissiveMap: Texture | null;
    needsUpdate: boolean;
    constructor(params?: MeshStandardMaterialParameters);
  }

  export interface MeshPhysicalMaterialParameters extends MeshStandardMaterialParameters {
    clearcoat?: number;
    clearcoatRoughness?: number;
    transmission?: number;
    ior?: number;
    thickness?: number;
    reflectivity?: number;
  }

  export class MeshPhysicalMaterial extends MeshStandardMaterial {
    constructor(params?: MeshPhysicalMaterialParameters);
  }

  export class MeshBasicMaterial extends Material {
    map: Texture | null;
    opacity: number;
    needsUpdate: boolean;
    constructor(params?: {
      color?: string | number;
      map?: Texture | null;
      transparent?: boolean;
      opacity?: number;
      side?: number;
      blending?: number;
      depthWrite?: boolean;
      toneMapped?: boolean;
    });
  }

  export class Mesh extends Object3D {
    geometry: BufferGeometry;
    material: Material | Material[];
    constructor(geometry?: BufferGeometry, material?: Material | Material[]);
  }

  export class Light extends Object3D {
    intensity: number;
    shadow: {
      mapSize: Vector2;
      bias: number;
      camera: { near: number; far: number; left: number; right: number; top: number; bottom: number };
    };
  }
  export class AmbientLight extends Light {
    constructor(color?: string | number, intensity?: number);
  }
  export class HemisphereLight extends Light {
    constructor(sky?: string | number, ground?: string | number, intensity?: number);
  }
  export class DirectionalLight extends Light {
    target: Object3D;
    constructor(color?: string | number, intensity?: number);
  }
  export class PointLight extends Light {
    constructor(color?: string | number, intensity?: number, distance?: number, decay?: number);
  }

  export interface WebGLRenderTarget extends Disposable {
    texture: Texture;
  }

  export class PMREMGenerator implements Disposable {
    constructor(renderer: WebGLRenderer);
    fromScene(scene: Scene, sigma?: number): WebGLRenderTarget;
    compileEquirectangularShader(): void;
    dispose(): void;
  }

  export class WebGLRenderer implements Disposable {
    domElement: HTMLCanvasElement;
    shadowMap: { enabled: boolean; type: number };
    toneMapping: number;
    toneMappingExposure: number;
    outputColorSpace: string;
    constructor(params?: { canvas?: HTMLCanvasElement; antialias?: boolean; alpha?: boolean; powerPreference?: "default" | "high-performance" | "low-power" });
    setPixelRatio(value: number): void;
    setSize(width: number, height: number, updateStyle?: boolean): void;
    render(scene: Scene, camera: Camera): void;
    dispose(): void;
  }
}
