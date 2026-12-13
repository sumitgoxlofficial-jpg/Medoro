import { redirect } from "next/navigation";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { visiblePharmacies } from "@/domain/pharmaflow/context";
import { db } from "@/server/db";
import { PfShell, type PfNav } from "@/components/pharmaflow/pf-shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "MEDORO PharmaFlow", robots: { index: false, follow: false } };

/** Staff shell for PharmaFlow (dashboard, counters, kiosk, admin). Public patient pages live outside this layout. */
export default async function PharmaFlowLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireHmsCtx({ allowUninitialized: true });
  if (!ctx.hmsPerms.has("hms.pharmaflow.view")) redirect("/hms");
  const pharmacies = await visiblePharmacies(db, ctx);
  const first = pharmacies.find((p) => p.active) ?? pharmacies[0] ?? null;
  const hospital = first ? await db.hospital.findUnique({ where: { id: first.hospitalId }, select: { name: true } }) : null;
  const nav: PfNav[] = [
    { href: "/pharmacy/dashboard", label: "Command Centre", icon: "dashboard", sub: "Queues, preparation, exceptions" },
    ...(ctx.hmsPerms.has("hms.pharmaflow.operate") ? [{ href: "/pharmacy/counters", label: "Counter Console", icon: "counter" as const, sub: "Call, prepare, dispense" }] : []),
    ...(ctx.hmsPerms.has("hms.pharmaflow.helpdesk") ? [{ href: first ? `/pharmacy/kiosk/${first.id}` : "/pharmacy/kiosk", label: "Helpdesk & Kiosk", icon: "kiosk" as const, sub: "Walk-ins, tokens, tracking links" }] : []),
    ...(first ? [{ href: `/pharmacy/display/${first.id}`, label: "Waiting Area Display", icon: "display" as const, sub: "Full-screen token board" }] : []),
    { href: "/pharmacy/reports", label: "Reports & Analytics", icon: "reports", sub: "Waiting, preparation, availability" },
    ...(ctx.hmsPerms.has("hms.pharmaflow.manage") ? [{ href: "/pharmacy/admin", label: "Pharmacy Admin", icon: "admin" as const, sub: "Counters, slots, templates, connectors" }] : []),
    { href: "/hms/pharmacy", label: "Hospital Pharmacy (HMS)", icon: "hms", sub: "Back to Medoro HMS" },
  ];
  return (
    <PfShell nav={nav} pharmacyName={first?.name ?? null} hospitalName={hospital?.name ?? null} userName={ctx.userName} role={ctx.role} renderedAt={Date.now()}>
      {children}
    </PfShell>
  );
}
