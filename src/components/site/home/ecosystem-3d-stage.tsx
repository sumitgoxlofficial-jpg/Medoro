"use client";

import React, { Component, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, RoundedBox, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import {
  ArrowRight, Compass, Navigation, Pause, Play, RotateCcw, Volume2, VolumeX,
} from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { speakNarration, stopNarration, warmProductVoices } from "@/components/site/three/voice-narrator";

export interface CampusStation {
  id: string;
  label: string;
  tag: string;
  title: string;
  description: string;
  productName: string;
  productHref: string;
  integrationNote: string;
  xPos: number;
  camPos: [number, number, number];
  lookAt: [number, number, number];
  accent: string;
}

const STATIONS: CampusStation[] = [
  {
    id: "reception",
    label: "Reception",
    tag: "01 · Front Desk",
    title: "Hospital Reception & Patient Intake",
    description:
      "Patients check in via WhatsApp self-registration or front-desk reception without waiting for manual paper entry.",
    productName: "Medoro Hospital Automation",
    productHref: "/hospital/automation",
    integrationNote: "Connects WhatsApp slot booking & queue tokens with hospital reception schedules.",
    xPos: -12.5,
    camPos: [-12.5, 2.45, 5.2],
    lookAt: [-12.5, 1.15, 0],
    accent: "#10B981",
  },
  {
    id: "doctor",
    label: "Doctor Room",
    tag: "02 · OPD Desk",
    title: "Consultation Room & Digital e-Rx",
    description:
      "Clinicians review unified UHID history, vitals, and examination findings before issuing structured e-Prescriptions.",
    productName: "Medoro HMS",
    productHref: "/hospital",
    integrationNote: "Real clinical workspaces for UHID, SOAP notes, OPD queues and IPD orders.",
    xPos: -7.5,
    camPos: [-7.5, 2.45, 5.1],
    lookAt: [-7.5, 1.18, 0],
    accent: "#34D399",
  },
  {
    id: "lab",
    label: "Diagnostic Lab",
    tag: "03 · Pathology LIS",
    title: "Clinical Laboratory & Auto-Analyzers",
    description:
      "Barcoded specimens route through LIS analyzers with structured sample tracking and verified report publishing.",
    productName: "Medoro HMS LIS",
    productHref: "/hospital",
    integrationNote: "Links doctor lab orders directly to sample verification and billing folios.",
    xPos: -2.5,
    camPos: [-2.5, 2.5, 5.1],
    lookAt: [-2.5, 1.2, 0],
    accent: "#2DD4BF",
  },
  {
    id: "imaging",
    label: "MRI & Imaging",
    tag: "04 · Radiology RIS",
    title: "Radiology Suite & MRI / CT Diagnostics",
    description:
      "Imaging slots, modality prep instructions, and scan status stay synchronized across clinical and patient desks.",
    productName: "Medoro Hospital Automation",
    productHref: "/hospital/automation",
    integrationNote: "Schedules diagnostic slots and delivers expiring, verified report access.",
    xPos: 2.5,
    camPos: [2.5, 2.6, 5.35],
    lookAt: [2.5, 1.28, 0],
    accent: "#6EE7B7",
  },
  {
    id: "pharmacy-rx",
    label: "Hospital Pharmacy",
    tag: "05 · PharmaFlow",
    title: "Hospital Dispensary & Queue Control",
    description:
      "Signed e-Prescriptions arrive on pharmacy terminals for verification, FEFO preparation, and live token calling.",
    productName: "Medoro PharmaFlow",
    productHref: "/pharmaflow",
    integrationNote: "Receives e-Prescriptions via supported integrations so preparation starts before arrival.",
    xPos: 7.5,
    camPos: [7.5, 2.5, 5.2],
    lookAt: [7.5, 1.25, 0],
    accent: "#10B981",
  },
  {
    id: "retail-supply",
    label: "Pharmacy & Supply",
    tag: "06 · Counter & Godown",
    title: "Retail Pharmacy & Wholesale Resupply",
    description:
      "Counter GST billing, batch expiry tracking, and pharmaceutical distribution godowns keep essential medicines stocked.",
    productName: "Medoro Pharmacy & Distribution",
    productHref: "/pharmacy",
    integrationNote: "Deployable standalone at retail stores or wholesale godowns with offline resilience.",
    xPos: 12.5,
    camPos: [12.5, 2.55, 5.3],
    lookAt: [12.5, 1.2, 0],
    accent: "#34D399",
  },
];

class WebGLErrorBoundary extends Component<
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

/** 01 · Reception Kiosk & Queue Totem */
function ReceptionStation({ x, active }: { x: number; active: boolean }) {
  const pulseRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (pulseRef.current) {
      const s = 1 + Math.sin(state.clock.elapsedTime * 2.4) * 0.08;
      pulseRef.current.scale.set(s, 1, s);
    }
  });
  return (
    <group position={[x, 0, 0]}>
      {/* Base plinth */}
      <RoundedBox args={[3.2, 0.14, 2.2]} radius={0.05} position={[0, 0.07, 0]}>
        <meshStandardMaterial color="#102C24" roughness={0.35} metalness={0.3} />
      </RoundedBox>
      {/* Front architectural counter */}
      <RoundedBox args={[2.1, 0.92, 0.65]} radius={0.08} position={[0, 0.56, 0.1]}>
        <meshStandardMaterial color="#E8F4F0" roughness={0.22} metalness={0.12} />
      </RoundedBox>
      {/* Emerald intake LED strip */}
      <mesh position={[0, 0.88, 0.435]}>
        <boxGeometry args={[1.85, 0.045, 0.02]} />
        <meshStandardMaterial color="#10B981" emissive="#10B981" emissiveIntensity={active ? 1.8 : 0.8} />
      </mesh>
      {/* Reception Monitor */}
      <group position={[-0.35, 1.24, 0.05]} rotation={[0, 0.12, 0]}>
        <RoundedBox args={[0.72, 0.44, 0.04]} radius={0.02}>
          <meshStandardMaterial color="#0F172A" metalness={0.6} roughness={0.2} />
        </RoundedBox>
        <mesh position={[0, 0, 0.024]}>
          <planeGeometry args={[0.66, 0.38]} />
          <meshStandardMaterial color="#10B981" emissive="#059669" emissiveIntensity={0.65} />
        </mesh>
        <mesh position={[0, -0.26, -0.02]}>
          <cylinderGeometry args={[0.03, 0.04, 0.18, 12]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.8} roughness={0.25} />
        </mesh>
      </group>
      {/* Self-service Queue Totem */}
      <group position={[0.92, 0.95, 0.2]}>
        <RoundedBox args={[0.38, 1.6, 0.22]} radius={0.04}>
          <meshStandardMaterial color="#123C2E" metalness={0.45} roughness={0.25} />
        </RoundedBox>
        <mesh position={[0, 0.22, 0.116]}>
          <planeGeometry args={[0.28, 0.44]} />
          <meshStandardMaterial color="#D1FAE5" emissive="#10B981" emissiveIntensity={0.75} />
        </mesh>
      </group>
      {/* Floor Halo Ring */}
      <mesh ref={pulseRef} position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.25, 1.32, 48]} />
        <meshBasicMaterial color="#10B981" transparent opacity={active ? 0.85 : 0.28} />
      </mesh>
    </group>
  );
}

