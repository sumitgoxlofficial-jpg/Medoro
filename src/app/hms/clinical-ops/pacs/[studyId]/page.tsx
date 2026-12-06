import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ScanLine } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getRadiologyStudyDetail } from "@/domain/hms/clinical-ops/service";
import { PageHead } from "@/components/page-head";
import { Card, CardHead } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function HmsPacsViewerPage({ params }: { params: Promise<{ studyId: string }> }) {
  const ctx = await requireHmsCtx();
  const { studyId } = await params;

  const study = await getRadiologyStudyDetail(ctx, decodeURIComponent(studyId)).catch(() => null);
  if (!study) notFound();

  const externalPacs =
    study.pacsViewerUrl && /^https?:\/\//i.test(study.pacsViewerUrl) ? study.pacsViewerUrl : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <Link href="/hms/clinical-ops" className="inline-flex items-center gap-1.5 text-[13px] text-teal font-medium">
          <ArrowLeft size={14} /> Back to RIS / OT / Blood Bank
        </Link>
        {externalPacs ? (
          <a
            href={externalPacs}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[13px] font-semibold text-teal hover:underline"
          >
            Launch External DICOM PACS Server →
          </a>
        ) : null}
      </div>

      <PageHead
        icon={ScanLine}
        title={`DICOM Study Viewer · ${study.accessionNo}`}
        sub={`${study.radiologyOrder.studyName} (${study.modality.toUpperCase()}) · ${study.patient.fullName} (${study.patient.uhid})`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 lg:col-span-2 bg-[#0F172A] text-white border-[#1E293B]">
          <div className="flex items-center justify-between text-[12px] text-slate-300 border-b border-slate-700 pb-2">
            <span className="font-mono">StudyInstanceUID: {study.studyUid}</span>
            <span>Modality: {study.modality.toUpperCase()} · Series: {study.dicomSeriesCount}</span>
          </div>
          <div className="h-72 flex flex-col items-center justify-center text-center gap-2 border border-dashed border-slate-700 rounded-lg my-4 p-6">
            <ScanLine size={34} className="text-teal-light" />
            <div className="font-semibold text-[15px]">DICOM WADO-RS / OHIF Viewport Ready</div>
            <div className="text-[12.5px] text-slate-300 max-w-md">
              Accession <strong>{study.accessionNo}</strong> · Scanner Room <strong>{study.scannerRoom ?? "Primary"}</strong>.{" "}
              {externalPacs
                ? "External DICOMweb / OHIF server URL configured above."
                : "Configure an institutional DICOMweb / OHIF PACS endpoint URL during study reporting to stream pixel series directly."}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-[11.5px] font-mono text-slate-300">
            <div>Patient: {study.patient.uhid}</div>
            <div>Order: {study.radiologyOrder.orderNo}</div>
            <div>Priority: {study.radiologyOrder.priority.toUpperCase()}</div>
          </div>
        </Card>

        <Card className="p-4">
          <CardHead title="Radiology Findings & Verification" className="px-0 pt-0" />
          <div className="flex flex-col gap-3 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="text-muted">Report Status</span>
              <Badge tone={study.status === "verified" ? "green" : "amber"}>{study.status}</Badge>
            </div>
            <div>
              <div className="text-[11.5px] uppercase text-muted font-semibold">Clinical Indication</div>
              <div>{study.radiologyOrder.clinicalIndication ?? "—"}</div>
            </div>
            <div>
              <div className="text-[11.5px] uppercase text-muted font-semibold">Findings</div>
              <div className="whitespace-pre-wrap">{study.findings ?? "Pending radiologist interpretation."}</div>
            </div>
            <div>
              <div className="text-[11.5px] uppercase text-muted font-semibold">Impression</div>
              <div className="font-medium whitespace-pre-wrap">{study.impression ?? "Pending verification."}</div>
            </div>
            <div className="text-[12px] text-muted border-t border-row pt-2">
              {study.radiologist ? `Verified by Dr. ${study.radiologist.fullName}` : "Awaiting sign-off"}
              {study.verifiedAt ? ` · ${new Date(study.verifiedAt).toLocaleString()}` : ""}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
