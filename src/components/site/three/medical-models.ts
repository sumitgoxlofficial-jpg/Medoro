import type * as ThreeTypes from "three";
import {
  createMedicineCartonTexture,
  createOakTexture,
  createScreenDisplayTexture,
  createTerrazzoTextures,
  loadLocalProductScreen,
} from "./pbr-materials";

type THREE = typeof ThreeTypes;

export interface SceneAnimHandles {
  mriTable?: ThreeTypes.Group;
  scannerRing?: ThreeTypes.Mesh;
  centrifugeRotor?: ThreeTypes.Mesh;
  conveyorBoxes?: ThreeTypes.Mesh[];
  laserBeam?: ThreeTypes.Mesh;
}

/** Shared clinical PBR materials with proper disposal via traverse(). */
export function createSharedPBR(THREE: THREE) {
  const terrazzo = createTerrazzoTextures(THREE, 12, 5);
  const oakTex = createOakTexture(THREE);

  return {
    floor: new THREE.MeshStandardMaterial({
      map: terrazzo.map,
      roughnessMap: terrazzo.roughnessMap,
      roughness: 0.34,
      metalness: 0.06,
    }),
    wall: new THREE.MeshStandardMaterial({
      color: "#E4ECEA",
      roughness: 0.84,
      metalness: 0.02,
    }),
    wallAccent: new THREE.MeshStandardMaterial({
      color: "#153836",
      roughness: 0.68,
      metalness: 0.08,
    }),
    corian: new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      roughness: 0.28,
      metalness: 0.04,
    }),
    oak: new THREE.MeshStandardMaterial({
      map: oakTex,
      roughness: 0.62,
      metalness: 0.02,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: "#CFD9D7",
      roughness: 0.26,
      metalness: 0.86,
    }),
    darkChassis: new THREE.MeshStandardMaterial({
      color: "#1B2624",
      roughness: 0.42,
      metalness: 0.35,
    }),
    emerald: new THREE.MeshStandardMaterial({
      color: "#0B5E5B",
      roughness: 0.36,
      metalness: 0.14,
    }),
    linen: new THREE.MeshStandardMaterial({
      color: "#E4EEEC",
      roughness: 0.88,
      metalness: 0.0,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: "#D9F0EC",
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    }),
    warmLed: new THREE.MeshStandardMaterial({
      color: "#FFF7E6",
      emissive: "#FFE7B8",
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
    tealGlow: new THREE.MeshStandardMaterial({
      color: "#5EEAD4",
      emissive: "#14B8A6",
      emissiveIntensity: 1.3,
      roughness: 0.2,
    }),
  };
}

export type SharedPBR = ReturnType<typeof createSharedPBR>;

/** Architectural corridor bay: polished terrazzo floor, rear wall, glass wing dividers, ceiling soffit lights. */
export function buildHospitalShell(THREE: THREE, mats: SharedPBR, width = 34, depth = 11, xCenter = 12) {
  const group = new THREE.Group();

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(xCenter, 0, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // Back architectural wall, acoustic wood & emerald alcove framing + baseboard
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, 4.4, 0.2), mats.wall);
  backWall.position.set(xCenter, 2.2, -depth / 2);
  backWall.receiveShadow = true;
  group.add(backWall);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, 0.24), mats.darkChassis);
  plinth.position.set(xCenter, 0.08, -depth / 2 + 0.02);
  group.add(plinth);

  // Recessed dark acoustic panels & oak feature columns framing each 6m clinical bay
  for (let bx = xCenter - width / 2 + 3.0; bx <= xCenter + width / 2 - 2.0; bx += 6.0) {
    const featureBand = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 0.06), mats.wallAccent);
    featureBand.position.set(bx, 1.9, -depth / 2 + 0.12);
    featureBand.receiveShadow = true;
    group.add(featureBand);

    const oakPillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.1, 0.14), mats.oak);
    oakPillar.position.set(bx - 2.4, 2.05, -depth / 2 + 0.14);
    oakPillar.castShadow = true;
    group.add(oakPillar);
  }

  // Ceiling dark architectural soffits & linear warm-clinical light fixtures
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, depth * 0.85), mats.darkChassis);
  ceiling.position.set(xCenter, 4.45, -0.5);
  group.add(ceiling);

  for (let x = xCenter - width / 2 + 2.8; x <= xCenter + width / 2 - 2.5; x += 4.6) {
    const fixture = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 0.28), mats.warmLed);
    fixture.position.set(x, 4.34, -0.4);
    group.add(fixture);
  }

  return group;
}

