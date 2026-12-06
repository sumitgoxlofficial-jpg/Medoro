import { redirect } from "next/navigation";
import { Activity } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getCommandCentreMetrics } from "@/domain/hms/command/service";
import { listAiAssistanceLogs } from "@/domain/hms/ai/service";
import { listHospitalNotifications } from "@/domain/hms/notifications";
import { getSyncOverview } from "@/domain/hms/sync/service";
import { searchPatients } from "@/domain/hms/patient/service";
import { PageHead } from "@/components/page-head";
import { CommandCentreView } from "./view";

export const dynamic = "force-dynamic";

export default async function HmsCommandCentrePage({
  searchParams,
}: {
  searchParams: Promise<{ hospitalId?: string; departmentId?: string; fromDate?: string; toDate?: string }>;
}) {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.command.view") && !ctx.hmsPerms.has("hms.ai.use") && !ctx.hmsPerms.has("hms.sync.manage")) {
    redirect("/hms");
  }
  const sp = await searchParams;

  const [metrics, aiLogs, syncData, patients] = await Promise.all([
    ctx.hmsPerms.has("hms.command.view")
      ? getCommandCentreMetrics(ctx, sp)
      : Promise.resolve(null),
    ctx.hmsPerms.has("hms.ai.use") ? listAiAssistanceLogs(ctx, sp.hospitalId) : Promise.resolve([]),
    ctx.hmsPerms.has("hms.sync.manage") ? getSyncOverview(ctx) : Promise.resolve({ nodes: [], batches: [] }),
    ctx.hmsPerms.has("hms.patient.view") ? searchPatients(ctx, { limit: 60 }) : Promise.resolve([]),
  ]);

  const activeHospitalId = metrics?.filters.hospitalId ?? metrics?.hospitals[0]?.id ?? sp.hospitalId;
  const notifications =
    ctx.hmsPerms.has("hms.command.view") && activeHospitalId
      ? await listHospitalNotifications(ctx, activeHospitalId, 50).catch(() => [])
      : [];

  return (
    <div className="flex flex-col gap-5">
      <PageHead
        icon={Activity}
        title="Hospital Command Centre, AI Engine & Hybrid Sync"
        sub="Real-time Medical Superintendent metrics derived strictly from authorized database transactions, draft-only ABAC clinical AI, notification dispatch, and on-premise/cloud sync nodes."
      />
      <CommandCentreView
        metrics={metrics}
        aiLogs={aiLogs}
        notifications={notifications}
        syncNodes={syncData.nodes}
        syncBatches={syncData.batches}
        patients={patients}
        canAi={ctx.hmsPerms.has("hms.ai.use")}
        canSync={ctx.hmsPerms.has("hms.sync.manage")}
        canCommand={ctx.hmsPerms.has("hms.command.view")}
      />
    </div>
  );
}
