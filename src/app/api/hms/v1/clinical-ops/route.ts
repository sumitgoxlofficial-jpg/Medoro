import {
  collectBloodUnit,
  createOtRoom,
  createRadiologyOrderAndStudy,
  crossmatchAndIssueBlood,
  getClinicalOpsOverview,
  registerBloodDonor,
  reportRadiologyStudy,
  scheduleOtSurgery,
  screenBloodUnit,
  updateOtProgress,
} from "@/domain/hms/clinical-ops/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const hospitalId = new URL(req.url).searchParams.get("hospitalId") ?? undefined;
  return hmsApi(req, (ctx) => getClinicalOpsOverview(ctx, hospitalId));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = body?.kind;
  if (kind === "ris_order") return hmsApi(req, (ctx) => createRadiologyOrderAndStudy(ctx, body), { mutate: true, created: true });
  if (kind === "ris_report") return hmsApi(req, (ctx) => reportRadiologyStudy(ctx, body), { mutate: true });
  if (kind === "ot_room") return hmsApi(req, (ctx) => createOtRoom(ctx, body), { mutate: true, created: true });
  if (kind === "ot_schedule") return hmsApi(req, (ctx) => scheduleOtSurgery(ctx, body), { mutate: true, created: true });
  if (kind === "ot_progress") return hmsApi(req, (ctx) => updateOtProgress(ctx, body), { mutate: true });
  if (kind === "bb_donor") return hmsApi(req, (ctx) => registerBloodDonor(ctx, body), { mutate: true, created: true });
  if (kind === "bb_collect") return hmsApi(req, (ctx) => collectBloodUnit(ctx, body), { mutate: true, created: true });
  if (kind === "bb_screen") return hmsApi(req, (ctx) => screenBloodUnit(ctx, body), { mutate: true });
  return hmsApi(req, (ctx) => crossmatchAndIssueBlood(ctx, body), { mutate: true, created: true });
}
