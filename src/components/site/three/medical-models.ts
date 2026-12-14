import type * as ThreeTypes from "three";

type THREE = typeof ThreeTypes;

export interface SceneAnimHandles {
  readyPromises?: Promise<void>[];
  scannerRing?: ThreeTypes.Mesh;
  laserBeam?: ThreeTypes.Mesh;
  labSweep?: ThreeTypes.Mesh;
  pharmacyLaser?: ThreeTypes.Mesh;
  conveyorGlows?: ThreeTypes.Mesh[];
  mriTable?: ThreeTypes.Group;
  centrifugeRotor?: ThreeTypes.Mesh;
  conveyorBoxes?: ThreeTypes.Mesh[];
}

export type BaySceneKind =
  | "reception"
  | "consultation"
  | "lab"
  | "mri"
  | "hospital-pharmacy"
  | "retail-pharmacy"
  | "distribution";

const BAY_URLS: Record<BaySceneKind, string> = {
  reception: "/three/reception.webp",
  consultation: "/three/consultation.webp",
  lab: "/three/lab.webp",
  mri: "/three/mri.webp",
  "hospital-pharmacy": "/three/hospital-pharmacy.webp",
  "retail-pharmacy": "/three/retail-pharmacy.webp",
  distribution: "/three/distribution.webp",
};

/** Shared architectural ambient PBR studio materials (zero blocky props). */
export function createSharedPBR(THREE: THREE) {
  return {
    floor: new THREE.MeshStandardMaterial({
      color: "#1B3331",
      roughness: 0.26,
      metalness: 0.22,
    }),
    coveTrim: new THREE.MeshStandardMaterial({
      color: "#102927",
      roughness: 0.72,
      metalness: 0.1,
    }),
  };
}

export type SharedPBR = ReturnType<typeof createSharedPBR>;

