import { requireHmsCtx } from "@/domain/hms/next-context";
import { getOrgForTenant } from "@/domain/hms/context";
import { db } from "@/server/db";
import { HmsShell, type HmsNavItem } from "@/components/hms/hms-shell";

export const dynamic = "force-dynamic";

export default async function HmsLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireHmsCtx({ allowUninitialized: true });
  const [org, user, hospitalCount] = await Promise.all([
    getOrgForTenant(db, ctx.tenantId),
    db.user.findUnique({ where: { id: ctx.userId }, select: { email: true } }),
    db.hospital.count({ where: { tenantId: ctx.tenantId, active: true } }),
  ]);

  const candidates: (HmsNavItem & { show: boolean })[] = [
    {
      id: "overview",
      href: "/hms",
      label: "Hospital Overview",
      abbr: "Home",
      group: "Clinical",
      sub: "Units, capacity & clinical summary",
      show: true,
    },
    {
      id: "patients",
      href: "/hms/patients",
      label: "Patients & EHR",
      abbr: "Patients",
      group: "Clinical",
      sub: "UHID, duplicate merge, QR & consents",
      show: ctx.hmsPerms.has("hms.patient.view"),
    },
    {
      id: "opd",
      href: "/hms/opd",
      label: "OPD & Queue",
      abbr: "OPD",
      group: "Clinical",
      sub: "Appointments, tokens & priority queue",
      show: ctx.hmsPerms.has("hms.opd.view"),
    },
    {
      id: "opd_display",
      href: "/hms/opd/display",
      label: "Queue Display",
      abbr: "Board",
      group: "Clinical",
      sub: "Waiting room TV display board",
      show: ctx.hmsPerms.has("hms.opd.view"),
    },
    {
      id: "doctor_desk",
      href: "/hms/doctor-desk",
      label: "Doctor Desk",
      abbr: "Desk",
      group: "Clinical",
      sub: "SOAP notes, diagnoses, e-Rx & orders",
      show: ctx.hmsPerms.has("hms.encounter.write") || ctx.hmsPerms.has("hms.opd.view"),
    },
    {
      id: "ipd",
      href: "/hms/ipd",
      label: "IPD, ICU & ER",
      abbr: "IPD/ER",
      group: "Clinical",
      sub: "Beds, emergency MLC, vitals & MAR",
      show: ctx.hmsPerms.has("hms.ipd.view"),
    },
    {
      id: "lis",
      href: "/hms/lis",
      label: "Lab (LIS)",
      abbr: "LIS",
      group: "Diagnostics & Rx",
      sub: "Sample barcodes, QC & verified reports",
      show: ctx.hmsPerms.has("hms.lis.view"),
    },
    {
      id: "clinical_ops",
      href: "/hms/clinical-ops",
      label: "RIS / OT / Blood",
      abbr: "OT/RIS",
      group: "Diagnostics & Rx",
      sub: "DICOM PACS, surgery checklist & blood",
      show: ctx.hmsPerms.has("hms.ris.view") || ctx.hmsPerms.has("hms.ot.view") || ctx.hmsPerms.has("hms.bloodbank.view"),
    },
    {
      id: "pharmacy",
      href: "/hms/pharmacy",
      label: "Hospital Pharmacy",
      abbr: "Pharma",
      group: "Diagnostics & Rx",
      sub: "Rx queue, FEFO batches & H1 register",
      show: ctx.hmsPerms.has("hms.pharmacy.view"),
    },
    {
      id: "pharmaflow",
      href: "/pharmacy/dashboard",
      label: "PharmaFlow",
      abbr: "Flow",
      group: "Diagnostics & Rx",
      sub: "Bookings, queue, counters & tracking",
      show: ctx.hmsPerms.has("hms.pharmaflow.view"),
    },
    {
      id: "billing",
      href: "/hms/billing",
      label: "Billing & Beneficiaries",
      abbr: "Billing",
      group: "Operations & Finance",
      sub: "Invoices, tariffs, TPA & employee cover",
      show: ctx.hmsPerms.has("hms.billing.view") || ctx.hmsPerms.has("hms.beneficiary.manage"),
    },
    {
      id: "services",
      href: "/hms/services",
      label: "Stores, HRMS & Support",
      abbr: "Stores",
      group: "Operations & Finance",
      sub: "Non-pharma stock, CSSD, BMW & MRD",
      show: ctx.hmsPerms.has("hms.services.manage") || ctx.hmsPerms.has("hms.stores.manage") || ctx.hmsPerms.has("hms.grievance.manage"),
    },
    {
      id: "command_centre",
      href: "/hms/command-centre",
      label: "Command Centre & AI",
      abbr: "Command",
      group: "Operations & Finance",
      sub: "Live metrics, draft AI & hybrid sync",
      show: ctx.hmsPerms.has("hms.command.view") || ctx.hmsPerms.has("hms.ai.use") || ctx.hmsPerms.has("hms.sync.manage"),
    },
    {
      id: "doctors",
      href: "/hms/doctors",
      label: "Doctors Directory",
      abbr: "Doctors",
      group: "Governance & Portals",
      sub: "NMC credentials & OPD schedules",
      show: ctx.hmsPerms.has("hms.doctor.view"),
    },
    {
      id: "admin",
      href: "/hms/admin",
      label: "Admin & IAM",
      abbr: "Admin",
      group: "Governance & Portals",
      sub: "Hospitals, ABAC scopes & break-glass",
      show: ctx.hmsPerms.has("hms.hospital.manage") || ctx.hmsPerms.has("hms.audit.view"),
    },
    {
      id: "doctor_portal",
      href: "/hms/portal/doctor",
      label: "Doctor Portal",
      abbr: "Dr Portal",
      group: "Governance & Portals",
      sub: "Personal OPD queue, rounds & clinical links",
      show: ctx.hmsPerms.has("hms.doctor.view") || ctx.hmsPerms.has("hms.encounter.write"),
    },
    {
      id: "patient_portal",
      href: "/hms/portal/patient",
      label: "Patient Portal",
      abbr: "Patient",
      group: "Governance & Portals",
      sub: "Self-service UHID QR & health records",
      show: true,
    },
  ];

  const navItems: HmsNavItem[] = (org ? candidates.filter((x) => x.show) : candidates.slice(0, 1))
    .map((item) => ({
      id: item.id,
      href: item.href,
      label: org ? item.label : "Hospital Setup",
      abbr: item.abbr,
      group: item.group,
      sub: item.sub,
    }));

  return (
    <HmsShell
      orgName={org?.name ?? ctx.tenantName}
      hospitalCount={hospitalCount}
      userName={ctx.userName}
      userEmail={user?.email ?? ""}
      role={ctx.role}
      navItems={navItems}
      canUseAi={ctx.hmsPerms.has("hms.ai.use") || ctx.hmsPerms.has("hms.command.view")}
      canViewPatients={ctx.hmsPerms.has("hms.patient.view")}
    >
      {children}
    </HmsShell>
  );
}
