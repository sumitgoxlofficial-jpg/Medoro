import { db } from "@/server/db";
import { requirePharmacy } from "@/domain/pharmaflow/context";
import { createManualPrescription } from "@/domain/pharmaflow/intake";
import { pfApi, readJson } from "../_lib";

export const dynamic = "force-dynamic";

/** Prescriptions received by a pharmacy (finalised ones only), newest first. Query: pharmacyId, status, q, take. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  return pfApi(req, async (ctx) => {
    const pharmacyId = u.searchParams.get("pharmacyId");
    if (!pharmacyId) throw Object.assign(new Error("pharmacyId is required."), { status: 400 });
    const p = await requirePharmacy(db, ctx, pharmacyId, "hms.pharmaflow.view");
    const q = u.searchParams.get("q")?.trim();
    const status = u.searchParams.get("status");
    return db.prescriptionOrder.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: p.hospitalId, isSigned: true, ...(status ? { status } : {}), ...(q ? { OR: [{ rxNo: { contains: q, mode: "insensitive" } }, { patient: { uhid: { contains: q, mode: "insensitive" } } }] } : {}) },
      orderBy: { signedAt: "desc" },
      take: Math.min(200, Number(u.searchParams.get("take") ?? 50) || 50),
      select: { id: true, rxNo: true, status: true, version: true, source: true, signedAt: true, transmittedAt: true, pharmacyReceivedAt: true, patient: { select: { uhid: true, fullName: true } }, doctor: { select: { fullName: true } }, pfOrders: { select: { id: true, orderNo: true, status: true }, orderBy: { createdAt: "desc" }, take: 1 } },
    });
  });
}

/** Authorised manual entry of a paper prescription (pharmacist). */
export async function POST(req: Request) {
  const body = await readJson(req);
  return pfApi(req, (ctx) => createManualPrescription(ctx, body), { mutate: true, created: true });
}
