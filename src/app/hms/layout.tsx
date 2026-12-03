import Link from "next/link";
import {
  Activity,
  BedDouble,
  Building2,
  CalendarClock,
  ClipboardList,
  FlaskConical,
  HeartPulse,
  Monitor,
  Pill,
  Receipt,
  ScanLine,
  ShieldCheck,
  Stethoscope,
  UserRound,
  Users,
  Wrench,
} from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getOrgForTenant } from "@/domain/hms/context";
import { db } from "@/server/db";
import { ToastProvider } from "@/components/ui/toast";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function HmsLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireHmsCtx();
  const org = await getOrgForTenant(db, ctx.tenantId);

  const navItems = [
    { href: "/hms", label: "Overview", icon: HeartPulse, show: true },
    { href: "/hms/opd", label: "OPD & Queue", icon: CalendarClock, show: ctx.hmsPerms.has("hms.opd.view") },
    { href: "/hms/opd/display", label: "Queue Display", icon: Monitor, show: ctx.hmsPerms.has("hms.opd.view") },
    { href: "/hms/doctor-desk", label: "Doctor Desk", icon: ClipboardList, show: ctx.hmsPerms.has("hms.encounter.write") || ctx.hmsPerms.has("hms.opd.view") },
    { href: "/hms/lis", label: "Lab (LIS)", icon: FlaskConical, show: ctx.hmsPerms.has("hms.lis.view") },
    { href: "/hms/pharmacy", label: "Pharmacy", icon: Pill, show: ctx.hmsPerms.has("hms.pharmacy.view") },
    { href: "/hms/ipd", label: "IPD & ER", icon: BedDouble, show: ctx.hmsPerms.has("hms.ipd.view") },
    { href: "/hms/clinical-ops", label: "RIS / OT / Blood", icon: ScanLine, show: ctx.hmsPerms.has("hms.ris.view") || ctx.hmsPerms.has("hms.ot.view") || ctx.hmsPerms.has("hms.bloodbank.view") },
    { href: "/hms/billing", label: "Billing & Beneficiaries", icon: Receipt, show: ctx.hmsPerms.has("hms.billing.view") || ctx.hmsPerms.has("hms.beneficiary.manage") },
    { href: "/hms/services", label: "Stores & Services", icon: Wrench, show: ctx.hmsPerms.has("hms.services.manage") || ctx.hmsPerms.has("hms.stores.manage") || ctx.hmsPerms.has("hms.grievance.manage") },
    { href: "/hms/command-centre", label: "Command Centre & AI", icon: Activity, show: ctx.hmsPerms.has("hms.command.view") || ctx.hmsPerms.has("hms.ai.use") || ctx.hmsPerms.has("hms.sync.manage") },
    { href: "/hms/patients", label: "Patients & EHR", icon: Users, show: ctx.hmsPerms.has("hms.patient.view") },
    { href: "/hms/doctors", label: "Doctors", icon: Stethoscope, show: ctx.hmsPerms.has("hms.doctor.view") },
    { href: "/hms/admin", label: "Admin & IAM", icon: ShieldCheck, show: ctx.hmsPerms.has("hms.hospital.manage") || ctx.hmsPerms.has("hms.audit.view") },
    { href: "/hms/portal/patient", label: "Patient Portal", icon: UserRound, show: true },
  ].filter((x) => x.show);

  return (
    <ToastProvider>
      <div className="min-h-dvh bg-bg text-ink flex flex-col">
        <header className="bg-[#0B5E5B] text-white border-b border-white/10">
          <div className="max-w-[1440px] mx-auto px-4 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="size-8 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center flex-none">
                <Building2 size={18} />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold tracking-tight truncate">
                  {org ? `${org.name} · Medoro HMS` : "Medoro HMS"}
                </div>
                <div className="text-[11px] text-white/70 truncate">
                  {ctx.userName} ({ctx.role})
                </div>
              </div>
            </div>
            <nav className="flex items-center gap-1 overflow-x-auto">
              {navItems.map((n) => {
                const Icon = n.icon;
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium text-white/85 hover:text-white hover:bg-white/10 whitespace-nowrap no-underline"
                  >
                    <Icon size={15} />
                    <span>{n.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="flex items-center gap-2 flex-none">
              <Badge tone="teal">Phase 1–13</Badge>
              <Link
                href="/app"
                className="text-[12.5px] px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white no-underline whitespace-nowrap"
              >
                Pharmacy App
              </Link>
            </div>
          </div>
        </header>
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 py-6">{children}</main>
      </div>
    </ToastProvider>
  );
}