/** 02 · Doctor OPD Desk & Dual Displays */
function DoctorStation({ x, active }: { x: number; active: boolean }) {
  const beaconRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (beaconRef.current) {
      beaconRef.current.position.y = 1.68 + Math.sin(state.clock.elapsedTime * 2.1) * 0.06;
      beaconRef.current.rotation.y = state.clock.elapsedTime * 0.9;
    }
  });
  return (
    <group position={[x, 0, 0]}>
      <RoundedBox args={[3.2, 0.14, 2.2]} radius={0.05} position={[0, 0.07, 0]}>
        <meshStandardMaterial color="#102C24" roughness={0.35} metalness={0.3} />
      </RoundedBox>
      {/* Desk tabletop */}
      <RoundedBox args={[2.1, 0.08, 0.95]} radius={0.03} position={[0, 0.84, 0]}>
        <meshStandardMaterial color="#F1F5F9" roughness={0.18} metalness={0.18} />
      </RoundedBox>
      {/* Architectural Desk Legs */}
      <mesh position={[-0.9, 0.46, 0]}>
        <boxGeometry args={[0.08, 0.72, 0.78]} />
        <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0.9, 0.46, 0]}>
        <boxGeometry args={[0.08, 0.72, 0.78]} />
        <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.3} />
      </mesh>
      {/* Dual Curved Diagnostic Displays */}
      {[-0.38, 0.38].map((dx, idx) => (
        <group key={idx} position={[dx, 1.18, -0.15]} rotation={[0, idx === 0 ? 0.18 : -0.18, 0]}>
          <RoundedBox args={[0.66, 0.42, 0.035]} radius={0.02}>
            <meshStandardMaterial color="#0F172A" metalness={0.65} roughness={0.2} />
          </RoundedBox>
          <mesh position={[0, 0, 0.02]}>
            <planeGeometry args={[0.6, 0.36]} />
            <meshStandardMaterial
              color={idx === 0 ? "#10B981" : "#38BDF8"}
              emissive={idx === 0 ? "#059669" : "#0284C7"}
              emissiveIntensity={active ? 0.95 : 0.45}
            />
          </mesh>
          <mesh position={[0, -0.25, -0.02]}>
            <cylinderGeometry args={[0.028, 0.04, 0.2, 12]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.85} roughness={0.2} />
          </mesh>
        </group>
      ))}
      {/* Floating e-Rx Hologram Cube */}
      <mesh ref={beaconRef} position={[0, 1.68, 0.18]}>
        <octahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial color="#6EE7B7" emissive="#10B981" emissiveIntensity={1.1} metalness={0.3} roughness={0.15} />
      </mesh>
    </group>
  );
}

