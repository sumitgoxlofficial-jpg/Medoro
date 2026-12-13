import { db } from "@/server/db";
import { authorizeHospitalScope, logPatientAccess } from "@/domain/hms/context";
import { amendPrescription, cancelPrescription } from "@/domain/pharmaflow/intake";
import { pfApi, readJson } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pfApi(req, async (ctx) => {
    const rx = await db.prescriptionOrder.findFirst({ where: { id, tenantId: ctx.tenantId }, include: { lines: true, versions: { orderBy: { version: "desc" } }, patient: { select: { id: true, uhid: true, fullName: true } }, doctor: { select: { fullName: true, registrationNo: true } }, pfOrders: { orderBy: { createdAt: "desc" }, select: { id: true, orderNo: true, status: true, prescriptionVersion: true, paymentStatus: true, fulfilment: true } } } });
    if (!rx) throw Object.assign(new Error("Prescription not found."), { status: 404 });
    await authorizeHospitalScope(db, ctx, { perm: "hms.pharmaflow.view", hospitalId: rx.hospitalId, patientId: rx.patientId });
    await logPatientAccess(db, { tenantId: ctx.tenantId, hospitalId: rx.hospitalId, patientId: rx.patientId, userId: ctx.userId, userName: ctx.userName, accessType: "view", resource: "prescription_order", resourceId: rx.id, ip: ctx.ip });
    return rx;
  });
}

/** Prescriber actions: { action: "amend", hospitalId, reason, lines, notes? } or { action: "cancel", hospitalId, reason }. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await readJson(req)) as Record<string, unknown> | null;
  return pfApi(req, (ctx) => {
    if (body?.action === "cancel") return cancelPrescription(ctx, { prescriptionId: id, hospitalId: String(body.hospitalId ?? ""), reason: String(body.reason ?? "") });
    return amendPrescription(ctx, { ...body, prescriptionId: id });
  }, { mutate: true });
}
