import { redirect } from "next/navigation";
import { Monitor } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { listOpdQueue } from "@/domain/hms/opd/service";
import { todayISO } from "@/lib/dates";
import { PageHead } from "@/components/page-head";
import { OpdQueueBoard } from "./board";

export const dynamic = "force-dynamic";

export default async function OpdDisplayPage() {
  const ctx = await requireHmsCtx();
  if (!ctx.hmsPerms.has("hms.opd.view")) redirect("/hms");
  const data = await listOpdQueue(ctx, { dateIso: todayISO() });

  return (
    <div className="flex flex-col gap-5">
      <PageHead icon={Monitor} title="OPD Waiting Room Display" sub="Real-time queue status and estimated waiting time." />
      <OpdQueueBoard dateIso={data.dateIso} tokens={data.liveQueue} />
    </div>
  );
}