/** 03 · Pathology Auto-Analyzer & Centrifuge Rotor */
function LabStation({ x, active }: { x: number; active: boolean }) {
  const rotorRef = useRef<THREE.Group>(null);
  const sweepRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (rotorRef.current) rotorRef.current.rotation.y += active ? 0.055 : 0.02;
    if (sweepRef.current) sweepRef.current.position.x = -0.35 + Math.sin(state.clock.elapsedTime * 2.2) * 0.42;
  });
  return (
    <group position={[x, 0, 0]}>
      <RoundedBox args={[3.2, 0.14, 2.2]} radius={0.05} position={[0, 0.07, 0]}>
        <meshStandardMaterial color="#102C24" roughness={0.35} metalness={0.3} />
      </RoundedBox>
      {/* Wet Lab Bench */}
      <RoundedBox args={[2.3, 0.82, 1.05]} radius={0.04} position={[0, 0.54, 0]}>
        <meshStandardMaterial color="#E2E8F0" roughness={0.25} metalness={0.15} />
      </RoundedBox>
      {/* Spinning Centrifuge Carousel */}
      <group position={[-0.55, 1.06, 0.05]}>
        <mesh>
          <cylinderGeometry args={[0.42, 0.46, 0.22, 32]} />
          <meshStandardMaterial color="#123C2E" metalness={0.65} roughness={0.25} />
        </mesh>
        <group ref={rotorRef} position={[0, 0.15, 0]}>
          <mesh>
            <cylinderGeometry args={[0.32, 0.32, 0.08, 24]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.85} roughness={0.18} />
          </mesh>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const ang = (i / 8) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(ang) * 0.22, 0.09, Math.sin(ang) * 0.22]}>
                <cylinderGeometry args={[0.032, 0.032, 0.16, 12]} />
                <meshStandardMaterial color="#34D399" emissive="#10B981" emissiveIntensity={0.8} />
              </mesh>
            );
          })}
        </group>
      </group>
      {/* Hematology Analyzer Unit & Laser Reader */}
      <group position={[0.55, 1.24, -0.05]}>
        <RoundedBox args={[0.88, 0.58, 0.62]} radius={0.05}>
          <meshStandardMaterial color="#F8FAFC" roughness={0.2} metalness={0.2} />
        </RoundedBox>
        <mesh position={[0, 0.08, 0.318]}>
          <planeGeometry args={[0.64, 0.26]} />
          <meshStandardMaterial color="#14B8A6" emissive="#0D9488" emissiveIntensity={0.85} />
        </mesh>
      </group>
      {/* Laser scan beam */}
      <mesh ref={sweepRef} position={[0, 1.02, 0.36]}>
        <boxGeometry args={[0.025, 0.22, 0.025]} />
        <meshStandardMaterial color="#2DD4BF" emissive="#2DD4BF" emissiveIntensity={2} />
      </mesh>
    </group>
  );
}

