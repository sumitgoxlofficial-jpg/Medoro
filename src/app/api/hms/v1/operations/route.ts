import {
  completeServiceTicket,
  createHospitalServiceTicket,
  filePatientGrievance,
  getOperationsOverview,
  receiveStoreStock,
  recordBirthOrDeath,
  resolvePatientGrievance,
  upsertStaffRoster,
} from "@/domain/hms/operations/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const hospitalId = new URL(req.url).searchParams.get("hospitalId") ?? undefined;
  return hmsApi(req, (ctx) => getOperationsOverview(ctx, hospitalId));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = body?.kind;
  if (kind === "roster") return hmsApi(req, (ctx) => upsertStaffRoster(ctx, body), { mutate: true, created: true });
  if (kind === "store_stock") return hmsApi(req, (ctx) => receiveStoreStock(ctx, body), { mutate: true, created: true });
  if (kind === "ticket_complete") {
    return hmsApi(
      req,
      (ctx) => completeServiceTicket(ctx, String(body?.hospitalId ?? ""), String(body?.ticketId ?? ""), (body?.status as "in_progress" | "completed" | "closed") ?? "completed"),
      { mutate: true },
    );
  }
  if (kind === "birth_death") return hmsApi(req, (ctx) => recordBirthOrDeath(ctx, body), { mutate: true, created: true });
  if (kind === "grievance") return hmsApi(req, (ctx) => filePatientGrievance(ctx, body), { mutate: true, created: true });
  if (kind === "grievance_resolve") {
    return hmsApi(
      req,
      (ctx) => resolvePatientGrievance(ctx, String(body?.hospitalId ?? ""), String(body?.grievanceId ?? ""), String(body?.resolutionNotes ?? "")),
      { mutate: true },
    );
  }
  return hmsApi(req, (ctx) => createHospitalServiceTicket(ctx, body), { mutate: true, created: true });
}