/** Sleek 27-inch widescreen clinical display with aluminum stand and screen texture. */
export function buildMonitor(
  THREE: THREE,
  mats: SharedPBR,
  screenTex: ThreeTypes.Texture,
  scale = 1,
) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.2), mats.steel);
  base.position.set(0, 0.01, 0);
  base.castShadow = true;
  g.add(base);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.26, 0.04), mats.steel);
  neck.position.set(0, 0.14, -0.05);
  neck.rotation.x = -0.12;
  g.add(neck);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.03), mats.darkChassis);
  bezel.position.set(0, 0.36, 0);
  bezel.castShadow = true;
  g.add(bezel);

  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: "#FFFFFF",
    emissiveIntensity: 0.48,
    roughness: 0.18,
    metalness: 0.05,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.4), screenMat);
  screen.position.set(0, 0.36, 0.017);
  g.add(screen);

  g.scale.set(scale, scale, scale);
  return g;
}

/** 1) Hospital Reception & Intake Atrium */
export function buildReceptionDesk(THREE: THREE, mats: SharedPBR, x = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  // Architectural solid-surface counter + oak front slats
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.02, 0.85), mats.corian);
  mainBody.position.set(0, 0.51, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  g.add(mainBody);

  const oakClad = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.84, 0.06), mats.oak);
  oakClad.position.set(0, 0.45, 0.44);
  g.add(oakClad);

  // Elevated transaction shelf & frosted privacy screen
  const topLip = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.36), mats.corian);
  topLip.position.set(-0.25, 1.15, 0.25);
  topLip.castShadow = true;
  g.add(topLip);

  const divider = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, 0.025), mats.glass);
  divider.position.set(-0.25, 1.39, 0.22);
  g.add(divider);

  // Dual reception monitors showing live OPD Queue
  const queueTex = createScreenDisplayTexture(THREE, "queue-board");
  const mon = buildMonitor(THREE, mats, queueTex, 0.92);
  mon.position.set(0.35, 1.02, -0.05);
  mon.rotation.y = 0.22;
  g.add(mon);

  // Wall-mounted digital signage behind reception
  const signTex = createScreenDisplayTexture(THREE, "hospital-signage", "MEDORO HMS");
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.35, 0.06), mats.darkChassis);
  signFrame.position.set(0, 2.35, -3.2);
  g.add(signFrame);
  const signScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.58, 1.24),
    new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: "#FFFFFF", emissiveIntensity: 0.35, roughness: 0.25 }),
  );
  signScreen.position.set(0, 2.35, -3.165);
  g.add(signScreen);

  // Waiting room architectural sofa bench
  const benchBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.72), mats.steel);
  benchBase.position.set(-0.4, 0.26, 2.1);
  benchBase.castShadow = true;
  g.add(benchBase);
  const benchPad = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.12, 0.68), mats.emerald);
  benchPad.position.set(-0.4, 0.38, 2.1);
  g.add(benchPad);

  return g;
}