/** 04 · 3T MRI Scanner Gantry & Motorized Sliding Couch */
function MriStation({ x, active }: { x: number; active: boolean }) {
  const tableRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (tableRef.current) {
      tableRef.current.position.z = 0.58 + Math.sin(t * 0.9) * 0.34;
    }
    if (ringRef.current) {
      const m = ringRef.current.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = (active ? 1.4 : 0.7) + Math.sin(t * 3.2) * 0.35;
    }
  });
  return (
    <group position={[x, 0, 0]}>
      <RoundedBox args={[3.2, 0.14, 2.4]} radius={0.05} position={[0, 0.07, 0]}>
        <meshStandardMaterial color="#102C24" roughness={0.35} metalness={0.3} />
      </RoundedBox>
      {/* MRI Sculpted Gantry Outer Housing */}
      <group position={[0, 1.24, -0.25]}>
        <RoundedBox args={[1.95, 1.95, 0.92]} radius={0.26}>
          <meshStandardMaterial color="#F1F5F9" roughness={0.18} metalness={0.18} />
        </RoundedBox>
        {/* Dark Magnet Bore */}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.04, 0]}>
          <cylinderGeometry args={[0.56, 0.56, 0.98, 40, 1, true]} />
          <meshStandardMaterial color="#0F172A" side={THREE.DoubleSide} roughness={0.4} metalness={0.5} />
        </mesh>
        {/* Glowing Bore LED Ring */}
        <mesh ref={ringRef} position={[0, -0.04, 0.47]}>
          <torusGeometry args={[0.58, 0.036, 18, 64]} />
          <meshStandardMaterial color="#6EE7B7" emissive="#10B981" emissiveIntensity={1.4} />
        </mesh>
        {/* Gantry Console Slate */}
        <mesh position={[0.72, 0.42, 0.47]}>
          <planeGeometry args={[0.28, 0.22]} />
          <meshStandardMaterial color="#10B981" emissive="#059669" emissiveIntensity={0.85} />
        </mesh>
      </group>
      {/* Motorized Patient Table */}
      <group ref={tableRef} position={[0, 0.84, 0.58]}>
        <RoundedBox args={[0.64, 0.1, 1.48]} radius={0.03}>
          <meshStandardMaterial color="#123C2E" roughness={0.3} metalness={0.4} />
        </RoundedBox>
        <RoundedBox args={[0.56, 0.07, 1.38]} radius={0.02} position={[0, 0.08, 0]}>
          <meshStandardMaterial color="#D1FAE5" roughness={0.35} metalness={0.1} />
        </RoundedBox>
        <mesh position={[0, -0.34, 0.35]}>
          <boxGeometry args={[0.38, 0.62, 0.42]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.6} roughness={0.25} />
        </mesh>
      </group>
    </group>
  );
}

