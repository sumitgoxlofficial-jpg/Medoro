import type * as ThreeTypes from "three";

type THREE = typeof ThreeTypes;

/**
 * Procedural PBR surface generators and real screenshot texture helpers.
 * Zero remote network fetches: every texture is either synthesized via Canvas2D
 * or loaded from same-origin `/site/*` & `/hms/*` WebP assets (CSP `self` safe).
 */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D context unavailable");
  return [c, ctx];
}

/** Clinical terrazzo floor albedo & subtle roughness/bump map for realistic architectural specular bounce. */
export function createTerrazzoTextures(THREE: THREE, repeatX = 10, repeatZ = 6) {
  const [c, ctx] = canvas(512, 512);
  ctx.fillStyle = "#CDD8D6";
  ctx.fillRect(0, 0, 512, 512);

  // Subtle terrazzo mineral flecks
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const colors = ["#9DB2AE", "#8CA4A0", "#DCE5E3", "#738D88", "#D6CBB8"];
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = colors[i % colors.length];
    const x = rnd() * 512;
    const y = rnd() * 512;
    const s = 1.2 + rnd() * 3.4;
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * (0.6 + rnd() * 0.6), rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Architectural large-format tile grout lines
  ctx.strokeStyle = "rgba(58, 74, 71, 0.34)";
  ctx.lineWidth = 2.5;
  for (const pos of [0, 256]) {
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, 512);
    ctx.moveTo(0, pos);
    ctx.lineTo(512, pos);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatZ);

  // Roughness map (grout rougher, polished stone smoother)
  const [rc, rctx] = canvas(512, 512);
  rctx.fillStyle = "#686868";
  rctx.fillRect(0, 0, 512, 512);
  rctx.strokeStyle = "#CFCFCF";
  rctx.lineWidth = 4;
  for (const pos of [0, 256]) {
    rctx.beginPath();
    rctx.moveTo(pos, 0);
    rctx.lineTo(pos, 512);
    rctx.moveTo(0, pos);
    rctx.lineTo(512, pos);
    rctx.stroke();
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatZ);

  return { map, roughnessMap };
}