/** 2) Doctor Consultation & Clinical Examination Suite */
export function buildConsultationSuite(THREE: THREE, mats: SharedPBR, x = 6, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  // Glass consultation partition
  const glassWall = new THREE.Mesh(new THREE.BoxGeometry(0.04, 3.2, 4.2), mats.glass);
  glassWall.position.set(-2.4, 1.6, -1.2);
  g.add(glassWall);
  const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.2, 0.07), mats.steel);
  mullion.position.set(-2.4, 1.6, 0.88);
  g.add(mullion);

  // Clinician workstation desk
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.9), mats.corian);
  top.position.set(-0.6, 0.76, -0.3);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  for (const lx of [-1.45, 0.25]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.75), mats.steel);
    leg.position.set(lx, 0.37, -0.3);
    leg.castShadow = true;
    g.add(leg);
  }

  // Real Medoro HMS UI monitor + vitals monitor
  const hmsTex = loadLocalProductScreen(THREE, "/hms/live-demo-overview.webp");
  const mainMon = buildMonitor(THREE, mats, hmsTex, 1.05);
  mainMon.position.set(-0.8, 0.79, -0.5);
  mainMon.rotation.y = 0.16;
  g.add(mainMon);

  const vitalsTex = createScreenDisplayTexture(THREE, "doctor-vitals");
  const vitalsMon = buildMonitor(THREE, mats, vitalsTex, 0.78);
  vitalsMon.position.set(0.0, 0.79, -0.45);
  vitalsMon.rotation.y = -0.24;
  g.add(vitalsMon);

  // Clinical examination couch / plinth
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.16, 0.76), mats.steel);
  bedFrame.position.set(1.3, 0.56, -2.0);
  bedFrame.castShadow = true;
  g.add(bedFrame);
  for (const [bx, bz] of [[0.45, -2.3], [2.15, -2.3], [0.45, -1.7], [2.15, -1.7]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 12), mats.steel);
    p.position.set(bx, 0.26, bz);
    g.add(p);
  }
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.72), mats.linen);
  mattress.position.set(1.3, 0.69, -2.0);
  mattress.castShadow = true;
  g.add(mattress);
  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.68), mats.linen);
  headrest.position.set(0.55, 0.76, -2.0);
  headrest.rotation.z = -0.22;
  g.add(headrest);

  return g;
}

/** 3) Clinical Diagnostic Laboratory Bench (LIS Analyzer, Centrifuge, Sample Racks) */
export function buildDiagnosticLabBench(THREE: THREE, mats: SharedPBR, anim: SceneAnimHandles, x = 12, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  // Chemical-resistant dark lab bench top + white cabinetry
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.86, 0.95), mats.corian);
  cabinet.position.set(0, 0.43, -0.9);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  g.add(cabinet);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.05, 1.02), mats.darkChassis);
  slab.position.set(0, 0.885, -0.9);
  slab.castShadow = true;
  g.add(slab);

  // Automated Biochemistry / Hematology Analyzer Unit
  const analyzer = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.66, 0.68), mats.corian);
  analyzer.position.set(-0.78, 1.24, -0.94);
  analyzer.castShadow = true;
  g.add(analyzer);
  const bayGlass = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 0.04), mats.glass);
  bayGlass.position.set(-0.78, 1.32, -0.59);
  g.add(bayGlass);
  const statusStrip = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.025, 0.02), mats.tealGlow);
  statusStrip.position.set(-0.78, 1.02, -0.59);
  g.add(statusStrip);

  // High-Precision Centrifuge with translucent top rotor window
  const centBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.28, 28), mats.steel);
  centBody.position.set(0.1, 1.05, -0.82);
  centBody.castShadow = true;
  g.add(centBody);
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 18), mats.emerald);
  rotor.position.set(0.1, 1.2, -0.82);
  anim.centrifugeRotor = rotor;
  g.add(rotor);

  // Color-coded vacutainer blood sample rack
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.14), mats.steel);
  rack.position.set(0.12, 0.94, -0.48);
  g.add(rack);
  const capColors = ["#7C3AED", "#0284C7", "#DC2626", "#F59E0B", "#10B981"];
  for (let i = 0; i < 5; i++) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 10), mats.glass);
    tube.position.set(-0.0, 1.0, -0.48);
    tube.position.x = 0.0 + i * 0.055;
    g.add(tube);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.022, 10),
      new THREE.MeshStandardMaterial({ color: capColors[i], roughness: 0.35 }),
    );
    cap.position.set(0.0 + i * 0.055, 1.068, -0.48);
    g.add(cap);
  }

  // LIS Analyzer Monitor
  const lisTex = createScreenDisplayTexture(THREE, "lab-lis");
  const lisMon = buildMonitor(THREE, mats, lisTex, 0.95);
  lisMon.position.set(0.95, 0.91, -0.95);
  lisMon.rotation.y = -0.2;
  g.add(lisMon);

  return g;
}

