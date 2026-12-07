import "server-only";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { getCtx, type Ctx } from "@/server/context";
import { clientInfo } from "@/server/auth";
import { db } from "@/server/db";
import { UserError, type ActionResult } from "@/server/action";
import { log } from "@/server/log";
import { getOrgForTenant, toHmsCtx, type HmsCtx } from "./context";

async function enrichHmsCtx(ctx: Ctx): Promise<HmsCtx> {
  const [user, info] = await Promise.all([
    db.user.findUnique({
      where: { id: ctx.userId },
      select: { permGrants: true, permRevokes: true, role: { select: { permissions: true } } },
    }),
    clientInfo(),
  ]);
  const isViewAs = ctx.realRole !== ctx.role;
  const rawPerms = isViewAs ? ctx.perms : [...new Set([...ctx.perms, ...(user?.role?.permissions ?? [])])];
  return toHmsCtx(ctx, info.ip, {
    rawPerms,
    grants: isViewAs ? [] : (user?.permGrants ?? []),
    revokes: isViewAs ? [] : (user?.permRevokes ?? []),
  });
}

export async function getHmsCtx(): Promise<HmsCtx | null> {
  const ctx = await getCtx();
  if (!ctx) return null;
  return enrichHmsCtx(ctx);
}

export async function requireHmsCtx(opts: { allowUninitialized?: boolean } = {}): Promise<HmsCtx> {
  const ctx = await getCtx();
  if (!ctx) redirect("/signin?next=/hms");
  const hmsCtx = await enrichHmsCtx(ctx);
  if (!opts.allowUninitialized) {
    const org = await getOrgForTenant(db, hmsCtx.tenantId);
    if (!org) redirect("/hms");
  }
  return hmsCtx;
}

export async function runHms<T>(fn: (ctx: HmsCtx) => Promise<T>, message?: string): Promise<ActionResult<T>> {
  const ctx = await getHmsCtx();
  if (!ctx) return { ok: false, error: "Your session has ended. Sign in again." };
  try {
    const data = await fn(ctx);
    return { ok: true, data, message };
  } catch (e) {
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Invalid input." };
    if (e instanceof UserError || (e instanceof Error && "status" in e)) return { ok: false, error: e.message };
    log.error("HMS server action failed.", { err: e });
    return { ok: false, error: "Something went wrong. Nothing was saved." };
  }
}
