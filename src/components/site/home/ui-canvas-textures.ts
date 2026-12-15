"use client";

import * as THREE from "three";

export type MedoroProductId = "hms" | "automation" | "pharmaflow" | "pharmacy" | "distribution";

/**
 * Draws razor-sharp live software UI canvases for products whose interfaces are conversational
 * WhatsApp booking workflows or e-Rx dispensary queues so 3D WebGL Laptop & Phone meshes display
 * authentic product screens rather than empty boxes or building photos.
 */
export function createAutomationDesktopTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1280;
  c.height = 800;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#07120E";
  ctx.fillRect(0, 0, c.width, c.height);

  // Header Bar
  ctx.fillStyle = "#0B2119";
  ctx.fillRect(0, 0, c.width, 72);
  ctx.fillStyle = "#10B981";
  ctx.beginPath();
  ctx.arc(44, 36, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 24px system-ui, sans-serif";
  ctx.fillText("Medoro Hospital Automation · WhatsApp Intake Desk", 70, 44);
  ctx.fillStyle = "#D1FAE5";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText("Live Slot Sync · Sample UI", 995, 43);

  // Left WhatsApp Conversation Card
  ctx.fillStyle = "#ECE5DD";
  ctx.beginPath();
  ctx.roundRect(36, 102, 590, 660, 22);
  ctx.fill();

  ctx.fillStyle = "#075E54";
  ctx.beginPath();
  ctx.roundRect(36, 102, 590, 74, [22, 22, 0, 0]);
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.fillText("Medoro City Hospital", 64, 146);

  // Patient bubble
  ctx.fillStyle = "#DCF8C6";
  ctx.beginPath();
  ctx.roundRect(220, 206, 376, 68, 16);
  ctx.fill();
  ctx.fillStyle = "#111827";
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.fillText("Confirm Cardiology 10:30 AM", 244, 248);

  // Bot confirmation bubble
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.roundRect(64, 302, 460, 228, 18);
  ctx.fill();
  ctx.fillStyle = "#0B2119";
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.fillText("Appointment Confirmed", 92, 344);
  ctx.fillStyle = "#374151";
  ctx.font = "500 19px system-ui, sans-serif";
  ctx.fillText("Doctor: Dr. Ananya Sharma", 92, 384);
  ctx.fillText("Ref: MED-20261215-001", 92, 416);
  ctx.fillText("Queue Number: A-012  |  Est: 25m", 92, 448);

  ctx.fillStyle = "#D1FAE5";
  ctx.beginPath();
  ctx.roundRect(92, 472, 165, 36, 10);
  ctx.fill();
  ctx.fillStyle = "#0B2119";
  ctx.font = "bold 17px system-ui, sans-serif";
  ctx.fillText("Reminder Sent", 112, 496);

  // Right Connected HMS Queue Panel
  ctx.fillStyle = "#0F2921";
  ctx.beginPath();
  ctx.roundRect(654, 102, 590, 660, 22);
  ctx.fill();
  ctx.strokeStyle = "rgba(16,185,129,0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#D1FAE5";
  ctx.font = "bold 24px system-ui, sans-serif";
  ctx.fillText("Connected HMS Slot Allocation", 690, 152);

  // Metric cards
  const metrics = [
    ["CURRENT QUEUE", "A-012", "#10B981"],
    ["NEXT DIAGNOSTIC", "MRI Brain · 09:30", "#6EE7B7"],
  ];
  metrics.forEach(([lbl, val, col], idx) => {
    const bx = 690 + idx * 270;
    ctx.fillStyle = "#07120E";
    ctx.beginPath();
    ctx.roundRect(bx, 184, 248, 128, 16);
    ctx.fill();
    ctx.fillStyle = "#9CA3AF";
    ctx.font = "600 15px system-ui, sans-serif";
    ctx.fillText(lbl, bx + 20, 220);
    ctx.fillStyle = col;
    ctx.font = "bold 26px system-ui, sans-serif";
    ctx.fillText(val, bx + 20, 272);
  });

  // Slot rows
  const slots = [
    ["10:00 AM · Dr. Ananya Sharma", "Booked"],
    ["10:30 AM · Dr. Ananya Sharma", "Current Confirm"],
    ["11:00 AM · Dr. Ananya Sharma", "Available"],
    ["09:30 AM · MRI Brain (RIS)", "Confirmed"],
  ];
  slots.forEach(([s, st], idx) => {
    const sy = 344 + idx * 86;
    ctx.fillStyle = idx === 1 ? "#10B981" : "#0B2119";
    ctx.beginPath();
    ctx.roundRect(690, sy, 518, 68, 14);
    ctx.fill();
    ctx.fillStyle = idx === 1 ? "#07120E" : "#FFFFFF";
    ctx.font = "bold 19px system-ui, sans-serif";
    ctx.fillText(s, 714, sy + 41);
    ctx.fillText(st, 1040, sy + 41);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createPharmaFlowDesktopTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1280;
  c.height = 800;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#07120E";
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = "#0B2119";
  ctx.fillRect(0, 0, c.width, 72);
  ctx.fillStyle = "#10B981";
  ctx.beginPath();
  ctx.arc(44, 36, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 24px system-ui, sans-serif";
  ctx.fillText("Medoro PharmaFlow · Smart Hospital Dispensary", 70, 44);
  ctx.fillStyle = "#D1FAE5";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText("e-Rx Sync Active", 1075, 43);

  const cols = [
    ["RX-A09 · Rahul Verma", "Cardiology e-Rx · Verified", "Counter 02 Ready", true],
    ["RX-A10 · Meera Nair", "General Medicine · FEFO Pick", "Preparing", false],
    ["RX-A11 · Arjun Kulkarni", "Orthopaedics · New Order", "Queued", false],
  ] as const;

  cols.forEach(([id, desc, badge, act], idx) => {
    const y = 112 + idx * 140;
    ctx.fillStyle = act ? "#0F3025" : "#0B2119";
    ctx.beginPath();
    ctx.roundRect(42, y, 710, 116, 18);
    ctx.fill();
    ctx.strokeStyle = act ? "#10B981" : "rgba(209,250,229,0.18)";
    ctx.lineWidth = act ? 3 : 1.5;
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 24px system-ui, sans-serif";
    ctx.fillText(id, 72, y + 48);
    ctx.fillStyle = "#A7F3D0";
    ctx.font = "500 19px system-ui, sans-serif";
    ctx.fillText(desc, 72, y + 84);

    ctx.fillStyle = act ? "#10B981" : "#183C30";
    ctx.beginPath();
    ctx.roundRect(500, y + 36, 224, 44, 12);
    ctx.fill();
    ctx.fillStyle = act ? "#07120E" : "#D1FAE5";
    ctx.font = "bold 17px system-ui, sans-serif";
    ctx.fillText(badge, 524, y + 64);
  });

  // Right Live Verification Card
  ctx.fillStyle = "#0F2921";
  ctx.beginPath();
  ctx.roundRect(784, 112, 454, 638, 22);
  ctx.fill();
  ctx.strokeStyle = "rgba(16,185,129,0.5)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#6EE7B7";
  ctx.font = "bold 20px system-ui, sans-serif";
  ctx.fillText("PICKUP TOKEN BOARD", 820, 168);

  ctx.fillStyle = "#07120E";
  ctx.beginPath();
  ctx.roundRect(820, 198, 382, 200, 18);
  ctx.fill();
  ctx.fillStyle = "#10B981";
  ctx.font = "bold 74px system-ui, sans-serif";
  ctx.fillText("P-09", 930, 306);
  ctx.fillStyle = "#D1FAE5";
  ctx.font = "600 19px system-ui, sans-serif";
  ctx.fillText("WhatsApp Collection Alert Sent", 872, 362);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 20px system-ui, sans-serif";
  ctx.fillText("Pharmacist FEFO Check:", 820, 456);
  ctx.fillStyle = "#D1FAE5";
  ctx.font = "500 18px system-ui, sans-serif";
  ctx.fillText("• Batch B-2027 verified (Exp Aug 2027)", 820, 498);
  ctx.fillText("• Stock deducted & GST bill linked", 820, 536);
  ctx.fillText("• Patient notified on WhatsApp", 820, 574);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createPhoneMockTexture(mode: "automation" | "pharmaflow"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 480;
  c.height = 1020;
  const ctx = c.getContext("2d")!;

  if (mode === "automation") {
    ctx.fillStyle = "#ECE5DD";
    ctx.fillRect(0, 0, 480, 1020);
    ctx.fillStyle = "#075E54";
    ctx.fillRect(0, 0, 480, 128);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 26px system-ui, sans-serif";
    ctx.fillText("Medoro Hospital", 36, 82);

    ctx.fillStyle = "#DCF8C6";
    ctx.beginPath();
    ctx.roundRect(140, 170, 305, 86, 18);
    ctx.fill();
    ctx.fillStyle = "#111827";
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.fillText("Confirm 10:30 AM", 168, 222);

    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(32, 290, 408, 310, 20);
    ctx.fill();
    ctx.fillStyle = "#0B2119";
    ctx.font = "bold 26px system-ui, sans-serif";
    ctx.fillText("Booking Confirmed", 60, 344);
    ctx.fillStyle = "#374151";
    ctx.font = "500 21px system-ui, sans-serif";
    ctx.fillText("Dr. Ananya Sharma", 60, 392);
    ctx.fillText("Cardiology · 10:30 AM", 60, 428);

    ctx.fillStyle = "#D1FAE5";
    ctx.beginPath();
    ctx.roundRect(60, 474, 240, 74, 14);
    ctx.fill();
    ctx.fillStyle = "#0B2119";
    ctx.font = "bold 28px system-ui, sans-serif";
    ctx.fillText("Queue A-012", 82, 522);
  } else {
    ctx.fillStyle = "#07120E";
    ctx.fillRect(0, 0, 480, 1020);
    ctx.fillStyle = "#0B2119";
    ctx.fillRect(0, 0, 480, 128);
    ctx.fillStyle = "#D1FAE5";
    ctx.font = "bold 26px system-ui, sans-serif";
    ctx.fillText("Medoro PharmaFlow", 36, 82);

    ctx.fillStyle = "#10B981";
    ctx.beginPath();
    ctx.roundRect(40, 180, 400, 260, 24);
    ctx.fill();
    ctx.fillStyle = "#07120E";
    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.fillText("MEDICINE TOKEN READY", 74, 236);
    ctx.font = "bold 88px system-ui, sans-serif";
    ctx.fillText("P-09", 136, 356);

    ctx.fillStyle = "#0F2921";
    ctx.beginPath();
    ctx.roundRect(40, 478, 400, 240, 22);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 24px system-ui, sans-serif";
    ctx.fillText("Counter 02 · Verified", 72, 540);
    ctx.fillStyle = "#A7F3D0";
    ctx.font = "500 20px system-ui, sans-serif";
    ctx.fillText("Immediate Pickup Ready", 72, 592);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
