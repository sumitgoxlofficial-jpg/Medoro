import {
  addDoctorRoundNote,
  admitIpdPatient,
  createWardWithBeds,
  dischargeIpdPatient,
  getIpdErOverview,
  transferIpdBed,
  updateBedStatus,
} from "@/domain/hms/ipd/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const hospitalId = new URL(req.url).searchParams.get("hospitalId") ?? undefined;
  return hmsApi(req, (ctx) => getIpdErOverview(ctx, hospitalId));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = body?.kind;
  if (kind === "ward") return hmsApi(req, (ctx) => createWardWithBeds(ctx, body), { mutate: true, created: true });
  if (kind === "transfer") return hmsApi(req, (ctx) => transferIpdBed(ctx, body), { mutate: true });
  if (kind === "round") return hmsApi(req, (ctx) => addDoctorRoundNote(ctx, body), { mutate: true, created: true });
  if (kind === "discharge") return hmsApi(req, (ctx) => dischargeIpdPatient(ctx, body), { mutate: true });
  if (kind === "bed_status") {
    return hmsApi(
      req,
      (ctx) => updateBedStatus(ctx, String(body?.hospitalId ?? ""), String(body?.bedId ?? ""), body?.status as "available" | "cleaning" | "maintenance" | "reserved" | "isolated"),
      { mutate: true },
    );
  }
  return hmsApi(req, (ctx) => admitIpdPatient(ctx, body), { mutate: true, created: true });
}