/** Warm architectural oak slat texture used on reception & consultation millwork. */
export function createOakTexture(THREE: THREE) {
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = "#B88E65";
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = x % 32 === 0 ? "#AC8259" : "#C1986F";
    ctx.fillRect(x, 0, 12, 256);
    ctx.fillStyle = "rgba(65, 42, 22, 0.28)";
    ctx.fillRect(x + 12, 0, 4, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Crisp pharmaceutical package box artwork for shelf racks and distribution pallets. */
export function createMedicineCartonTexture(THREE: THREE, title: string, accent: string, code: string) {
  const [c, ctx] = canvas(256, 160);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 44);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 22px 'IBM Plex Sans', system-ui, sans-serif";
  ctx.fillText(title, 16, 30);
  ctx.fillStyle = "#1E2A27";
  ctx.font = "600 16px 'IBM Plex Mono', monospace";
  ctx.fillText(code, 16, 84);
  ctx.fillStyle = "#556260";
  ctx.font = "500 13px 'IBM Plex Sans', sans-serif";
  ctx.fillText("BATCH FEFO · SCHEDULED", 16, 110);
  // Crisp miniature barcode at bottom right
  ctx.fillStyle = "#111817";
  for (let bx = 148; bx < 236; bx += 4) {
    ctx.fillRect(bx, 118, bx % 12 === 0 ? 3 : 1.5, 26);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** High-resolution programmatic clinical UI screen texture (queue display, LIS bench, PharmaFlow token board). */
export function createScreenDisplayTexture(
  THREE: THREE,
  kind: "queue-board" | "doctor-vitals" | "lab-lis" | "pharmaflow-queue" | "hospital-signage",
  titleText = "MEDORO",
) {
  const [c, ctx] = canvas(640, 380);
  if (kind === "hospital-signage") {
    ctx.fillStyle = "#082927";
    ctx.fillRect(0, 0, 640, 380);
    ctx.fillStyle = "#14B8A6";
    ctx.fillRect(40, 68, 18, 244);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 58px 'IBM Plex Sans Condensed', system-ui, sans-serif";
    ctx.fillText(titleText, 82, 175);
    ctx.fillStyle = "#8FD3C6";
    ctx.font = "500 22px 'IBM Plex Sans', system-ui, sans-serif";
    ctx.fillText("CONNECTED CLINICAL & PHARMACY WING", 82, 228);
  } else if (kind === "queue-board" || kind === "pharmaflow-queue") {
    ctx.fillStyle = "#081C1B";
    ctx.fillRect(0, 0, 640, 380);
    ctx.fillStyle = "#0B5E5B";
    ctx.fillRect(0, 0, 640, 64);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 24px 'IBM Plex Sans', sans-serif";
    ctx.fillText(kind === "pharmaflow-queue" ? "MEDORO PHARMAFLOW · DISPENSARY QUEUE" : "MEDORO CITY HOSPITAL · LIVE OPD QUEUE", 24, 41);

    const rows: [string, string, string, string][] =
      kind === "pharmaflow-queue"
        ? [
            ["C-014", "Counter 2", "READY FOR PICKUP", "#5EEAD4"],
            ["C-015", "Counter 1", "PREPARING FEFO", "#F5C451"],
            ["C-016", "Scheduled 05:30 PM", "VERIFIED", "#8FD3C6"],
          ]
        : [
            ["A-012", "Dr. Ananya Sharma · Cardiology", "NEXT (3 AHEAD)", "#5EEAD4"],
            ["A-009", "Room 104 · Cardiology", "IN CONSULT", "#F5C451"],
            ["LAB-024", "Diagnostics · CBC", "REPORT READY", "#8FD3C6"],
          ];
    rows.forEach(([tok, dept, status, col], i) => {
      const y = 88 + i * 86;
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(24, y, 592, 72);
      ctx.fillStyle = col;
      ctx.font = "700 30px 'IBM Plex Mono', monospace";
      ctx.fillText(tok, 42, y + 46);
      ctx.fillStyle = "#E2ECEA";
      ctx.font = "500 20px 'IBM Plex Sans', sans-serif";
      ctx.fillText(dept, 185, y + 44);
      ctx.fillStyle = col;
      ctx.font = "700 16px 'IBM Plex Sans', sans-serif";
      ctx.fillText(status, 435, y + 43);
    });
  } else if (kind === "lab-lis") {
    ctx.fillStyle = "#0B161A";
    ctx.fillRect(0, 0, 640, 380);
    ctx.fillStyle = "#102A30";
    ctx.fillRect(0, 0, 640, 56);
    ctx.fillStyle = "#5EEAD4";
    ctx.font = "700 21px 'IBM Plex Sans', sans-serif";
    ctx.fillText("MEDORO LIS · ANALYZER WORKLIST · BARCODE SYNC", 22, 36);
    const items = [
      ["BC-89412", "CBC + ESR", "Hematology Cell-Counter", "VERIFIED"],
      ["BC-89413", "Lipid Profile", "Biochemistry Auto-Analyzer", "PROCESSING"],
      ["BC-89414", "HbA1c", "HPLC Analyzer", "QUEUED"],
    ];
    items.forEach(([id, test, machine, st], idx) => {
      const y = 78 + idx * 92;
      ctx.fillStyle = "rgba(20,184,166,0.12)";
      ctx.fillRect(22, y, 596, 76);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 22px 'IBM Plex Mono', monospace";
      ctx.fillText(id, 38, y + 34);
      ctx.fillStyle = "#8FD3C6";
      ctx.font = "500 18px 'IBM Plex Sans', sans-serif";
      ctx.fillText(`${test} · ${machine}`, 38, y + 60);
      ctx.fillStyle = st === "VERIFIED" ? "#4ADE80" : "#F5C451";
      ctx.font = "700 17px 'IBM Plex Sans', sans-serif";
      ctx.fillText(st, 480, y + 46);
    });
  } else {
    // doctor-vitals: realistic calibrated clinical patient waveform monitor
    ctx.fillStyle = "#061414";
    ctx.fillRect(0, 0, 640, 380);
    ctx.fillStyle = "#0E2E2B";
    ctx.fillRect(0, 0, 640, 48);
    ctx.fillStyle = "#5EEAD4";
    ctx.font = "700 19px 'IBM Plex Sans', sans-serif";
    ctx.fillText("MEDORO CLINICAL MONITOR · VITALS & UHID RECORD", 22, 31);
    // ECG grid lines
    ctx.strokeStyle = "rgba(94,234,212,0.10)";
    ctx.lineWidth = 1;
    for (let x = 20; x < 620; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, 60); ctx.lineTo(x, 350); ctx.stroke();
    }
    for (let y = 60; y < 350; y += 24) {
      ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(620, y); ctx.stroke();
    }
    // Calibrated ECG waveform
    ctx.strokeStyle = "#4ADE80";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 24; x < 430; x += 6) {
      const mod = x % 96;
      let dy = 0;
      if (mod >= 36 && mod < 44) dy = -12;
      else if (mod >= 44 && mod < 52) dy = -56;
      else if (mod >= 52 && mod < 60) dy = 24;
      const y = 165 + dy;
      if (x === 24) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Plethysmograph SpO2 waveform
    ctx.strokeStyle = "#38BDF8";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 24; x < 430; x += 6) {
      const y = 278 - Math.sin((x % 96) / 15) * 26;
      if (x === 24) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Readout numerics
    ctx.fillStyle = "#4ADE80";
    ctx.font = "700 54px 'IBM Plex Mono', monospace";
    ctx.fillText("74", 478, 152);
    ctx.font = "600 16px 'IBM Plex Sans', sans-serif";
    ctx.fillText("HR BPM", 478, 178);
    ctx.fillStyle = "#38BDF8";
    ctx.font = "700 50px 'IBM Plex Mono', monospace";
    ctx.fillText("98%", 478, 268);
    ctx.font = "600 16px 'IBM Plex Sans', sans-serif";
    ctx.fillText("SpO2", 478, 294);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Loads authentic local WebP screenshots cleanly onto monitor screens. */
export function loadLocalProductScreen(
  THREE: THREE,
  url: string,
  onReady?: (tex: ThreeTypes.Texture) => void,
) {
  const loader = new THREE.TextureLoader();
  return loader.load(url, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    onReady?.(tex);
  });
}
