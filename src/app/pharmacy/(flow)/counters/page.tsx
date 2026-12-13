import Link from "next/link";
import { Store } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { db } from "@/server/db";
import { PageHead } from "@/components/page-head";
import { Badge } from "@/components/ui/badge";
import { Card, Empty } from "@/components/ui/card";
import { pickPharmacy } from "../_pharmacy";

export const dynamic = "force-dynamic";

export default async function CountersPage({ searchParams }: { searchParams: Promise<{ pharmacyId?: string }> }) {
  const ctx = await requireHmsCtx();
  const { pharmacy } = await pickPharmacy(ctx, (await searchParams).pharmacyId);
  const counters = pharmacy ? await db.pfCounter.findMany({ where: { pharmacyId: pharmacy.id, active: true }, orderBy: { number: "asc" } }) : [];
  return (
    <div className="flex flex-col gap-5">
      <PageHead icon={Store} title="Counter Console" sub="Pick the counter you are working at." />
      <Card>
        {counters.length === 0 ? <Empty title="No counters" body="Ask a pharmacy manager to add counters in Pharmacy Admin." /> : (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {counters.map((c) => (
              <Link key={c.id} href={`/pharmacy/counters/${c.id}`} className="border border-line rounded-xl p-4 hover:border-teal flex items-center justify-between">
                <div><div className="font-semibold text-[15px]">{c.name}</div><div className="text-[12.5px] text-faint">Counter #{c.number}{c.assignedUserId === ctx.userId ? " · assigned to you" : ""}</div></div>
                <Badge tone={c.status === "open" ? "green" : c.status === "paused" ? "amber" : "gray"}>{c.status}</Badge>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