/** 4) Realistic 3D MRI Imaging Suite (Beveled Gantry Torus + Motorized Sliding Cradle) */
export function buildMriImagingRoom(THREE: THREE, mats: SharedPBR, anim: SceneAnimHandles, x = 18, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  // Shielded architectural imaging wall & observation window
  const bayWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.6, 4.4), mats.wallAccent);
  bayWall.position.set(-2.3, 1.8, -1.2);
  g.add(bayWall);
  const obsGlass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 1.8), mats.glass);
  obsGlass.position.set(-2.3, 1.85, -1.2);
  g.add(obsGlass);

  // MRI Magnet Housing (cylindrical gantry + sculptural shroud)
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.22, 1.45, 44), mats.corian);
  shroud.rotation.x = Math.PI / 2;
  shroud.position.set(0.3, 1.38, -1.45);
  shroud.castShadow = true;
  shroud.receiveShadow = true;
  g.add(shroud);

  const gantryFace = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.32, 24, 48), mats.corian);
  gantryFace.position.set(0.3, 1.38, -0.78);
  gantryFace.castShadow = true;
  g.add(gantryFace);

  // Bore interior tunnel
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.56, 36, 1, true), mats.darkChassis);
  bore.rotation.x = Math.PI / 2;
  bore.position.set(0.3, 1.38, -1.42);
  g.add(bore);

  // Glowing inner annular gantry accent ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 16, 48), mats.tealGlow);
  ring.position.set(0.3, 1.38, -0.66);
  anim.scannerRing = ring;
  g.add(ring);

  // Base pedestal & sliding patient table
  const mriFoot = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.35, 1.4), mats.steel);
  mriFoot.position.set(0.3, 0.175, -1.45);
  g.add(mriFoot);

  const tableBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 1.45), mats.corian);
  tableBase.position.set(0.3, 0.34, 0.52);
  tableBase.castShadow = true;
  g.add(tableBase);

  const cradleGroup = new THREE.Group();
  cradleGroup.position.set(0.3, 0.8, 0.45);
  const cradleTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 2.2), mats.steel);
  cradleTop.castShadow = true;
  cradleGroup.add(cradleTop);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 1.95), mats.linen);
  pad.position.set(0, 0.075, 0.05);
  cradleGroup.add(pad);
  anim.mriTable = cradleGroup;
  g.add(cradleGroup);

  return g;
}

/** Multi-shelf medicine rack populated densely with crisp pharmaceutical cartons. */
export function buildMedicineRack(THREE: THREE, mats: SharedPBR, width = 1.9, height = 2.3) {
  const rack = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.46), mats.corian);
  frame.position.set(0, height / 2, 0);
  frame.castShadow = true;
  frame.receiveShadow = true;
  rack.add(frame);

  const packs: [string, string, string][] = [
    ["DOLO 650", "#0B5E5B", "EXP 08/27"],
    ["AZITHRAL", "#0284C7", "FEFO #A4"],
    ["PAN-D", "#D97706", "SCH-H · 15S"],
    ["TELMA 40", "#14B8A6", "BATCH 42B"],
    ["METFORMIN", "#4F46E5", "500MG SR"],
  ];
  const textures = packs.map(([n, c, k]) => createMedicineCartonTexture(THREE, n, c, k));

  for (let row = 0; row < 4; row++) {
    const sy = 0.38 + row * 0.48;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.03, 0.42), mats.steel);
    shelf.position.set(0, sy, 0.06);
    rack.add(shelf);

    for (let col = 0; col < 5; col++) {
      const boxW = 0.24 + (col % 2) * 0.05;
      const boxH = 0.22 + ((row + col) % 3) * 0.04;
      const tex = textures[(row + col) % textures.length];
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(boxW, boxH, 0.24),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.04 }),
      );
      box.position.set(-width / 2 + 0.26 + col * 0.34, sy + boxH / 2 + 0.015, 0.14);
      box.castShadow = true;
      rack.add(box);
    }
  }
  return rack;
}

