import { Store } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { counterConsole } from "@/domain/pharmaflow/dashboard";
import { PageHead } from "@/components/page-head";
import { CounterView } from "./view";

import { serialize } from "@/domain/pharmaflow/serialize";

export const dynamic = "force-dynamic";

export default async function CounterPage({ params }: { params: Promise<{ counterId: string }> }) {
  const ctx = await requireHmsCtx();
  const { counterId } = await params;
  const data = await counterConsole(ctx, counterId);
  return (
    <div className="flex flex-col gap-5">
      <PageHead icon={Store} title={`${data.counter.name} · ${data.pharmacy.name}`} sub={`Counter #${data.counter.number} · ${data.counter.status}${data.counter.assigneeName ? ` · ${data.counter.assigneeName}` : ""} · served today: ${data.servedToday}`} />
      <CounterView data={serialize(data)} now={Date.now()} />
    </div>
  );
}
