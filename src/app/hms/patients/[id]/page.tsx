import { Review } from "./review";
import { reviewOptions } from "@/server/abdm/chart-review";
import { AbdmLink } from "@/components/abdm-link";
import { sandbox } from "@/server/abdm/config";
import QRCode from "qrcode";
import { notFound } from "next/navigation";
import { UserRound } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getPatientChart, listPatientAccessHistory } from "@/domain/hms/patient/service";
import { HmsForbiddenError } from "@/domain/hms/permissions";
import { PageHead } from "@/components/page-head";
import { PatientChartView } from "./view";

export const dynamic = "force-dynamic";

export default async function PatientChartPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ hospitalId?: string }>;
}) {
  const ctx = await requireHmsCtx();
  const { id } = await params;
  const sp = await searchParams;

  let chart: Awaited<ReturnType<typeof getPatientChart>> | null = null;
  let qrDataUrl = "";
  let accessHistory: Awaited<ReturnType<typeof listPatientAccessHistory>> = [];
  let forbiddenMessage: string | null = null;

  try {
    chart = await getPatientChart(ctx, id, sp.hospitalId);
    [qrDataUrl, accessHistory] = await Promise.all([
      QRCode.toDataURL(JSON.stringify({ uhid: chart.patient.uhid, token: chart.patient.qrToken }), { width: 160, margin: 1 }),
      ctx.hmsPerms.has("hms.audit.view") ? listPatientAccessHistory(ctx, id) : Promise.resolve([]),
    ]);
  } catch (e) {
    if (e instanceof HmsForbiddenError) {
      forbiddenMessage = e.message;
    } else {
      notFound();
    }
  }

  if (forbiddenMessage) {
    return (
      <div className="max-w-xl border border-amber-300 bg-amber-50 rounded-xl p-5">
        <h2 className="text-[17px] font-semibold text-amber-950 m-0">Hospital/Department Scope Required</h2>
        <p className="text-[13.5px] text-amber-900 mt-1">{forbiddenMessage}</p>
      </div>
    );
  }

  if (!chart) notFound();
  const hospitalId = sp.hospitalId ?? chart.patient.registeredHospitalId;
  const options = reviewOptions(ctx, chart, hospitalId);

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={UserRound}
        title={`${chart.patient.fullName} · ${chart.patient.uhid}`}
        sub={`${chart.patient.patientCategory.toUpperCase()} · Registered at ${chart.patient.registeredHospital.name}`}
      />
      {!ctx.readOnly && ctx.hmsPerms.has("hms.patient.edit") && !!sandbox({ tenantId: ctx.tenantId, product: "hospital", facilityId: chart.patient.registeredHospitalId }) &&
        <AbdmLink key={id} product="hospital" id={id} />}
      {options.map(option => <Review key={option.proof} option={option} hospitalId={hospitalId} patientId={id} />)}
      <PatientChartView
        patient={chart.patient}
        accessVia={chart.accessVia}
        qrDataUrl={qrDataUrl}
        accessHistory={accessHistory}
        canEdit={ctx.hmsPerms.has("hms.patient.edit")}
        canWriteEhr={ctx.hmsPerms.has("hms.ehr.write")}
        canSignEhr={ctx.hmsPerms.has("hms.ehr.sign")}
        canConsent={ctx.hmsPerms.has("hms.consent.manage")}
      />
    </div>
  );
}
