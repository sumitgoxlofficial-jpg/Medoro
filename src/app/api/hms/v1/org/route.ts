import {
  bootstrapHospitalOrg,
  getHmsOverview,
  grantUserHospitalAccess,
  inviteHmsStaff,
  listHmsStaffTeam,
  setHmsUserPermission,
  updateHospital,
  updateHmsStaffMember,
  upsertCustomHmsRole,
} from "@/domain/hms/org/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const view = new URL(req.url).searchParams.get("view");
  if (view === "staff") {
    return hmsApi(req, (ctx) => listHmsStaffTeam(ctx));
  }
  return hmsApi(req, (ctx) => getHmsOverview(ctx));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" ? body.action : "bootstrap";

  if (action === "grant_access") {
    return hmsApi(req, (ctx) => grantUserHospitalAccess(ctx, body), { mutate: true });
  }
  if (action === "invite_staff") {
    return hmsApi(req, (ctx) => inviteHmsStaff(ctx, body), { mutate: true, created: true });
  }
  if (action === "update_member") {
    return hmsApi(req, (ctx) => updateHmsStaffMember(ctx, body), { mutate: true });
  }
  if (action === "set_permission") {
    return hmsApi(req, (ctx) => setHmsUserPermission(ctx, body), { mutate: true });
  }
  if (action === "update_hospital") {
    const hospitalId = typeof body?.hospitalId === "string" ? body.hospitalId : "";
    return hmsApi(req, (ctx) => updateHospital(ctx, hospitalId, body), { mutate: true });
  }
  if (action === "upsert_role") {
    return hmsApi(req, (ctx) => upsertCustomHmsRole(ctx, body), { mutate: true });
  }
  return hmsApi(req, (ctx) => bootstrapHospitalOrg(ctx, body), { mutate: true, created: true });
}