/** 5) Hospital Pharmacy & PharmaFlow Counter (Shelves, Token Board, Pharmacist Verification Desk) */
export function buildHospitalPharmacyBay(THREE: THREE, mats: SharedPBR, x = 24, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  // Backlit stocked racks behind counter
  for (const rx of [-1.05, 1.05]) {
    const rack = buildMedicineRack(THREE, mats, 1.9, 2.35);
    rack.position.set(rx, 0, -2.55);
    g.add(rack);
  }

  // Dispensing counter with toughened glass window
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.0, 0.8), mats.corian);
  counter.position.set(0, 0.5, 0.15);
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  const panel = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.8, 0.04), mats.emerald);
  panel.position.set(0, 0.48, 0.56);
  g.add(panel);

  const glassWindow = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.65, 0.025), mats.glass);
  glassWindow.position.set(0, 1.35, 0.28);
  g.add(glassWindow);

  // PharmaFlow Token Calling Display overhead + Verification Console
  const pfTex = createScreenDisplayTexture(THREE, "pharmaflow-queue");
  const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.96, 0.05), mats.darkChassis);
  tvFrame.position.set(0, 2.75, -0.35);
  g.add(tvFrame);
  const tvScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.66, 0.88),
    new THREE.MeshStandardMaterial({ map: pfTex, emissiveMap: pfTex, emissive: "#FFFFFF", emissiveIntensity: 0.5 }),
  );
  tvScreen.position.set(0, 2.75, -0.32);
  g.add(tvScreen);

  const deskMon = buildMonitor(THREE, mats, pfTex, 0.9);
  deskMon.position.set(-0.7, 1.0, 0.05);
  g.add(deskMon);

  return g;
}

/** 6) Retail Chemist Counter + Thermal Printer + Barcode Scanner + Real POS Screen */
export function buildRetailChemistStation(
  THREE: THREE,
  mats: SharedPBR,
  anim: SceneAnimHandles,
  screenUrl = "/site/pos.webp",
  x = 0,
  z = 0,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  for (const rx of [-1.25, 1.05]) {
    const rack = buildMedicineRack(THREE, mats, 2.1, 2.45);
    rack.position.set(rx, 0, -2.2);
    g.add(rack);
  }

  // Polished chemist POS counter
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.98, 0.92), mats.corian);
  base.position.set(0, 0.49, 0.2);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);
  const frontWood = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.82, 0.04), mats.oak);
  frontWood.position.set(0, 0.47, 0.67);
  g.add(frontWood);

  // Main POS Terminal displaying REAL screenshot
  const posTex = loadLocalProductScreen(THREE, screenUrl);
  const posMon = buildMonitor(THREE, mats, posTex, 1.15);
  posMon.position.set(-0.4, 0.98, 0.05);
  posMon.rotation.y = 0.14;
  g.add(posMon);

  // 80mm Thermal Receipt Printer with white bill strip
  const printer = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), mats.darkChassis);
  printer.position.set(0.38, 1.05, 0.25);
  printer.castShadow = true;
  g.add(printer);
  const receipt = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.18), mats.corian);
  receipt.position.set(0.38, 1.16, 0.28);
  receipt.rotation.x = 0.35;
  g.add(receipt);

  // Angled Barcode Laser Scanner + glowing red/teal scan beam
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.22, 14), mats.darkChassis);
  stand.position.set(0.75, 1.09, 0.22);
  g.add(stand);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.16), mats.darkChassis);
  head.position.set(0.75, 1.22, 0.25);
  head.rotation.x = 0.4;
  g.add(head);
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.015), mats.tealGlow);
  beam.position.set(0.75, 1.07, 0.38);
  anim.laserBeam = beam;
  g.add(beam);

  // Medicine pack under scanner
  const scanBoxTex = createMedicineCartonTexture(THREE, "DOLO 650", "#0B5E5B", "HSN 3004");
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.05, 0.11),
    new THREE.MeshStandardMaterial({ map: scanBoxTex, roughness: 0.4 }),
  );
  pack.position.set(0.75, 1.005, 0.4);
  pack.castShadow = true;
  g.add(pack);

  return g;
}

