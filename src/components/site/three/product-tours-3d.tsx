"use client";
import { useCallback, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Layers, MonitorPlay, ShieldCheck } from "lucide-react";
import type * as ThreeTypes from "three";
import { useLang, useT } from "@/lib/i18n-client";
import {
  buildConsultationSuite,
  buildDiagnosticLabBench,
  buildDistributionWarehouseBay,
  buildHospitalPharmacyBay,
  buildHospitalShell,
  buildMriImagingRoom,
  buildReceptionDesk,
  buildRetailChemistStation,
  createSharedPBR,
  type SceneAnimHandles,
} from "./medical-models";
import { type CameraHotspot, ThreeStage } from "./three-stage";

type THREE = typeof ThreeTypes;

interface ProductTourSpot extends CameraHotspot {
  moduleName: string;
  previewImage?: string;
  previewAlt?: string;
  highlights: string[];
  actionLabel?: string;
  actionHref?: string;
}

/** Shared accessible layout wrapping a product's PBR 3D viewport + module selector + authentic UI inspection card. */
function ProductTour3DShell({
  eyebrowText,
  heading,
  leadText,
  spots,
  buildScene,
  fallbackImage,
  disclosure,
  ariaLabel,
  darkSection = false,
}: {
  eyebrowText: string;
  heading: string;
  leadText: string;
  spots: ProductTourSpot[];
  buildScene: (THREE: THREE, scene: ThreeTypes.Scene) => SceneAnimHandles;
  fallbackImage: string;
  disclosure?: string;
  ariaLabel: string;
  darkSection?: boolean;
}) {
  const t = useT();
  const [activeId, setActiveId] = useState(spots[0].id);
  const active = spots.find((s) => s.id === activeId) ?? spots[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 max-w-[780px]">
        <span className={`inline-flex items-center gap-1.5 text-[13.5px] font-semibold uppercase tracking-wider ${darkSection ? "text-[#8FD3C6]" : "text-[var(--s-brand)]"}`}>
          <Layers size={15} aria-hidden />
          {t(eyebrowText)}
        </span>
        <h2 className={`site-display m-0 text-[clamp(30px,4vw,48px)] ${darkSection ? "text-white" : "text-[var(--s-ink)]"}`}>
          {t(heading)}
        </h2>
        <p className={`m-0 text-[16.5px] leading-[1.6] ${darkSection ? "text-[#C3D3D0]" : "text-[var(--s-ink-2)]"}`}>
          {t(leadText)}
        </p>
      </div>

      {/* Interactive Station Pills */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("Interactive 3D product tour stops")}>
        {spots.map((s, idx) => {
          const on = s.id === activeId;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setActiveId(s.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition-all cursor-pointer border ${
                on
                  ? "bg-[var(--s-brand)] text-white border-[var(--s-brand)] shadow-sm"
                  : darkSection
                    ? "bg-white/[.06] text-[#D3E2DF] border-white/15 hover:bg-white/[.12]"
                    : "bg-white text-[var(--s-ink-2)] border-[var(--s-line)] hover:border-[var(--s-brand)] hover:text-[var(--s-ink)]"
              }`}
            >
              <span className={`site-num text-[11.5px] ${on ? "text-[#8FF0DD]" : darkSection ? "text-[#5EEAD4]" : "text-[var(--s-brand)]"}`}>
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span>{t(s.label)}</span>
            </button>
          );
        })}
      </div>

      {/* Main 3D Stage + Authentic Interface Panel */}
      <div className="grid gap-6 min-[1040px]:grid-cols-12 items-stretch">
        <div className="min-[1040px]:col-span-7">
          <ThreeStage
            buildScene={buildScene}
            hotspots={spots}
            activeId={activeId}
            onSelect={setActiveId}
            fallbackImage={fallbackImage}
            fallbackAlt={t(active.title)}
            heightClass="h-[340px] min-[640px]:h-[420px] min-[1040px]:h-[470px]"
            ariaLabel={t(ariaLabel)}
          />
        </div>

        <div
          className={`min-[1040px]:col-span-5 rounded-2xl border p-5 min-[640px]:p-6 flex flex-col gap-4 ${
            darkSection ? "border-white/15 bg-[#061817]/90 text-white" : "border-[var(--s-line)] bg-white text-[var(--s-ink)] shadow-sm"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${darkSection ? "bg-white/10 text-[#8FF0DD]" : "bg-[var(--s-brand-tint)] text-[var(--s-brand)]"}`}>
              {t(active.tag)}
            </span>
            <span className={`text-[12.5px] font-medium ${darkSection ? "text-[#9FB5B1]" : "text-[var(--s-muted)]"}`}>
              {t(active.moduleName)}
            </span>
          </div>

          <h3 className="m-0 text-[21px] font-semibold tracking-[-.01em]">{t(active.title)}</h3>
          <p className={`m-0 text-[14.5px] leading-[1.55] ${darkSection ? "text-[#D3E2DF]" : "text-[var(--s-ink-2)]"}`}>
            {t(active.description)}
          </p>

          {active.previewImage ? (
            <div className="relative overflow-hidden rounded-xl border border-[var(--s-line)] bg-[var(--s-soft)] aspect-[16/9]">
              <Image
                src={active.previewImage}
                alt={t(active.previewAlt ?? active.title)}
                fill
                sizes="(max-width: 1040px) 100vw, 460px"
                className="object-cover object-top"
              />
            </div>
          ) : null}

          <ul className="m-0 p-0 list-none flex flex-col gap-2">
            {active.highlights.map((h) => (
              <li key={h} className={`flex items-start gap-2 text-[14px] ${darkSection ? "text-[#D3E2DF]" : "text-[var(--s-ink-2)]"}`}>
                <Check size={16} aria-hidden className={`${darkSection ? "text-[#4ADE80]" : "text-[var(--s-brand)]"} mt-[3px] flex-none`} />
                <span>{t(h)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-auto pt-2 flex flex-col gap-2">
            {active.actionHref && active.actionLabel ? (
              <Link
                href={active.actionHref}
                className="site-link-arrow inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg bg-[var(--s-brand)] text-white text-[14.5px] font-semibold hover:bg-[var(--s-brand-ink)] hover:text-white transition-colors"
              >
                <MonitorPlay size={16} aria-hidden />
                {t(active.actionLabel)}
                <ArrowRight size={16} aria-hidden />
              </Link>
            ) : null}
            {disclosure ? (
              <p className={`m-0 text-[12px] leading-[1.45] flex items-start gap-1.5 ${darkSection ? "text-[#9FB5B1]" : "text-[var(--s-muted)]"}`}>
                <ShieldCheck size={14} aria-hidden className="flex-none mt-0.5 text-[var(--s-brand)]" />
                <span>{t(disclosure)}</span>
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ────────────────────── PRODUCT 1: MEDORO HMS (/hospital) ────────────────────── */

const HMS_SPOTS: ProductTourSpot[] = [
  {
    id: "hms-reception",
    label: "Reception",
    tag: "Department 01",
    moduleName: "Front Desk & Queue Board",
    title: "Hospital Reception & Queue Display",
    description: "Manage walk-in arrivals, doctor session tokens, and multi-unit waiting room TV boards in real time.",
    previewImage: "/hms/live-demo-overview.webp",
    previewAlt: "Medoro HMS hospital overview screen",
    highlights: ["Live OPD queue tokens across consultation rooms", "Visit check-in & department routing", "Priority & emergency triage flagging"],
    actionLabel: "Open live hospital demo",
    actionHref: "/hospital/demo",
    camPos: [-1.4, 2.1, 4.7],
    lookAt: [0.1, 1.15, -0.3],
    pinPos: [0.15, 1.55, 0.25],
  },
  {
    id: "hms-registration",
    label: "Registration",
    tag: "Department 02",
    moduleName: "UHID & ABAC Intake",
    title: "Patient UHID & Digital Record Registration",
    description: "Issue unified hospital UHIDs once so clinical orders, lab samples, billing folios, and patient cards stay synchronized.",
    previewImage: "/hms/live-demo-overview.webp",
    previewAlt: "Medoro HMS overview showing UHID registration button",
    highlights: ["Single lifetime UHID across visits", "QR patient portal & emergency contact lookup", "DPDP consent recording and audit logs"],
    actionLabel: "Launch Reception demo role",
    actionHref: "/hospital/demo",
    camPos: [1.3, 2.0, 3.6],
    lookAt: [0.3, 1.2, -0.1],
    pinPos: [-0.8, 1.35, 0.35],
  },
  {
    id: "hms-consult",
    label: "Doctor Consultation",
    tag: "Department 03",
    moduleName: "Doctor Desk & EHR",
    title: "OPD Consultation & Signed e-Prescription",
    description: "Doctors review active queues, patient allergy flags, previous SOAP notes, and sign allergy-checked e-Prescriptions.",
    previewImage: "/hms/live-demo-overview.webp",
    previewAlt: "Medoro HMS clinical overview",
    highlights: ["Structured SOAP notes & ICD coding", "e-Prescription order entry with drug interaction cues", "One-click lab, radiology & IPD admission requests"],
    actionLabel: "Try Doctor Desk in live demo",
    actionHref: "/hms/portal/doctor",
    camPos: [4.6, 2.0, 3.5],
    lookAt: [5.6, 1.15, -0.45],
    pinPos: [5.35, 1.48, -0.35],
  },
  {
    id: "hms-exam",
    label: "Examination",
    tag: "Department 04",
    moduleName: "Patient Exam & Vitals",
    title: "Clinical Vitals & Examination Suite",
    description: "Record blood pressure, HR, SpO2, temperature, and nursing triage notes directly on the patient encounter timeline.",
    previewImage: "/hms/live-demo-overview.webp",
    previewAlt: "Clinical patient examination overview",
    highlights: ["Real-time nursing vitals & triage documentation", "MAR medication administration schedule", "Seamless handoff into IPD ward or ICU bed management"],
    actionLabel: "Explore Nurse & Ward tools",
    actionHref: "/hospital/demo",
    camPos: [6.8, 2.15, 2.9],
    lookAt: [7.2, 0.95, -1.7],
    pinPos: [7.2, 1.25, -1.6],
  },
  {
    id: "hms-lab",
    label: "Laboratory",
    tag: "Department 05",
    moduleName: "Diagnostic LIS",
    title: "Barcoded Clinical Pathology Laboratory",
    description: "Track sample collection, phlebotomy barcodes, biochemistry analyzer queues, and path-verified results without paper re-entry.",
    previewImage: "/hms/live-demo-overview.webp",
    previewAlt: "Medoro HMS Laboratory module",
    highlights: ["Barcode sample lifecycle & analyzer queues", "Critical value flagging & pathologist sign-off", "Auto-posts validated charges to patient billing"],
    actionLabel: "Open Laboratory demo",
    actionHref: "/hospital/demo",
    camPos: [10.8, 1.95, 3.3],
    lookAt: [12.0, 1.15, -0.8],
    pinPos: [12.0, 1.65, -0.8],
  },
  {
    id: "hms-radiology",
    label: "Radiology & MRI",
    tag: "Department 06",
    moduleName: "Radiology RIS & Modalities",
    title: "MRI, CT & Digital Imaging Department",
    description: "Coordinate X-Ray, CT, MRI, and Ultrasound modality scheduling alongside clinician orders and radiology reporting.",
    previewImage: "/hms/live-demo-overview.webp",
    previewAlt: "Medoro HMS Radiology & Imaging workflow",
    highlights: ["Modality slot scheduling & protocol queues", "RIS structured impression drafting", "Synced OT, ICU & OPD image status"],
    actionLabel: "Inspect HMS modules",
    actionHref: "#features",
    camPos: [16.2, 2.15, 4.3],
    lookAt: [18.3, 1.25, -0.7],
    pinPos: [18.3, 2.25, -1.1],
  },
  {
    id: "hms-pharmacy",
    label: "Pharmacy",
    tag: "Department 07",
    moduleName: "Hospital Dispensary & FEFO",
    title: "In-House Hospital Pharmacy & Dispensary",
    description: "Dispense inpatient and OPD prescriptions with strict FEFO batch picking, Schedule H1 registers, and zero stock discrepancies.",
    previewImage: "/hms/live-demo-overview.webp",
    previewAlt: "Medoro HMS Hospital Pharmacy",
    highlights: ["Live prescription queue from Doctor Desk", "FEFO earliest-expiry-first picking controls", "Ward stock indents & Schedule H1 logs"],
    actionLabel: "See Medoro PharmaFlow",
    actionHref: "/pharmaflow",
    camPos: [22.8, 2.25, 4.3],
    lookAt: [24.0, 1.2, -0.2],
    pinPos: [24.0, 2.2, -0.25],
  },
  {
    id: "hms-admin",
    label: "Administration",
    tag: "Department 08",
    moduleName: "Command Centre & TPA",
    title: "Hospital Administration, Command Centre & Billing",
    description: "Monitor bed occupancy, daily OPD/IPD collections, TPA insurance claims, ABAC permissions, and hybrid server health.",
    previewImage: "/hms/live-demo-overview.webp",
    previewAlt: "Medoro HMS Command Centre dashboard",
    highlights: ["Unified OPD/IPD billing & TPA claims", "Role-scoped ABAC access & immutable audit trails", "Real-time multi-unit hospital analytics"],
    actionLabel: "Open Command Centre",
    actionHref: "/hms/command-centre",
    camPos: [4.2, 2.9, 6.2],
    lookAt: [12.0, 1.4, -0.5],
    pinPos: [10.0, 2.35, -0.6],
  },
];

export function Hms3DWalkthrough() {
  const buildScene = useCallback((THREE: THREE, scene: ThreeTypes.Scene): SceneAnimHandles => {
    const mats = createSharedPBR(THREE);
    const anim: SceneAnimHandles = {};
    scene.add(buildHospitalShell(THREE, mats, 38, 11.5, 12));
    scene.add(buildReceptionDesk(THREE, mats, 0, 0));
    scene.add(buildConsultationSuite(THREE, mats, 6, 0));
    scene.add(buildDiagnosticLabBench(THREE, mats, anim, 12, 0));
    scene.add(buildMriImagingRoom(THREE, mats, anim, 18, 0));
    scene.add(buildHospitalPharmacyBay(THREE, mats, 24, 0));
    return anim;
  }, []);

  return (
    <ProductTour3DShell
      eyebrowText="Interactive 3D Hospital Walkthrough"
      heading="Explore every hospital department in 3D before opening the demo."
      leadText="Click any 3D hotspot inside the architectural hospital corridor or pick a department below to see the hardware, clinical workflow, and corresponding Medoro HMS dashboard."
      spots={HMS_SPOTS}
      buildScene={buildScene}
      fallbackImage="/hms/live-demo-overview.webp"
      disclosure="Screenshot shown is from Medoro Demo Hospital using fictional sample data; live HMS operational screens run in the demo portal."
      ariaLabel="Interactive 3D Medoro HMS multi-department hospital walkthrough"
    />
  );
}

/* ────────────── PRODUCT 2: MEDORO HOSPITAL AUTOMATION (/hospital/automation) ────────────── */

const AUTOMATION_SPOTS: ProductTourSpot[] = [
  {
    id: "auto-1",
    label: "1. Opens WhatsApp",
    tag: "Step 01 · Intake",
    moduleName: "Patient Channel",
    title: "Patient initiates conversation on WhatsApp",
    description: "No extra mobile app needed. Patients message the hospital’s official WhatsApp number directly from home.",
    highlights: ["Works on official WhatsApp Business Platform webhooks", "No app download required for patients", "Tenant-isolated consent logging"],
    actionLabel: "Try WhatsApp Demo below",
    actionHref: "#live-demo",
    camPos: [-1.4, 2.05, 4.6],
    lookAt: [0.0, 1.05, 0.2],
    pinPos: [-0.4, 1.5, 0.45],
  },
  {
    id: "auto-2",
    label: "2. Requests Booking",
    tag: "Step 02 · Discovery",
    moduleName: "Department Selection",
    title: "Structured department & specialty selection",
    description: "Interactive WhatsApp list replies guide patients cleanly to Cardiology, Orthopaedics, General Medicine, or Diagnostics.",
    highlights: ["Zero free-text confusion", "Supports hospital-approved specialties", "Opt-out & session state safeguards"],
    actionLabel: "Launch interactive scenario",
    actionHref: "#live-demo",
    camPos: [1.5, 2.1, 4.1],
    lookAt: [0.2, 1.25, -0.4],
    pinPos: [0.35, 1.5, -0.05],
  },
  {
    id: "auto-3",
    label: "3. Live Slots Shown",
    tag: "Step 03 · HMS Sync",
    moduleName: "Slot Engine",
    title: "Available doctors and open time slots",
    description: "Reads physician schedules so only genuinely open time windows are offered to the patient.",
    highlights: ["Real-time schedule consultation slots", "Prevents double-booked timeslots", "Configurable consultation duration"],
    actionLabel: "Inspect live calendar grid",
    actionHref: "#live-demo",
    camPos: [4.6, 2.05, 3.6],
    lookAt: [5.6, 1.15, -0.45],
    pinPos: [5.4, 1.48, -0.38],
  },
  {
    id: "auto-4",
    label: "4. Booking Confirmed",
    tag: "Step 04 · Allocation",
    moduleName: "Appointment Lock",
    title: "Instant atomic booking & confirmation card",
    description: "Confirms the appointment against hospital records and issues a structured Booking Reference (e.g. MED-20261215-001).",
    highlights: ["Transaction-safe slot reservation", "Duplicate booking prevention", "Immediate WhatsApp confirmation receipt"],
    actionLabel: "Test booking confirmation",
    actionHref: "#live-demo",
    camPos: [5.5, 1.9, 3.1],
    lookAt: [6.0, 1.15, -0.45],
    pinPos: [6.05, 1.42, -0.42],
  },
  {
    id: "auto-5",
    label: "5. Reminders Sent",
    tag: "Step 05 · Reminders",
    moduleName: "Template Scheduler",
    title: "Automated pre-visit WhatsApp reminders",
    description: "Sends approved reminders (e.g. 24h or 2h prior) with interactive Reschedule or Cancel quick replies.",
    highlights: ["Reduces no-shows and missed OPD visits", "Hospital-configured reminder intervals", "One-tap confirm or reschedule actions"],
    camPos: [0.0, 2.4, 5.2],
    lookAt: [0.0, 1.5, -2.5],
    pinPos: [0.0, 2.3, -3.1],
  },
  {
    id: "auto-6",
    label: "6. Live Queue Update",
    tag: "Step 06 · OPD Flow",
    moduleName: "Waiting Token Tracker",
    title: "Live queue number & waiting-time updates",
    description: "Patients check their live token (e.g. A-012) vs current consultation number on WhatsApp alongside the hospital TV display.",
    highlights: ["Synchronized with waiting room display board", "Shows patients ahead & estimated wait", "Relieves front-desk crowd queries"],
    camPos: [0.4, 1.95, 3.4],
    lookAt: [0.35, 1.32, -0.05],
    pinPos: [0.35, 1.38, -0.05],
  },
  {
    id: "auto-7",
    label: "7. Diagnostics & MRI",
    tag: "Step 07 · Lab & RIS",
    moduleName: "Imaging & Test Booking",
    title: "MRI, CT, X-Ray & pathology test scheduling",
    description: "Guides patients through body region, diagnostic centre slot, and hospital-approved scan preparation notes.",
    highlights: ["CBC, HbA1c, MRI, CT & Ultrasound booking", "Hospital-approved preparation notes only", "Modality capacity protection"],
    camPos: [16.2, 2.15, 4.3],
    lookAt: [18.3, 1.25, -0.6],
    pinPos: [18.3, 2.2, -1.1],
  },
  {
    id: "auto-8",
    label: "8. Report Ready Alert",
    tag: "Step 08 · Lab Sign-Off",
    moduleName: "Pathology Validation",
    title: "Verified laboratory report ready notification",
    description: "Once laboratory verification completes inside the diagnostic department, a secure report-ready alert is dispatched.",
    highlights: ["Triggered only after verified report sign-off", "No sensitive clinical values in notification preview", "Audited delivery status"],
    camPos: [10.8, 2.0, 3.3],
    lookAt: [12.0, 1.15, -0.8],
    pinPos: [12.0, 1.65, -0.8],
  },
  {
    id: "auto-9",
    label: "9. Secure Digital Report",
    tag: "Step 09 · Access Control",
    moduleName: "Expiring Report Link",
    title: "Authenticated digital report delivery",
    description: "Patients verify identity before viewing or downloading PDF reports via expiring, patient-scoped access links.",
    highlights: ["Patient-scoped & expiring access tokens", "Complete access log & DPDP alignment", "Zero publicly accessible diagnostic URLs"],
    actionLabel: "Test report OTP in demo",
    actionHref: "#live-demo",
    camPos: [12.9, 1.95, 2.9],
    lookAt: [12.95, 1.2, -0.9],
    pinPos: [12.95, 1.45, -0.9],
  },
];

export function Automation3DJourney() {
  const buildScene = useCallback((THREE: THREE, scene: ThreeTypes.Scene): SceneAnimHandles => {
    const mats = createSharedPBR(THREE);
    const anim: SceneAnimHandles = {};
    scene.add(buildHospitalShell(THREE, mats, 30, 11.5, 9));
    scene.add(buildReceptionDesk(THREE, mats, 0, 0));
    scene.add(buildConsultationSuite(THREE, mats, 6, 0));
    scene.add(buildDiagnosticLabBench(THREE, mats, anim, 12, 0));
    scene.add(buildMriImagingRoom(THREE, mats, anim, 18, 0));
    return anim;
  }, []);

  return (
    <ProductTour3DShell
      eyebrowText="Interactive 3D Patient Automation Journey"
      heading="Follow the patient journey inside a realistic 3D hospital."
      leadText="Select each of the nine automation stages below to move the 3D camera from reception and doctor scheduling through MRI imaging, LIS verification and digital report access."
      spots={AUTOMATION_SPOTS}
      buildScene={buildScene}
      fallbackImage="/site/hospital-hero-poster.webp"
      disclosure="The interactive 3D walkthrough and smartphone simulator demonstrate patient journeys; live deployment connects to official Meta Cloud API webhooks and HMS schedules once credentials are configured."
      ariaLabel="Interactive 3D hospital patient automation walkthrough"
      darkSection={false}
    />
  );
}

/* ────────────────────── PRODUCT 3: MEDORO PHARMAFLOW (/pharmaflow) ────────────────────── */

const PHARMAFLOW_SPOTS: ProductTourSpot[] = [
  {
    id: "pf-1",
    label: "1. Doctor e-Rx",
    tag: "Stage 01",
    moduleName: "Consultant Room",
    title: "Doctor generates electronic prescription",
    description: "Dr. Mehta finalizes medications inside the consultation room and signs the electronic prescription.",
    highlights: ["Allergy & salt checks completed at prescribing time", "Zero handwritten slip confusion", "Structured line items & dosage intervals"],
    camPos: [-1.4, 2.0, 3.6],
    lookAt: [-0.3, 1.15, -0.45],
    pinPos: [-0.6, 1.48, -0.38],
  },
  {
    id: "pf-2",
    label: "2. Integration Sync",
    tag: "Stage 02",
    moduleName: "HmsOutboxEvent Dispatch",
    title: "Prescription transfers via supported integration",
    description: "The signed e-Prescription publishes automatically through Medoro’s transactional outbox to the hospital pharmacy.",
    highlights: ["Transactional delivery guarantee", "Tenant-isolated pharmacy routing", "No manual paper carry-over needed"],
    camPos: [2.2, 2.15, 4.5],
    lookAt: [3.2, 1.25, -0.3],
    pinPos: [3.2, 1.45, -0.3],
  },
  {
    id: "pf-3",
    label: "3. Pickup Timing",
    tag: "Stage 03",
    moduleName: "Patient Preference",
    title: "Patient selects immediate or scheduled collection",
    description: "Patients pick whether they want medicines packed right away or scheduled after blood tests / OPD completion.",
    highlights: ["Immediate vs scheduled slot choice", "Prevents counter crowding during peak hours", "Accessible directly on WhatsApp"],
    camPos: [4.6, 2.05, 4.4],
    lookAt: [5.9, 1.15, 0.15],
    pinPos: [5.3, 1.45, 0.2],
  },
  {
    id: "pf-4",
    label: "4. Pharmacy Dashboard",
    tag: "Stage 04",
    moduleName: "Queue Intake Console",
    title: "Hospital pharmacy receives queued order",
    description: "Operators see incoming verified prescriptions ordered cleanly by priority, immediate need, or scheduled slot.",
    highlights: ["Visible on pharmacy workstation monitor", "Shows lab-hold vs ready-to-pack orders", "Batch stock availability checked automatically"],
    camPos: [4.7, 1.85, 2.8],
    lookAt: [5.3, 1.22, 0.05],
    pinPos: [5.3, 1.4, 0.05],
  },
  {
    id: "pf-5",
    label: "5. Pharmacist Verify",
    tag: "Stage 05",
    moduleName: "Clinical Verification",
    title: "Licensed pharmacist reviews & verifies prescription",
    description: "A licensed pharmacist checks dosage, substitute availability, and regulatory drug schedules before packing begins.",
    highlights: ["Mandatory clinical verification step", "Schedule H / H1 register capture", "Explicit substitute confirmation logged"],
    camPos: [5.6, 1.9, 3.1],
    lookAt: [6.0, 1.18, 0.15],
    pinPos: [6.0, 1.35, 0.15],
  },
  {
    id: "pf-6",
    label: "6. FEFO Preparation",
    tag: "Stage 06",
    moduleName: "Stock & Rack Picking",
    title: "Medicines picked from illuminated FEFO shelves",
    description: "Technicians pull exact batches expiring soonest from organized dispensary racks while blocking quarantined stock.",
    highlights: ["Earliest-expiry-first batch allocation", "Multi-bay barcoded rack picking", "Pack sealed with order & token label"],
    camPos: [6.4, 2.15, 3.4],
    lookAt: [6.6, 1.35, -2.2],
    pinPos: [6.8, 1.55, -2.2],
  },
  {
    id: "pf-7",
    label: "7. Token Notification",
    tag: "Stage 07",
    moduleName: "Queue & Messaging",
    title: "Live waiting-area display & patient alert",
    description: "Overhead token TV boards switch to GREEN (`C-014 · COUNTER 2`) while WhatsApp notifies the patient to proceed.",
    highlights: ["Overhead digital token call-out board", "WhatsApp notification delivered cleanly", "Zero unnecessary counter congestion"],
    camPos: [5.9, 2.6, 4.2],
    lookAt: [6.0, 2.65, -0.3],
    pinPos: [6.0, 2.75, -0.32],
  },
  {
    id: "pf-8",
    label: "8. Counter Collection",
    tag: "Stage 08",
    moduleName: "Collection Window",
    title: "Patient collects sealed medicines at assigned counter",
    description: "The patient steps directly up to Counter 2 with Token C-014 and collects their verified package immediately.",
    highlights: ["Express pickup lane for pre-packed orders", "Toughened glass privacy & consultation window", "Counseling instructions provided"],
    camPos: [6.9, 1.9, 3.3],
    lookAt: [6.2, 1.2, 0.25],
    pinPos: [6.3, 1.4, 0.28],
  },
  {
    id: "pf-9",
    label: "9. Bill & Dispense",
    tag: "Stage 09",
    moduleName: "Separated Dispense Guard",
    title: "Billing reconciliation & final dispensing closure",
    description: "Billing completion and physical medicine handover are tracked as auditable, separated states inside Medoro PharmaFlow.",
    highlights: ["Enforces bill vs dispense separation", "GST invoice & inventory ledger updated together", "Full prescription audit trail preserved"],
    camPos: [7.6, 2.05, 4.4],
    lookAt: [6.0, 1.15, 0.1],
    pinPos: [7.0, 1.25, 0.15],
  },
];

export function PharmaFlow3DExperience() {
  const buildScene = useCallback((THREE: THREE, scene: ThreeTypes.Scene): SceneAnimHandles => {
    const mats = createSharedPBR(THREE);
    const anim: SceneAnimHandles = {};
    scene.add(buildHospitalShell(THREE, mats, 18, 10.5, 3));
    scene.add(buildConsultationSuite(THREE, mats, 0, 0));
    scene.add(buildHospitalPharmacyBay(THREE, mats, 6, 0));
    return anim;
  }, []);

  return (
    <ProductTour3DShell
      eyebrowText="Interactive 3D Hospital Pharmacy Walkthrough"
      heading="Inspect every PharmaFlow stage in realistic 3D."
      leadText="Step through the doctor consultation room, transactional e-Prescription transfer, pharmacist console, FEFO medicine shelving and token dispensing counter."
      spots={PHARMAFLOW_SPOTS}
      buildScene={buildScene}
      fallbackImage="/site/pos.webp"
      ariaLabel="Interactive 3D Medoro PharmaFlow prescription to dispensing environment"
    />
  );
}

/* ────────────────────── PRODUCT 4: MEDORO PHARMACY (/pharmacy) ────────────────────── */

const PHARMACY_SPOTS: ProductTourSpot[] = [
  {
    id: "pharm-pos",
    label: "POS Counter",
    tag: "Module 01",
    moduleName: "Keyboard-First Billing",
    title: "High-speed retail billing counter",
    description: "F2 search, arrow keys, F9 finish—built so counter staff bill accurately during evening rush without reaching for the mouse.",
    previewImage: "/site/pos.webp",
    previewAlt: "Medoro Pharmacy POS counter billing screen",
    highlights: ["F2 → search → F9 keyboard-first billing", "Supports strip + loose tablet unit conversions", "Automatic GST rate & MRP breakdown"],
    actionLabel: "Try billing in sample store",
    actionHref: "#tour",
    camPos: [-0.9, 1.75, 2.55],
    lookAt: [-0.4, 1.28, 0.05],
    pinPos: [-0.4, 1.48, 0.08],
  },
  {
    id: "pharm-scan",
    label: "Barcode & Printer",
    tag: "Module 02",
    moduleName: "Counter Hardware",
    title: "2D barcode scanner & 80 mm thermal receipts",
    description: "Works seamlessly with off-the-shelf USB barcode guns and 80 mm thermal printers with instant WhatsApp bill sharing.",
    previewImage: "/site/pos.webp",
    previewAlt: "Barcode and thermal receipt output in Medoro Pharmacy",
    highlights: ["Zero proprietary hardware lock-in", "Instant 80 mm & A5 GST receipts", "WhatsApp PDF bill option for regulars"],
    camPos: [1.05, 1.65, 2.0],
    lookAt: [0.58, 1.12, 0.3],
    pinPos: [0.75, 1.32, 0.35],
  },
  {
    id: "pharm-expiry",
    label: "FEFO Stock & Expiry",
    tag: "Module 03",
    moduleName: "90-Day Expiry Radar",
    title: "Illuminated bays with batch & expiry control",
    description: "Every strip carries a batch and expiry date; Medoro selects earliest-expiry stock first and blocks expired strips from billing.",
    previewImage: "/site/expiry.webp",
    previewAlt: "Medoro Pharmacy 90-day expiry tracking screen",
    highlights: ["Automated FEFO batch selection", "30 / 60 / 90-day near-expiry watchlists", "Blocked selling of expired or quarantined batches"],
    camPos: [0.2, 2.1, 3.6],
    lookAt: [0.0, 1.35, -2.0],
    pinPos: [0.1, 1.55, -2.0],
  },
  {
    id: "pharm-purchase",
    label: "Purchase Bills",
    tag: "Module 04",
    moduleName: "Supplier GRN Import",
    title: "CSV / bill import with scheme & landed-cost math",
    description: "Import distributor bills directly, check free goods like 10+2 and trade discounts, and reconcile vendor dues.",
    previewImage: "/site/purchases.webp",
    previewAlt: "Medoro Pharmacy supplier purchase bill screen",
    highlights: ["Free-goods & trade scheme landed-cost math", "Instant PTR / PTS & margin verification", "Tracks distributor payables and credit notes"],
    camPos: [-1.8, 1.9, 3.2],
    lookAt: [-1.1, 1.35, -1.9],
    pinPos: [-1.25, 1.6, -2.0],
  },
  {
    id: "pharm-gst",
    label: "GST & Accounts",
    tag: "Module 05",
    moduleName: "Accounting & CA Export",
    title: "GST returns, Schedule H1 & Tally-ready ledgers",
    description: "GSTR-1 and GSTR-3B summaries, Schedule H/H1 drug registers, daily P&L, and Tally XML / Excel export.",
    previewImage: "/site/accounts.webp",
    previewAlt: "Medoro Pharmacy GST & accounting ledgers",
    highlights: ["One-click GSTR-1 & GSTR-3B computation", "Schedule H & H1 prescriber register", "Daily day-book, expenses & Tally export"],
    camPos: [1.9, 2.0, 3.4],
    lookAt: [0.1, 1.2, -0.3],
    pinPos: [0.38, 1.22, 0.25],
  },
  {
    id: "pharm-mobile",
    label: "Sync & Mobile",
    tag: "Module 06",
    moduleName: "Offline & Owner View",
    title: "Offline LAN billing & owner phone dashboard",
    description: "Billing never stalls if internet disconnects; syncs across shop counters with owner summary visibility and Drive backup.",
    previewImage: "/site/mobile-dashboard.webp",
    previewAlt: "Medoro Pharmacy mobile owner summary",
    highlights: ["Resilient offline billing on counter network", "Google Drive encrypted backups with owner key", "Real-time day sale summary on mobile"],
    camPos: [0.0, 2.5, 4.9],
    lookAt: [0.0, 1.15, -0.4],
    pinPos: [-0.9, 1.25, 0.3],
  },
];

export function Pharmacy3DExperience() {
  const lang = useLang();
  const buildScene = useCallback((THREE: THREE, scene: ThreeTypes.Scene): SceneAnimHandles => {
    const mats = createSharedPBR(THREE);
    const anim: SceneAnimHandles = {};
    scene.add(buildHospitalShell(THREE, mats, 12, 9.5, 0));
    const dashUrl = lang === "hi" ? "/site/dashboard-hi.webp" : "/site/pos.webp";
    scene.add(buildRetailChemistStation(THREE, mats, anim, dashUrl, 0, 0));
    return anim;
  }, [lang]);

  return (
    <ProductTour3DShell
      eyebrowText="Interactive 3D Chemist Environment"
      heading="Explore the pharmacy counter, scanners and FEFO bays in 3D."
      leadText="Rotate around a realistic Indian retail pharmacy workstation and click hotspots to inspect POS billing, expiry prevention, purchase import, and GST accounting."
      spots={PHARMACY_SPOTS}
      buildScene={buildScene}
      fallbackImage="/site/pos.webp"
      ariaLabel="Interactive 3D Medoro Pharmacy retail counter environment"
    />
  );
}

/* ────────────────────── PRODUCT 5: MEDORO DISTRIBUTION (/distribution) ────────────────────── */

const DIST_SPOTS: ProductTourSpot[] = [
  {
    id: "dist-storage",
    label: "Warehouse Racks",
    tag: "Operation 01",
    moduleName: "Godown & Batch Map",
    title: "Multi-tier pharmaceutical storage & bin tracking",
    description: "Track stock across racks, floors, and branches by manufacturer, batch, expiry window, and reserved order quantities.",
    previewImage: "/site/dist-dashboard.webp",
    previewAlt: "Medoro Distribution wholesale dashboard",
    highlights: ["Multi-godown inventory & bin allocation", "Real-time reserved vs free batch stock", "Slow-moving & near-expiry identification"],
    camPos: [-1.8, 2.35, 3.9],
    lookAt: [-0.2, 1.45, -1.85],
    pinPos: [0.0, 2.05, -1.8],
  },
  {
    id: "dist-coldchain",
    label: "Cold-Chain Unit",
    tag: "Operation 02",
    moduleName: "2–8°C Biologic Storage",
    title: "Temperature-controlled cold-chain storage & expiry guard",
    description: "Isolate cold-chain biologics, insulins, and vaccines with strict batch expiry alerts and supplier credit claim tracking.",
    previewImage: "/site/dist-dashboard.webp",
    previewAlt: "Wholesale cold-chain & expiry batch records",
    highlights: ["Dedicated cold-chain batch attributes", "Automated near-expiry vendor claim lists", "Zero unapproved dispatch of blocked batches"],
    camPos: [3.2, 2.0, 2.8],
    lookAt: [3.2, 1.35, -1.6],
    pinPos: [3.2, 2.15, -1.4],
  },
  {
    id: "dist-billing",
    label: "Wholesale Billing",
    tag: "Operation 03",
    moduleName: "GST & E-Invoicing",
    title: "High-volume wholesale billing desk",
    description: "Generate GST wholesale invoices with party-wise rate slabs, free-goods schemes (10+2), CD deductions, and IRN e-invoicing.",
    previewImage: "/site/dist-dashboard.webp",
    previewAlt: "Medoro Distribution wholesale invoice dashboard",
    highlights: ["Party-tiered PTR, PTS & scheme pricing", "Built-in IRN / e-Invoice & e-Way bill readiness", "Fast multi-line invoice entry"],
    camPos: [-4.1, 1.85, 2.9],
    lookAt: [-2.9, 1.2, 0.45],
    pinPos: [-2.9, 1.48, 0.45],
  },
  {
    id: "dist-picking",
    label: "Picking & Allocation",
    tag: "Operation 04",
    moduleName: "Godown Pick Lists",
    title: "Guided batch picking & rack packing",
    description: "Order items group cleanly into godown picking sheets sorted by shelf location and earliest expiry so pickers never pack wrong batches.",
    previewImage: "/site/dist-mobile-dashboard.webp",
    previewAlt: "Godown mobile picking workflow",
    highlights: ["Godown phone batch-by-batch picking lists", "Barcode confirmation before sealing carton", "Partial fill & backorder control"],
    camPos: [0.2, 2.0, 3.8],
    lookAt: [0.0, 1.0, 0.4],
    pinPos: [0.2, 1.15, 0.65],
  },
  {
    id: "dist-dispatch",
    label: "Dispatch & Delivery",
    tag: "Operation 05",
    moduleName: "Route Conveyor",
    title: "Carton dispatch conveyor & beat delivery tracking",
    description: "Group packed boxes by beat/route, record driver handoff, and verify cash, cheque, or UPI collection on delivery.",
    previewImage: "/site/dist-mobile-dashboard.webp",
    previewAlt: "Route delivery & collection tracking",
    highlights: ["Beat-wise dispatch manifests & challans", "Driver proof-of-delivery & UPI/cheque capture", "Instant office ledger reconciliation"],
    camPos: [2.2, 1.9, 3.3],
    lookAt: [0.4, 0.95, 0.65],
    pinPos: [1.3, 1.18, 0.65],
  },
  {
    id: "dist-credit",
    label: "Credit & Portal",
    tag: "Operation 06",
    moduleName: "Chemist Self-Order",
    title: "Credit limit controls & free chemist ordering portal",
    description: "Enforce credit limits and overdue blocks automatically while giving chemists a self-service portal for reorders and ledgers.",
    previewImage: "/site/dist-mobile-dashboard.webp",
    previewAlt: "Distributor chemist ordering & receivables app",
    highlights: ["Party credit ceiling & bill-aging locks", "24/7 self-service ordering portal for chemists", "Automated outstanding & cheque reminders"],
    camPos: [0.0, 2.8, 5.4],
    lookAt: [0.0, 1.15, -0.5],
    pinPos: [-1.8, 1.45, -1.6],
  },
];

export function Distribution3DExperience() {
  const lang = useLang();
  const buildScene = useCallback((THREE: THREE, scene: ThreeTypes.Scene): SceneAnimHandles => {
    const mats = createSharedPBR(THREE);
    const anim: SceneAnimHandles = {};
    scene.add(buildHospitalShell(THREE, mats, 16, 10.5, 0));
    scene.add(buildDistributionWarehouseBay(THREE, mats, anim, 0, 0));
    return anim;
  }, []);

  const fallback = lang === "hi" ? "/site/dist-dashboard-hi.webp" : "/site/dist-dashboard.webp";

  return (
    <ProductTour3DShell
      eyebrowText="Interactive 3D Warehouse & Dispatch Tour"
      heading="Walk through a pharmaceutical godown and dispatch desk in 3D."
      leadText="Rotate and inspect multi-tier batch racking, cold-chain vaccine chillers, wholesale billing terminals, and route dispatch operations synced with real Medoro Distribution views."
      spots={DIST_SPOTS}
      buildScene={buildScene}
      fallbackImage={fallback}
      ariaLabel="Interactive 3D Medoro Distribution warehouse environment"
    />
  );
}