/** 05 · Hospital Pharmacy & PharmaFlow Counter */
function HospitalPharmacyStation({ x, active }: { x: number; active: boolean }) {
  const laserRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (laserRef.current) {
      laserRef.current.scale.x = 0.7 + Math.abs(Math.sin(state.clock.elapsedTime * 3)) * 0.6;
    }
  });
  return (
    <group position={[x, 0, 0]}>
      <RoundedBox args={[3.2, 0.14, 2.2]} radius={0.05} position={[0, 0.07, 0]}>
        <meshStandardMaterial color="#102C24" roughness={0.35} metalness={0.3} />
      </RoundedBox>
      {/* Back Dispensary Shelving Wall */}
      <RoundedBox args={[2.25, 1.75, 0.42]} radius={0.04} position={[0, 1.02, -0.52]}>
        <meshStandardMaterial color="#123C2E" roughness={0.3} metalness={0.35} />
      </RoundedBox>
      {/* Backlit Medicine Bin Matrix */}
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((col) => (
          <RoundedBox
            key={`${row}-${col}`}
            args={[0.42, 0.34, 0.12]}
            radius={0.02}
            position={[-0.72 + col * 0.48, 0.68 + row * 0.44, -0.28]}
          >
            <meshStandardMaterial
              color={(row + col) % 2 === 0 ? "#D1FAE5" : "#E2E8F0"}
              emissive="#10B981"
              emissiveIntensity={active && (row + col) % 3 === 0 ? 0.55 : 0.12}
              roughness={0.25}
            />
          </RoundedBox>
        )),
      )}
      {/* Dispensing Counter + Laser Barcode Reader */}
      <RoundedBox args={[1.9, 0.84, 0.58]} radius={0.04} position={[0, 0.54, 0.42]}>
        <meshStandardMaterial color="#F1F5F9" roughness={0.2} metalness={0.18} />
      </RoundedBox>
      <mesh ref={laserRef} position={[0, 1.02, 0.5]}>
        <boxGeometry args={[0.45, 0.018, 0.018]} />
        <meshStandardMaterial color="#10B981" emissive="#10B981" emissiveIntensity={2} />
      </mesh>
    </group>
  );
}

/** 06 · Retail & Distribution Automated Dispatch */
function DistributionStation({ x, active }: { x: number; active: boolean }) {
  const parcelRefs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    parcelRefs.current.forEach((m, idx) => {
      if (!m) return;
      const p = (t * (active ? 0.42 : 0.25) + idx * 0.33) % 1;
      m.position.x = -0.85 + p * 1.7;
      m.position.y = 0.72 - p * 0.18;
    });
  });
  return (
    <group position={[x, 0, 0]}>
      <RoundedBox args={[3.2, 0.14, 2.2]} radius={0.05} position={[0, 0.07, 0]}>
        <meshStandardMaterial color="#102C24" roughness={0.35} metalness={0.3} />
      </RoundedBox>
      {/* Godown High Rack */}
      <RoundedBox args={[2.1, 1.72, 0.48]} radius={0.04} position={[0, 1.0, -0.52]}>
        <meshStandardMaterial color="#0F2921" roughness={0.4} metalness={0.5} />
      </RoundedBox>
      {/* Stacked Wholesale Cartons */}
      {[-0.65, 0, 0.65].map((cx, i) => (
        <group key={i}>
          <RoundedBox args={[0.48, 0.38, 0.36]} radius={0.02} position={[cx, 0.78, -0.42]}>
            <meshStandardMaterial color="#10B981" roughness={0.38} metalness={0.15} />
          </RoundedBox>
          <RoundedBox args={[0.44, 0.34, 0.34]} radius={0.02} position={[cx, 1.28, -0.42]}>
            <meshStandardMaterial color="#D1FAE5" roughness={0.32} metalness={0.1} />
          </RoundedBox>
        </group>
      ))}
      {/* Inclined Roller Conveyor Rail */}
      <mesh position={[0, 0.56, 0.42]} rotation={[0, 0, -0.1]}>
        <boxGeometry args={[2.1, 0.08, 0.56]} />
        <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.25} />
      </mesh>
      {/* Moving Pharmaceutical Dispatch Cartons */}
      {[0, 1, 2].map((idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            parcelRefs.current[idx] = el;
          }}
          position={[0, 0.68, 0.42]}
        >
          <boxGeometry args={[0.26, 0.22, 0.26]} />
          <meshStandardMaterial color="#6EE7B7" emissive="#10B981" emissiveIntensity={active ? 0.55 : 0.2} roughness={0.25} />
        </mesh>
      ))}
    </group>
  );
}