/** 7) Pharmaceutical Distribution Warehouse (Pallet Racks, Cold-Chain Cabinet, Roller Conveyor, Dispatch PC) */
export function buildDistributionWarehouseBay(THREE: THREE, mats: SharedPBR, anim: SceneAnimHandles, x = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  // Heavy industrial 3-tier pallet rack beams
  const rackWidth = 4.6;
  const rackDepth = 1.1;
  const rackHeight = 3.2;
  for (const px of [-rackWidth / 2, 0, rackWidth / 2]) {
    for (const pz of [-2.4, -2.4 + rackDepth]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, rackHeight, 0.08), mats.emerald);
      post.position.set(px, rackHeight / 2, pz);
      post.castShadow = true;
      g.add(post);
    }
  }

  const cartonTex = createMedicineCartonTexture(THREE, "MEDORO WHOLESALE", "#0B5E5B", "SHIPPER · 48 BOX");
  const cartonMat = new THREE.MeshStandardMaterial({ map: cartonTex, roughness: 0.55 });
  for (const tierY of [0.15, 1.25, 2.35]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(rackWidth + 0.1, 0.07, rackDepth), mats.steel);
    beam.position.set(0, tierY, -1.85);
    g.add(beam);
    for (let cx = -1.75; cx <= 1.75; cx += 0.88) {
      const pallet = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.82), mats.oak);
      pallet.position.set(cx, tierY + 0.07, -1.85);
      g.add(pallet);
      const carton = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.72), cartonMat);
      carton.position.set(cx, tierY + 0.42, -1.85);
      carton.castShadow = true;
      g.add(carton);
    }
  }

  // Cold-Chain Biologic/Vaccine Refrigerator (2-8 C)
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.3, 0.9), mats.steel);
  fridge.position.set(3.2, 1.15, -1.85);
  fridge.castShadow = true;
  g.add(fridge);
  const fridgeDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.7, 0.04), mats.glass);
  fridgeDoor.position.set(3.2, 1.25, -1.39);
  g.add(fridgeDoor);
  const tempBar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.02), mats.tealGlow);
  tempBar.position.set(3.2, 2.18, -1.39);
  g.add(tempBar);

  // Dispatch Roller Conveyor with moving cartons
  const convFrame = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.74, 0.78), mats.steel);
  convFrame.position.set(0, 0.37, 0.65);
  convFrame.castShadow = true;
  convFrame.receiveShadow = true;
  g.add(convFrame);

  anim.conveyorBoxes = [];
  for (let i = 0; i < 3; i++) {
    const cbox = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.38, 0.46), cartonMat);
    cbox.position.set(-1.3 + i * 1.25, 0.94, 0.65);
    cbox.castShadow = true;
    anim.conveyorBoxes.push(cbox);
    g.add(cbox);
  }

  // Dispatch Terminal showing REAL /site/dist-dashboard.webp
  const distDesk = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.92, 0.7), mats.corian);
  distDesk.position.set(-2.9, 0.46, 0.55);
  distDesk.castShadow = true;
  g.add(distDesk);
  const distTex = loadLocalProductScreen(THREE, "/site/dist-dashboard.webp");
  const distMon = buildMonitor(THREE, mats, distTex, 1.05);
  distMon.position.set(-2.9, 0.92, 0.45);
  distMon.rotation.y = 0.42;
  g.add(distMon);

  return g;
}
