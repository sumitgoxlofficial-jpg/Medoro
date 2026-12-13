import { assignStaff, createConnection, generateSlots, getPharmacyAdmin, integrationHealth, rotateDisplayKey, setConnectionStatus, setCounterStatus, updatePharmacy, updateSlot, upsertCategory, upsertCounter, upsertTemplate } from "@/domain/pharmaflow/admin";
import { retryIntegrationEvent } from "@/domain/pharmaflow/intake";
import { pfApi, readJson } from "../../_lib";

export const dynamic = "force-dynamic";

/** ?pharmacyId → configuration; ?pharmacyId&view=health → integration health. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const pharmacyId = u.searchParams.get("pharmacyId") ?? "";
  return pfApi(req, async (ctx) => {
    const admin = await getPharmacyAdmin(ctx, pharmacyId);
    if (u.searchParams.get("view") === "health") return integrationHealth(ctx, admin.pharmacy.hospitalId);
    return admin;
  });
}

/** Configuration writes, dispatched on `kind`. */
export async function POST(req: Request) {
  const body = (await readJson(req)) as Record<string, unknown> | null;
  const kind = body?.kind;
  return pfApi(req, (ctx) => {
    switch (kind) {
      case "pharmacy": return updatePharmacy(ctx, body);
      case "category": return upsertCategory(ctx, body);
      case "counter": return upsertCounter(ctx, body);
      case "counter_status": return setCounterStatus(ctx, body);
      case "staff": return assignStaff(ctx, body);
      case "slots": return generateSlots(ctx, body);
      case "slot": return updateSlot(ctx, body);
      case "template": return upsertTemplate(ctx, body);
      case "connection": return createConnection(ctx, body);
      case "connection_status": return setConnectionStatus(ctx, String(body?.connectionId ?? ""), body?.status === "paused" ? "paused" : "active");
      case "display_key": return rotateDisplayKey(ctx, String(body?.pharmacyId ?? ""));
      case "retry_event": return retryIntegrationEvent(ctx, String(body?.eventId ?? ""));
      default: throw Object.assign(new Error("Unknown admin action."), { status: 400 });
    }
  }, { mutate: true });
}
