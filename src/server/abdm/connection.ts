import { retryScan } from "./share";
import "server-only";
import { randomUUID } from "node:crypto";
import { getHmsCtx } from "@/domain/hms/next-context";
import { writeAudit } from "@/server/audit";
import { authorize, type Ctx } from "@/server/context";
import { db } from "@/server/db";
import { hit } from "@/server/ratelimit";
import { sandbox } from "./config";
import { bridge } from "./bridge";
import { mobileLogin } from "./gateway";

// Derive the product and permitted facilities from the authenticated account.
// The probe stops after gateway authentication and certificate validation.
export async function checkConnection(ctx: Ctx, facilityId: string, action: "check" | "inspect" | "activate" | "retry-scan" = "check") {
  const { tenantId, userId } = ctx;
  if (ctx.readOnly || ctx.role !== ctx.realRole || ctx.locked || ctx.moved || ctx.mustMove) throw new Error("Denied");
  const { product } = await db.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { product: true } });
  if (product === "hospital") {
    const hms = await getHmsCtx();
    if (!hms || hms.tenantId !== tenantId || hms.userId !== userId || !hms.hmsPerms.has("hms.org.manage")) throw new Error("Denied");
    await db.hospital.findFirstOrThrow({ where: { tenantId, id: facilityId, active: true }, select: { id: true } });
  } else if (product === "pharmacy") {
    authorize(ctx, "users");
    if (ctx.branchId !== facilityId || !ctx.branches.some(b => b.id === facilityId)) throw new Error("Denied");
    await db.branch.findFirstOrThrow({ where: { tenantId, id: facilityId, active: true }, select: { id: true } });
  } else throw new Error("Denied");

  const scope = { product, tenantId, facilityId } as const;
  if (!sandbox(scope)) return "disabled";
  const limit = await hit({ name: "abdmProbe", limit: 3, windowSec: 300, what: "sandbox connection checks" }, tenantId + ":" + facilityId);
  if (!limit.ok) return "limited";
  const audit = { tenantId, userId, entity: "abdm_connection", entityId: facilityId, detail: product };
  if (action === "retry-scan") {
    await writeAudit(db, { ...audit, action: "ABDM scan retry started" });
    const result = await retryScan(scope).catch(() => "failed" as const);
    await writeAudit(db, { ...audit, action: "ABDM scan retry " + result });
    return result;
  }
  if (action !== "check") {
    await writeAudit(db, { ...audit, action: "ABDM bridge " + action + " started" });
    const result = await bridge(scope, action === "activate").catch(() => "failed" as const);
    await writeAudit(db, { ...audit, action: "ABDM bridge " + action + " " + result });
    return result;
  }
  await writeAudit(db, { ...audit, action: "ABDM sandbox connection check started" });
  let connected = false;
  try {
    await mobileLogin(scope, randomUUID());
    connected = true;
  } catch {
    // Never return a provider response, auth header or parser error to the browser.
  }
  await writeAudit(db, { ...audit, action: connected ? "ABDM sandbox connection verified" : "ABDM sandbox connection failed" });
  return connected ? "connected" : "failed";
}
