import Link from "next/link";
import { UserRound } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { authorizeHospitalScope, logPatientAccess } from "@/domain/hms/context";
import { searchPatients } from "@/domain/hms/patient/service";
import { db } from "@/server/db";
import { PageHead } from "@/components/page-head";
import { Card, CardHead } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

const fmtInr = (p: bigint) => `₹${(Number(p) / 100).toFixed(2)}`;

export default async function PatientPortalPage({
  searchParams,
}: {
  searchParams: Promise<{ patientId?: string }>;
}) {
  const ctx = await requireHmsCtx();
  const sp = await searchParams;
  const patients = ctx.hmsPerms.has("hms.patient.view") ? await searchPatients(ctx, { limit: 25 }) : [];
  const selectedId = sp.patientId ?? patients[0]?.id ?? null;

  let selectedPatient: {
    id: string;
    uhid: string;
    fullName: string;
    gender: string;
    bloodGroup: string;
    phone: string | null;
    email: string | null;
    patientCategory: string;
    registeredHospitalId: string;
  } | null = null;

  let appointments: { id: string; appointmentNo: string; appointmentDate: Date; status: string; doctor: { fullName: string } }[] = [];
  let prescriptions: { id: string; rxNo: string; createdAt: Date; status: string; signedAt: Date | null }[] = [];
  let labReports: { id: string; orderNo: string; testName: string; status: string; createdAt: Date }[] = [];
  let invoices: { id: string; invoiceNo: string; netPaise: bigint; duePaise: bigint; status: string; createdAt: Date }[] = [];

  if (selectedId && ctx.hmsPerms.has("hms.patient.view")) {
    const candidate = await db.patient.findFirst({
      where: { id: selectedId, tenantId: ctx.tenantId, status: "active" },
      select: {
        id: true,
        uhid: true,
        fullName: true,
        gender: true,
        bloodGroup: true,
        phone: true,
        email: true,
        patientCategory: true,
        registeredHospitalId: true,
      },
    });
    if (candidate) {
      try {
        await authorizeHospitalScope(db, ctx, {
          perm: "hms.patient.view",
          hospitalId: candidate.registeredHospitalId,
          patientId: candidate.id,
        });
        await logPatientAccess(db, {
          tenantId: ctx.tenantId,
          hospitalId: candidate.registeredHospitalId,
          patientId: candidate.id,
          userId: ctx.userId,
          userName: ctx.userName,
          accessType: "view",
          resource: "patient_portal",
          resourceId: candidate.id,
          reason: "Opened patient portal summary",
          ip: ctx.ip ?? null,
        });
        selectedPatient = candidate;
        [appointments, prescriptions, labReports, invoices] = await Promise.all([
          db.opdAppointment.findMany({
            where: { tenantId: ctx.tenantId, patientId: candidate.id },
            include: { doctor: { select: { fullName: true } } },
            orderBy: { appointmentDate: "desc" },
            take: 8,
          }),
          db.prescriptionOrder.findMany({
            where: { tenantId: ctx.tenantId, patientId: candidate.id },
            orderBy: { createdAt: "desc" },
            take: 8,
          }),
          db.labOrderRequest.findMany({
            where: { tenantId: ctx.tenantId, patientId: candidate.id },
            orderBy: { createdAt: "desc" },
            take: 8,
          }),
          db.hospitalInvoice.findMany({
            where: { tenantId: ctx.tenantId, patientId: candidate.id },
            orderBy: { createdAt: "desc" },
            take: 8,
          }),
        ]);
      } catch {
        selectedPatient = null;
      }
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={UserRound}
        title="Medoro Patient Portal"
        sub="UHID identification, appointments, signed prescriptions, verified diagnostic reports, and hospital billing statements."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4">
          <CardHead title="Authorized Patient Records" sub="Select a patient to view portal summary" className="px-0 pt-0" />
          <div className="space-y-1.5 max-h-[420px] overflow-auto">
            {patients.length === 0 ? (
              <div className="text-[13px] text-faint">No patient records available in your scope.</div>
            ) : (
              patients.map((p) => (
                <Link
                  key={p.id}
                  href={`/hms/portal/patient?patientId=${encodeURIComponent(p.id)}`}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-[13px] border transition ${
                    selectedPatient?.id === p.id ? "bg-teal-soft border-teal-line font-medium" : "border-row hover:bg-subtle"
                  }`}
                >
                  <div>
                    <div className="font-mono text-teal font-semibold">{p.uhid}</div>
                    <div>{p.fullName}</div>
                  </div>
                  <Badge tone="gray">{p.patientCategory}</Badge>
                </Link>
              ))
            )}
          </div>
        </Card>

        <div className="lg:col-span-2 flex flex-col gap-4">
          {selectedPatient ? (
            <>
              <Card className="p-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div className="font-mono text-[13px] text-teal font-bold">{selectedPatient.uhid}</div>
                    <h2 className="m-0 text-[18px] font-bold">{selectedPatient.fullName}</h2>
                    <div className="text-[13px] text-muted mt-0.5">
                      {selectedPatient.gender} · Blood Group {selectedPatient.bloodGroup} · {selectedPatient.phone ?? selectedPatient.email ?? "No contact"}
                    </div>
                  </div>
                  <Link
                    href={`/hms/patients/${selectedPatient.id}`}
                    className="px-3 py-1.5 rounded-lg bg-teal text-white text-[13px] font-medium hover:opacity-95"
                  >
                    Open Full EHR & QR →
                  </Link>
                </div>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4">
                  <CardHead title={`OPD Appointments (${appointments.length})`} className="px-0 pt-0" />
                  <div className="space-y-2 text-[13px]">
                    {appointments.length === 0 ? (
                      <div className="text-faint">No appointments found.</div>
                    ) : (
                      appointments.map((a) => (
                        <div key={a.id} className="flex items-center justify-between border-b border-row pb-1.5">
                          <div>
                            <div className="font-mono font-medium">{a.appointmentNo}</div>
                            <div className="text-muted text-[12px]">Dr {a.doctor.fullName} · {new Date(a.appointmentDate).toLocaleDateString()}</div>
                          </div>
                          <Badge tone={a.status === "completed" ? "green" : "amber"}>{a.status}</Badge>
                        </div>
                      ))
                    )}
                  </div>
                </Card>

                <Card className="p-4">
                  <CardHead title={`Prescriptions (${prescriptions.length})`} className="px-0 pt-0" />
                  <div className="space-y-2 text-[13px]">
                    {prescriptions.length === 0 ? (
                      <div className="text-faint">No prescriptions found.</div>
                    ) : (
                      prescriptions.map((rx) => (
                        <div key={rx.id} className="flex items-center justify-between border-b border-row pb-1.5">
                          <div>
                            <div className="font-mono font-medium">{rx.rxNo}</div>
                            <div className="text-muted text-[12px]">{new Date(rx.createdAt).toLocaleDateString()}</div>
                          </div>
                          <Badge tone={rx.signedAt ? "green" : "amber"}>{rx.signedAt ? "Signed" : rx.status}</Badge>
                        </div>
                      ))
                    )}
                  </div>
                </Card>

                <Card className="p-4">
                  <CardHead title={`Lab Diagnostics (${labReports.length})`} className="px-0 pt-0" />
                  <div className="space-y-2 text-[13px]">
                    {labReports.length === 0 ? (
                      <div className="text-faint">No lab orders found.</div>
                    ) : (
                      labReports.map((l) => (
                        <div key={l.id} className="flex items-center justify-between border-b border-row pb-1.5">
                          <div>
                            <div className="font-medium">{l.testName}</div>
                            <div className="font-mono text-muted text-[12px]">{l.orderNo}</div>
                          </div>
                          <Badge tone={l.status === "verified" ? "green" : "amber"}>{l.status}</Badge>
                        </div>
                      ))
                    )}
                  </div>
                </Card>

                <Card className="p-4">
                  <CardHead title={`Hospital Invoices (${invoices.length})`} className="px-0 pt-0" />
                  <div className="space-y-2 text-[13px]">
                    {invoices.length === 0 ? (
                      <div className="text-faint">No invoices found.</div>
                    ) : (
                      invoices.map((inv) => (
                        <div key={inv.id} className="flex items-center justify-between border-b border-row pb-1.5">
                          <div>
                            <div className="font-mono font-medium">{inv.invoiceNo}</div>
                            <div className="text-muted text-[12px]">Net {fmtInr(inv.netPaise)} · Due {fmtInr(inv.duePaise)}</div>
                          </div>
                          <Link href={`/hms/billing/print/${inv.id}`} className="text-teal text-[12px] font-medium">
                            Print Receipt →
                          </Link>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              </div>
            </>
          ) : (
            <Card className="p-6 text-[13px] text-faint">
              Select a patient on the left to inspect their portal summary.
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