/** Computes gentle spatial depth displacement from room perspective + contrast once loaded. */
function applySpatialDepthRelief(
  geo: ThreeTypes.PlaneGeometry,
  img: HTMLImageElement,
  segsX: number,
  segsY: number,
  curveDepth = 0.44,
  reliefScale = 0.22,
) {
  try {
    const gw = segsX + 1;
    const gh = segsY + 1;
    const off = document.createElement("canvas");
    off.width = gw;
    off.height = gh;
    const ctx = off.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, gw, gh);
    const data = ctx.getImageData(0, 0, gw, gh).data;
    const pos = geo.attributes.position;

    for (let j = 0; j < gh; j++) {
      const vNorm = j / segsY;
      const yCentered = 1 - vNorm * 2;
      for (let i = 0; i < gw; i++) {
        const uNorm = i / segsX;
        const xCentered = uNorm * 2 - 1;
        const idx = j * gw + i;
        const p4 = idx * 4;
        const lum = (0.299 * data[p4] + 0.587 * data[p4 + 1] + 0.114 * data[p4 + 2]) / 255;
        const rightLum =
          i < segsX ? (0.299 * data[p4 + 4] + 0.587 * data[p4 + 5] + 0.114 * data[p4 + 6]) / 255 : lum;
        const edge = Math.min(1, Math.abs(lum - rightLum) * 2.0);

        const wrap = curveDepth * (xCentered * xCentered) + 0.08 * (yCentered * yCentered);
        const lowerForeground = Math.max(0, 0.45 - yCentered * 0.45) * 0.34;
        const z = wrap + (lowerForeground + edge * 0.18 + (1 - lum) * 0.14) * reliefScale;
        pos.setZ(idx, z);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  } catch {
    // Graceful no-op if canvas readback is unavailable
  }
}

/**
 * Grounded architectural plane beneath bays for smooth transition continuity.
 * Offset slightly below `y=0` to guarantee zero Z-fighting against curved room meshes.
 */
export function buildHospitalShell(THREE: THREE, mats: SharedPBR, width = 62, depth = 12, xCenter = 21) {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(xCenter, -0.02, depth * 0.2);
  group.add(floor);
  return group;
}

/**
 * Renders a photorealistic 16:9 architectural hospital / pharmacy / warehouse room
 * mapped onto a curved 3D depth-displaced spatial cyclorama with optical telemetry pulses.
 * Material stays dark-teal until the WebP texture decodes so no un-textured white flash renders.
 */
export function buildPhotorealBay(
  THREE: THREE,
  _mats: SharedPBR,
  anim: SceneAnimHandles,
  kind: BaySceneKind,
  xOffset = 0,
  zOffset = 0,
) {
  const g = new THREE.Group();
  g.position.set(xOffset, 0, zOffset);

  const bayW = 7.6;
  const bayH = 4.275; // exact 16:9 matching BAY_STEP = 7.6 for seamless corridor transitions
  const segsX = 36;
  const segsY = 22;

  const geo = new THREE.PlaneGeometry(bayW, bayH, segsX, segsY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i) / (bayW * 0.5);
    const py = pos.getY(i) / (bayH * 0.5);
    pos.setZ(i, 0.44 * (px * px) + 0.08 * (py * py));
  }
  pos.needsUpdate = true;

  // Bind 2x2 teal placeholder map on frame 0 so shader UV + map sampler compile immediately
  const phCanvas = document.createElement("canvas");
  phCanvas.width = 2;
  phCanvas.height = 2;
  const phCtx = phCanvas.getContext("2d");
  if (phCtx) {
    phCtx.fillStyle = "#153836";
    phCtx.fillRect(0, 0, 2, 2);
  }
  const phTex = new THREE.CanvasTexture(phCanvas);
  phTex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshBasicMaterial({
    color: "#FFFFFF",
    map: phTex,
    toneMapped: false,
  });

  const loader = new THREE.TextureLoader();
  const readyPromise = new Promise<void>((resolve) => {
    loader.load(
      BAY_URLS[kind],
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.anisotropy = 4;
        mat.map = tex;
        mat.needsUpdate = true;
        if (tex.image instanceof HTMLImageElement) {
          applySpatialDepthRelief(geo, tex.image, segsX, segsY);
        }
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      },
      undefined,
      () => resolve(),
    );
  });
  // Only block initial ready overlay on the first bay at x=0 (so Bay 1 renders without delay)
  if (!anim.readyPromises) anim.readyPromises = [];
  if (xOffset === 0) anim.readyPromises.push(readyPromise);

  const dome = new THREE.Mesh(geo, mat);
  dome.position.set(0, bayH * 0.5, 0);
  g.add(dome);

  // Subtle optical live-operation telemetry directly over real equipment (zero boxes/halos)
  if (kind === "mri") {
    const laser = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.008),
      new THREE.MeshBasicMaterial({
        color: "#2DD4BF",
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    laser.position.set(0.68, 2.12, 0.36);
    laser.rotation.y = -0.22;
    g.add(laser);
    anim.laserBeam = laser;
  }

  if (kind === "lab") {
    const sampleSweep = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.014),
      new THREE.MeshBasicMaterial({
        color: "#34D399",
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    sampleSweep.position.set(-1.18, 1.75, 0.36);
    g.add(sampleSweep);
    anim.labSweep = sampleSweep;
  }

  if (kind === "retail-pharmacy") {
    const scanLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.012),
      new THREE.MeshBasicMaterial({
        color: "#FB7185",
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    scanLine.position.set(0.74, 1.54, 0.4);
    scanLine.rotation.z = -0.18;
    g.add(scanLine);
    anim.pharmacyLaser = scanLine;
  }

  if (kind === "distribution") {
    const glows: ThreeTypes.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(0.38, 0.02),
        new THREE.MeshBasicMaterial({
          color: "#2DD4BF",
          transparent: true,
          opacity: 0.58,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      strip.position.set(0.6 + i * 0.72, 0.88, 0.44);
      strip.rotation.z = -0.22;
      g.add(strip);
      glows.push(strip);
    }
    anim.conveyorGlows = glows;
  }

  return g;
}

export function buildReceptionDesk(THREE: THREE, mats: SharedPBR, xOffset = 0, zOffset = 0, anim: SceneAnimHandles = {}) {
  return buildPhotorealBay(THREE, mats, anim, "reception", xOffset, zOffset);
}

export function buildConsultationSuite(THREE: THREE, mats: SharedPBR, xOffset = 0, zOffset = 0, anim: SceneAnimHandles = {}) {
  return buildPhotorealBay(THREE, mats, anim, "consultation", xOffset, zOffset);
}

export function buildDiagnosticLabBench(THREE: THREE, mats: SharedPBR, anim: SceneAnimHandles, xOffset = 0, zOffset = 0) {
  return buildPhotorealBay(THREE, mats, anim, "lab", xOffset, zOffset);
}

export function buildMriImagingRoom(THREE: THREE, mats: SharedPBR, anim: SceneAnimHandles, xOffset = 0, zOffset = 0) {
  return buildPhotorealBay(THREE, mats, anim, "mri", xOffset, zOffset);
}

export function buildHospitalPharmacyBay(THREE: THREE, mats: SharedPBR, xOffset = 0, zOffset = 0, anim: SceneAnimHandles = {}) {
  return buildPhotorealBay(THREE, mats, anim, "hospital-pharmacy", xOffset, zOffset);
}

export function buildRetailChemistStation(THREE: THREE, mats: SharedPBR, anim: SceneAnimHandles, xOffset = 0, zOffset = 0) {
  return buildPhotorealBay(THREE, mats, anim, "retail-pharmacy", xOffset, zOffset);
}

export function buildDistributionWarehouseBay(
  THREE: THREE,
  mats: SharedPBR,
  anim: SceneAnimHandles,
  xOffset = 0,
  zOffset = 0,
) {
  return buildPhotorealBay(THREE, mats, anim, "distribution", xOffset, zOffset);
}
