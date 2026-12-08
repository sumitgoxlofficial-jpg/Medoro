"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { UserError, type ActionResult } from "@/server/action";
import { log } from "@/server/log";
import { clientInfo } from "@/server/auth";
import { rateLimit } from "@/server/rate-limit";
import { OP_BASE, destroyOpSession, getOpPartner, opChangePassword, opRun, opSignIn } from "@/oppartner/auth";
import * as svc from "@/oppartner/service";

/** For the sign-in screen, where there is no session yet. */
async function open<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try { return { ok: true, data: await fn() }; } catch (e) {
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Invalid input." };
    if (e instanceof UserError) return { ok: false, error: e.message };
    log.error("operating partner sign-in failed", { err: e });
    return { ok: false, error: "Something went wrong. Try again." };
  }
}
const done = <T,>(r: ActionResult<T>) => { if (r.ok) revalidatePath(OP_BASE, "layout"); return r; };

export const opSignInAction = async (id: string, password: string) => open(() => opSignIn(id, password));
export async function opSignOutAction() {
  await destroyOpSession();
  redirect(`${OP_BASE}/login`);
}
export const opChangePasswordAction = async (next: string, current = "") => done(await opRun((me) => opChangePassword(me, next, current), "Password changed.", { allowPasswordChange: true }));

export const opSubmitReport = async (i: Parameters<typeof svc.submitReport>[1]) => done(await opRun((me) => svc.submitReport(me, i), "Report submitted to Medoro."));
export const opAckTargets = async (month: string) => done(await opRun((me) => svc.ackTargets(me, month), "Targets acknowledged."));
export const opAddNote = async (i: Parameters<typeof svc.addNote>[1]) => done(await opRun((me) => svc.addNote(me, i), "Saved."));
export const opRecommend = async (i: Parameters<typeof svc.recommend>[1]) => done(await opRun((me) => svc.recommend(me, i), "Candidate sent to Medoro for approval."));
export const opReviewStatement = async (id: string, accept: boolean, note: string) => done(await opRun((me) => svc.reviewStatement(me, id, accept, note), accept ? "Statement accepted." : "Discrepancy sent to Medoro."));
export const opSubmitInvoice = async (id: string, i: { invoiceNo: string; invoiceDate: string }) => done(await opRun((me) => svc.submitInvoice(me, id, i), "Invoice recorded."));
export async function opCheck() { return !!(await getOpPartner()); }

/** The public application form on the landing page: no session; rate limited per address. */
export async function opApplyAction(input: Parameters<typeof svc.submitApplication>[0]) {
  return open(async () => {
    const { ip } = await clientInfo();
    if (!(await rateLimit(`op-apply:${ip ?? "unknown"}`, 5, 3600_000))) throw new UserError("Too many applications from this connection. Try again later.");
    return svc.submitApplication(input, ip ?? "");
  });
}