/** Luminous Connected Data Stream connecting all 6 stations */
function DataConduitStream() {
  const packetsRef = useRef<(THREE.Mesh | null)[]>([]);
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        STATIONS.map((s) => new THREE.Vector3(s.xPos, 0.22, 0.92)),
        false,
        "catmullrom",
        0.35,
      ),
    [],
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    packetsRef.current.forEach((m, i) => {
      if (!m) return;
      const u = (t * 0.075 + i / 16) % 1;
      const pt = curve.getPointAt(u);
      m.position.copy(pt);
    });
  });

  return (
    <group>
      <mesh>
        <tubeGeometry args={[curve, 120, 0.022, 8, false]} />
        <meshStandardMaterial color="#0D4F3B" emissive="#10B981" emissiveIntensity={0.4} roughness={0.2} />
      </mesh>
      {Array.from({ length: 16 }).map((_, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            packetsRef.current[idx] = el;
          }}
        >
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshStandardMaterial color="#D1FAE5" emissive="#10B981" emissiveIntensity={1.6} />
        </mesh>
      ))}
    </group>
  );
}

function StationSpriteMarker({
  label,
  index,
  xPos,
  active,
  onSelect,
}: {
  label: string;
  index: number;
  xPos: number;
  active: boolean;
  onSelect: () => void;
}) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 420;
    c.height = 92;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);

    ctx.fillStyle = active ? "#10B981" : "rgba(7, 18, 14, 0.92)";
    ctx.beginPath();
    ctx.roundRect(8, 10, c.width - 16, c.height - 20, 36);
    ctx.fill();

    ctx.lineWidth = active ? 4 : 2.5;
    ctx.strokeStyle = active ? "#D1FAE5" : "rgba(255, 255, 255, 0.35)";
    ctx.stroke();

    ctx.fillStyle = active ? "#07120E" : "#D1FAE5";
    ctx.font = "700 28px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`0${index + 1} · ${label}`, c.width / 2, c.height / 2 + 1);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [label, index, active]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <sprite
      position={[xPos, 2.04, 0.2]}
      scale={active ? [1.95, 0.42, 1] : [1.72, 0.37, 1]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={() => {
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
      }}
    >
      <spriteMaterial key={texture.uuid} map={texture} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

/** Smooth Camera Controller + Interactive 3D Hotspots */
function CampusScene({
  activeIdx,
  onSelectIdx,
}: {
  activeIdx: number;
  onSelectIdx: (idx: number) => void;
}) {
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);
  const userDragging = useRef(false);
  const { camera } = useThree();
  const desiredCam = useRef(new THREE.Vector3(...STATIONS[0].camPos));
  const desiredTarget = useRef(new THREE.Vector3(...STATIONS[0].lookAt));

  useEffect(() => {
    const st = STATIONS[activeIdx] ?? STATIONS[0];
    desiredCam.current.set(...st.camPos);
    desiredTarget.current.set(...st.lookAt);
  }, [activeIdx]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!userDragging.current && controlsRef.current) {
      camera.position.lerp(desiredCam.current, dt * 5.2);
      controlsRef.current.target.lerp(desiredTarget.current, dt * 6.0);
      controlsRef.current.update();
    }
  });

  return (
    <>
      <color attach="background" args={["#0A1E18"]} />
      <fog attach="fog" args={["#0A1E18", 16, 40]} />
      <ambientLight intensity={0.85} color="#FFFFFF" />
      <directionalLight position={[8, 12, 10]} intensity={1.7} color="#FFFFFF" />
      <directionalLight position={[-10, 6, 8]} intensity={1.1} color="#10B981" />
      <pointLight position={[STATIONS[activeIdx].xPos, 3.4, 2.2]} intensity={2.2} distance={10} color="#6EE7B7" />

      {/* Grounded Clinical Campus Floor + Grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[48, 18]} />
        <meshStandardMaterial color="#0D261F" roughness={0.42} metalness={0.28} />
      </mesh>
      <gridHelper args={[44, 44, "#10B981", "#14382E"]} position={[0, 0.002, 0]} />

      <ReceptionStation x={STATIONS[0].xPos} active={activeIdx === 0} />
      <DoctorStation x={STATIONS[1].xPos} active={activeIdx === 1} />
      <LabStation x={STATIONS[2].xPos} active={activeIdx === 2} />
      <MriStation x={STATIONS[3].xPos} active={activeIdx === 3} />
      <HospitalPharmacyStation x={STATIONS[4].xPos} active={activeIdx === 4} />
      <DistributionStation x={STATIONS[5].xPos} active={activeIdx === 5} />

      <DataConduitStream />
      <Sparkles count={45} scale={[30, 4, 8]} size={2} speed={0.25} opacity={0.45} color="#6EE7B7" />

      {/* Interactive 3D Floating Hotspot Sprite Badges (pure WebGL, zero ReactDOM root leaks) */}
      {STATIONS.map((s, idx) => (
        <StationSpriteMarker
          key={s.id}
          label={s.label}
          index={idx}
          xPos={s.xPos}
          active={idx === activeIdx}
          onSelect={() => onSelectIdx(idx)}
        />
      ))}

      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.08}
        enablePan={false}
        minDistance={3.2}
        maxDistance={10.5}
        minPolarAngle={0.45}
        maxPolarAngle={Math.PI / 2 - 0.08}
        onStart={() => {
          userDragging.current = true;
        }}
        onEnd={() => {
          window.setTimeout(() => {
            userDragging.current = false;
          }, 2600);
        }}
      />
    </>
  );
}

