import Link from "next/link";
import { HeartPulse, ShieldCheck, Stethoscope, Users } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getHmsOverview } from "@/domain/hms/org/service";
import { db } from "@/server/db";
import { PageHead } from "@/components/page-head";
import { Card, CardHead } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BootstrapOrgView } from "./bootstrap-view";

export const dynamic = "force-dynamic";

export default async function HmsHomePage() {
  const ctx = await requireHmsCtx();
  const overview = await getHmsOverview(ctx);

  if (!overview.initialized) {
    const branches = await db.branch.findMany({
      where: { tenantId: ctx.tenantId, active: true },
      select: { id: true, name: true, code: true },
      orderBy: { createdAt: "asc" },
    });
    return (
      <div className="flex flex-col gap-5">
        <PageHead icon={HeartPulse} title="Medoro HMS Setup" sub="Initialize your multi-hospital organization to enable Patient EHR, Doctor Management, and Hospital Admin." />
        <BootstrapOrgView branches={branches} />
      </div>
    );
  }

  const totalBeds = overview.hospitals.reduce((acc, h) => acc + h.bedCapacity, 0);
  const totalDepts = overview.hospitals.reduce((acc, h) => acc + h._count.departments, 0);
  const totalPatients = overview.hospitals.reduce((acc, h) => acc + h._count.patients, 0);
  const totalDoctors = overview.hospitals.reduce((acc, h) => acc + h._count.doctorProfiles, 0);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={HeartPulse}
        title={`${overview.org.name} (${overview.org.code})`}
        sub={`Type: ${overview.org.orgType.toUpperCase()} · Live figures from PostgreSQL`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-4">
          <div className="text-[12px] text-faint uppercase font-medium">Hospitals & Bed Capacity</div>
          <div className="text-[24px] font-bold text-ink-strong mt-1">{overview.hospitals.length}</div>
          <div className="text-[12.5px] text-muted mt-0.5">{totalBeds} configured beds · {totalDepts} departments</div>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] text-faint uppercase font-medium">Registered Patients (UHID)</div>
          <div className="text-[24px] font-bold text-ink-strong mt-1">{totalPatients}</div>
          <Link href="/hms/patients" className="text-[12.5px] text-teal font-medium no-underline mt-1 inline-block">
            Open Patient Registry →
          </Link>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] text-faint uppercase font-medium">Clinical Doctors</div>
          <div className="text-[24px] font-bold text-ink-strong mt-1">{totalDoctors}</div>
          <Link href="/hms/doctors" className="text-[12.5px] text-teal font-medium no-underline mt-1 inline-block">
            Manage Doctors & Schedules →
          </Link>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] text-faint uppercase font-medium">Security & Governance</div>
          <div className="text-[16px] font-semibold text-ink-strong mt-1.5">RBAC + ABAC Active</div>
          <Link href="/hms/admin" className="text-[12.5px] text-teal font-medium no-underline mt-1 inline-block">
            Admin, Break-Glass & Audit →
          </Link>
        </Card>
      </div>

      <Card>
        <CardHead title="Hospital Units" sub="Each hospital carries isolated departments, buildings, and user scopes." />
        <div className="overflow-auto">
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="bg-subtle text-left text-[12px] text-muted border-b border-line">
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Hospital</th>
                <th className="px-4 py-2.5">Location</th>
                <th className="px-4 py-2.5">Beds</th>
                <th className="px-4 py-2.5">Departments</th>
                <th className="px-4 py-2.5">Patients</th>
                <th className="px-4 py-2.5">Doctors</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {overview.hospitals.map((h) => (
                <tr key={h.id} className="border-b border-row">
                  <td className="px-4 py-2.5 font-mono font-semibold">{h.code}</td>
                  <td className="px-4 py-2.5 font-medium">{h.name}</td>
                  <td className="px-4 py-2.5 text-muted">{[h.city, h.state].filter(Boolean).join(", ") || "—"}</td>
                  <td className="px-4 py-2.5 tnum">{h.bedCapacity}</td>
                  <td className="px-4 py-2.5 tnum">{h._count.departments}</td>
                  <td className="px-4 py-2.5 tnum">{h._count.patients}</td>
                  <td className="px-4 py-2.5 tnum">{h._count.doctorProfiles}</td>
                  <td className="px-4 py-2.5">
                    <Badge tone={h.active ? "green" : "gray"}>{h.active ? "Active" : "Inactive"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <Link href="/hms/patients" className="no-underline">
          <Card className="p-4 hover:border-teal transition-colors">
            <div className="flex items-center gap-2 font-semibold text-ink-strong"><Users size={18} className="text-teal" /> Patient Registration & EHR</div>
            <p className="text-[12.5px] text-muted mt-1">UHID, duplicate detection, merge approval, QR IDs, allergies, versioned history, consents & access logs.</p>
          </Card>
        </Link>
        <Link href="/hms/doctors" className="no-underline">
          <Card className="p-4 hover:border-teal transition-colors">
            <div className="flex items-center gap-2 font-semibold text-ink-strong"><Stethoscope size={18} className="text-teal" /> Clinical Doctors & Schedules</div>
            <p className="text-[12.5px] text-muted mt-1">NMC/Council credentials, department assignment, fee schedules, and weekly OPD rosters.</p>
          </Card>
        </Link>
        <Link href="/hms/admin" className="no-underline">
          <Card className="p-4 hover:border-teal transition-colors">
            <div className="flex items-center gap-2 font-semibold text-ink-strong"><ShieldCheck size={18} className="text-teal" /> Multi-Hospital Admin & Audit</div>
            <p className="text-[12.5px] text-muted mt-1">Hospitals, buildings, departments, ABAC access scoping, break-glass review, and hash-chained audit trail.</p>
          </Card>
        </Link>
      </div>
    </div>
  );
}
