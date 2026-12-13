import { ClipboardList } from "lucide-react";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { getOrderDetail } from "@/domain/pharmaflow/workflow";
import { db } from "@/server/db";
import { PageHead } from "@/components/page-head";
import { OrderView } from "./view";

import { serialize } from "@/domain/pharmaflow/serialize";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHmsCtx();
  const { id } = await params;
  const d = await getOrderDetail(ctx, id);
  const counters = await db.pfCounter.findMany({ where: { pharmacyId: d.pharmacy.id, active: true }, orderBy: { number: "asc" }, select: { id: true, name: true, status: true } });
  return (
    <div className="flex flex-col gap-5">
      <PageHead icon={ClipboardList} title={`${d.order.orderNo} · ${d.order.patient.fullName}`} sub={`${d.order.prescription.rxNo} v${d.order.prescriptionVersion} · Dr ${d.order.prescription.doctor.fullName} (${d.order.prescription.doctor.department.name}) · ${d.pharmacy.name}`} />
      <OrderView d={serialize(d)} counters={counters} />
    </div>
  );
}