export function Ecosystem3DStage() {
  const t = useT();
  const lang = useLang();
  const [activeIdx, setActiveIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);

  const active = STATIONS[activeIdx] ?? STATIONS[0];
  const stageContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoPlay) return;
    if (typeof window === "undefined" || window.innerWidth < 1024) return;
    const el = stageContainerRef.current;
    if (!el) return;

    let raf = 0;
    const syncScrollStation = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      if (r.top < vh * 0.72 && r.bottom > vh * 0.28) {
        const progress = Math.max(0, Math.min(1, (vh * 0.72 - r.top) / (r.height + vh * 0.44)));
        const idx = Math.min(STATIONS.length - 1, Math.floor(progress * STATIONS.length));
        setActiveIdx((prev) => (prev === idx ? prev : idx));
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(syncScrollStation);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, [autoPlay]);

  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % STATIONS.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [autoPlay]);

  useEffect(() => {
    if (!voiceOn) return;
    const text = `${t("Step")} ${activeIdx + 1} ${t("of")} ${STATIONS.length}: ${t(active.title)}. ${t(active.description)} ${t(active.integrationNote)}`;
    speakNarration(text, lang);
  }, [activeIdx, voiceOn, active, lang, t]);

  useEffect(() => () => stopNarration(), []);

  const selectStation = (idx: number) => {
    setActiveIdx(idx);
  };

  const toggleVoice = () => {
    warmProductVoices();
    if (voiceOn) {
      stopNarration();
      setVoiceOn(false);
    } else {
      setVoiceOn(true);
    }
  };

  const fallback = (
    <div className="h-[460px] rounded-2xl border border-[#10B981]/30 bg-[#0A1E18] text-white p-6 flex items-center justify-center">
      <div className="max-w-lg text-center">
        <p className="text-sm font-semibold text-[#6EE7B7]">{t(active.tag)}</p>
        <h3 className="text-2xl font-bold mt-2">{t(active.title)}</h3>
        <p className="text-[#C3D3D0] mt-2">{t(active.description)}</p>
      </div>
    </div>
  );

  return (
    <div ref={stageContainerRef} data-testid="ecosystem-3d-stage" className="flex flex-col gap-4">
      {/* Station Selector Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {STATIONS.map((s, idx) => {
          const isActive = idx === activeIdx;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setAutoPlay(false);
                selectStation(idx);
              }}
              className={`group rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                isActive
                  ? "border-[#10B981] bg-[#0B2119] text-white shadow-[0_12px_28px_-12px_rgba(16,185,129,.65)]"
                  : "border-white/15 bg-white/[0.04] text-[#D1FAE5]/85 hover:border-[#10B981]/60 hover:bg-white/[0.08]"
              }`}
            >
              <span className={`block text-[11px] font-semibold site-num ${isActive ? "text-[#10B981]" : "text-[#D1FAE5]/60"}`}>
                0{idx + 1}
              </span>
              <span className="block text-[13.5px] font-semibold truncate">{t(s.label)}</span>
            </button>
          );
        })}
      </div>

      {/* Live 3D Architectural Campus Viewport */}
      <div className="relative h-[440px] sm:h-[490px] w-full rounded-3xl overflow-hidden border border-[#123C2E]/25 bg-[#0A1E18] shadow-[0_28px_70px_-28px_rgba(7,18,14,.55)]">
        <WebGLErrorBoundary fallback={fallback}>
          <Canvas
            dpr={[1, 1.75]}
            camera={{ position: STATIONS[0].camPos, fov: 42 }}
            gl={{ antialias: true, powerPreference: "high-performance" }}
            className="w-full h-full block"
          >
            <CampusScene activeIdx={activeIdx} onSelectIdx={selectStation} />
          </Canvas>
        </WebGLErrorBoundary>

        {/* Top-Left Live HUD Badge + Top-Right Interactive Controls */}
        <div className="pointer-events-none absolute inset-x-4 top-4 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#07120E]/85 backdrop-blur px-3.5 py-1.5 text-[12.5px] font-semibold text-[#D1FAE5]">
            <Compass size={14} className="text-[#10B981]" />
            {t("Live Interactive 3D Campus · Drag to Orbit")}
          </span>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer ${
                autoPlay
                  ? "border-[#10B981] bg-[#10B981] text-[#07120E]"
                  : "border-white/20 bg-[#07120E]/85 text-white hover:border-[#10B981]"
              }`}
            >
              {autoPlay ? <Pause size={13} /> : <Play size={13} />}
              {autoPlay ? t("Pause Tour") : t("Auto-Play Tour")}
            </button>

            <button
              type="button"
              onClick={toggleVoice}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer ${
                voiceOn
                  ? "border-[#10B981] bg-[#D1FAE5] text-[#123C2E]"
                  : "border-white/20 bg-[#07120E]/85 text-white hover:border-[#10B981]"
              }`}
            >
              {voiceOn ? <Volume2 size={13} /> : <VolumeX size={13} />}
              {voiceOn ? t("Voice On") : t("Voice Guide")}
            </button>

            <button
              type="button"
              onClick={() => setActiveIdx(0)}
              aria-label={t("Reset 3D camera")}
              className="size-8 rounded-full border border-white/20 bg-[#07120E]/85 text-white hover:border-[#10B981] inline-flex items-center justify-center cursor-pointer"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Station Detail Card synced with 3D Viewport */}
      <div className="rounded-2xl border border-white/15 bg-[#0B2119]/90 p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="max-w-[740px]">
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-[#D1FAE5]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] text-[#07120E] px-3 py-1">
              <Navigation size={13} aria-hidden />
              {t(active.tag)}
            </span>
            <span className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[#D1FAE5]/85">
              {t(active.productName)}
            </span>
          </div>
          <h3 className="mt-3 text-[24px] leading-[1.2] font-bold text-white site-display">
            {t(active.title)}
          </h3>
          <p className="mt-2 m-0 text-[16px] leading-[1.6] text-[#D1FAE5]/80">
            {t(active.description)}
          </p>
          <p className="mt-2 m-0 text-[14px] font-medium text-[#10B981]">
            {t(active.integrationNote)}
          </p>
        </div>

        <Link
          href={active.productHref}
          className="home-magnetic inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#10B981] text-[#07120E] text-[14.5px] font-bold hover:bg-[#D1FAE5] hover:text-[#07120E] transition-colors whitespace-nowrap self-start lg:self-center"
        >
          {t("Explore Product")}
          <ArrowRight size={15} aria-hidden />
        </Link>
      </div>
    </div>
  );
}
