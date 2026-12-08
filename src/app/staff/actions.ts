"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { UserError, type ActionResult } from "@/server/action";
import { destroyStaffSession, getStaff, staffAudit, staffRun } from "@/staff/auth";
import * as people from "@/staff/people";
import * as sales from "@/staff/sales";
import * as support from "@/staff/support";
import * as licence from "@/staff/licence";
import * as coupons from "@/staff/coupons";
import * as catalogue from "@/staff/catalogue";
import * as partners from "@/staff/partners";
import * as op from "@/oppartner/service";
import { log } from "@/server/log";

async function origin() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;
}

/** For the sign-in screens, where there's no staff session yet. */
async function open<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try { return { ok: true, data: await fn() }; } catch (e) {
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Invalid input." };
    if (e instanceof UserError) return { ok: false, error: e.message };
    log.error("staff action failed", { err: e });
    return { ok: false, error: "Something went wrong. Try again." };
  }
}
const done = <T,>(r: ActionResult<T>) => { if (r.ok) revalidatePath("/staff", "layout"); return r; };

// ── Sign-in
export const staffSignIn = async (email: string, password: string, as: people.StaffKind = "team") => open(() => people.signIn(email, password, as));
export const staffEnroll = async () => open(() => people.enrollTotp());
export const staffVerify = async (code: string) => open(() => people.verifyTotp(code));
export const staffSignup = async (input: Parameters<typeof people.signup>[0]) => open(() => people.signup(input));
export const staffSendPartnerCode = async (email: string) => open(async () => { const { sendSignupCode } = await import("@/domain/identity/signup-email"); await sendSignupCode(email, "partner"); return null; });
export const staffVerifyPartnerCode = async (email: string, code: string) => open(async () => { const { verifySignupCode } = await import("@/domain/identity/signup-email"); await verifySignupCode(email, code); return null; });
export const staffGooglePartner = async (input: Parameters<typeof people.completeGooglePartner>[0]) => open(() => people.completeGooglePartner(input));
export const staffAcceptInvite = async (token: string, password: string) => open(() => people.acceptInvite(token, password));
export async function staffSignOut() {
  const s = await getStaff();
  if (s) await staffAudit(s, "Signed out");
  await destroyStaffSession();
  redirect("/staff/login");
}

// ── Employees and commission (super admin)
export const createEmployee = async (input: Parameters<typeof people.createEmployee>[1]) => done(await staffRun(async (s) => people.createEmployee(s, input, await origin())));
export const setEmployeeStatus = async (id: string, action: "approve" | "deactivate" | "reactivate") => done(await staffRun((s) => people.setEmployeeStatus(s, id, action)));
export const resetEmployeeSignIn = async (id: string) => done(await staffRun(async (s) => people.resetSignIn(s, id, await origin())));
export const saveRates = async (rates: Record<string, { first: string; renew: string }>, bonuses: Record<string, string>, target: string) =>
  done(await staffRun((s) => sales.saveRates(s, rates, bonuses, target), "Commission rates saved. They apply to sales logged from now on."));

// ── Pipeline and sales
export const createLead = async (input: Parameters<typeof sales.createLead>[1]) => done(await staffRun((s) => sales.createLead(s, input), "Lead saved. Follow-up set for tomorrow."));
export const moveLead = async (id: string, dir: "back" | "forward") => done(await staffRun((s) => sales.moveLead(s, id, dir)));
export const loseLead = async (id: string, reason: string) => done(await staffRun((s) => sales.loseLead(s, id, reason), "Marked lost. The reason is kept for the win/loss report."));
export const logLeadCall = async (id: string, note: string) => done(await staffRun((s) => sales.logLeadCall(s, id, note), "Call logged. Next follow-up in 2 days."));
export const requestDiscount = async (id: string, pct: number) => done(await staffRun((s) => sales.requestDiscount(s, id, pct), "Discount request sent to the super admin."));
export const decideDiscount = async (id: string, approve: boolean) => done(await staffRun((s) => sales.decideDiscount(s, id, approve), approve ? "Discount approved." : "Discount rejected."));
export const previewCommission = async (product: string, cycle: string) => staffRun((s) => sales.previewCommission(s, product, cycle));
export const logSale = async (input: Parameters<typeof sales.logSale>[1]) => done(await staffRun((s) => sales.logSale(s, input), "Sale submitted. Commission confirms when the payment is verified."));
export const verifySale = async (id: string, decision: "verify" | "reject") => done(await staffRun((s) => sales.verifySale(s, id, decision), decision === "verify" ? "Payment verified. Commission added to the next payout." : "Sale rejected."));
export const saveBank = async (input: Parameters<typeof sales.saveBank>[1]) => done(await staffRun((s) => sales.saveBank(s, input), "Bank account saved. Finance verifies it before the first payout."));
export const verifyBank = async (staffId: string) => done(await staffRun((s) => sales.verifyBank(s, staffId), "Bank account marked verified."));
export const runPayout = async () => done(await staffRun((s) => sales.runPayout(s)));

// ── Customers and support
export const addTrialCustomer = async (input: Parameters<typeof support.addTrialCustomer>[1]) => done(await staffRun((s) => support.addTrialCustomer(s, input), "Trial customer added."));
export const setCustomerStatus = async (id: string, status: string) => done(await staffRun((s) => support.setCustomerStatus(s, id, status), "Status updated."));
export const addNote = async (customerId: string, text: string, call = false) => done(await staffRun((s) => support.addNote(s, customerId, text, call), call ? "Call logged." : "Note added."));
export const requestRemote = async (customerId: string, ticketId?: string) =>
  done(await staffRun((s) => support.requestRemote(s, customerId, ticketId), "Request sent. The owner sees it in Privacy & data after their app’s next check-in (hourly, or when they open Help or Privacy). If they approve, the read-only link appears here."));
export const createTicket = async (input: Parameters<typeof support.createTicket>[1]) => done(await staffRun((s) => support.createTicket(s, input)));
export const replyTicket = async (id: string, text: string, internal: boolean, resolve: boolean) =>
  done(await staffRun((s) => support.replyTicket(s, id, text, internal, resolve), resolve ? "Ticket resolved." : internal ? "Internal note saved. The customer can’t see it." : "Reply saved on the ticket."));
export const updateTicket = async (id: string, patch: { status?: string; priority?: string; assigneeId?: string | null }) => done(await staffRun((s) => support.updateTicket(s, id, patch)));
export const escalateTicket = async (id: string) => done(await staffRun((s) => support.escalateTicket(s, id)));

// ── Licence and billing
export const issueLicenceKey = async (customerId: string) => done(await staffRun((s) => licence.issueLicenceKey(s, customerId)));
export const extendTrial = async (customerId: string, days: number) => done(await staffRun((s) => licence.extendTrial(s, customerId, days)));
export const decideBillingRequest = async (id: string, approve: boolean) =>
  done(await staffRun((s) => licence.decideBillingRequest(s, id, approve), approve ? "Approved. The pharmacy gets it with its next licence check-in." : "Request declined."));

// ── Coupons (super admin)
export const createCoupon = async (input: Parameters<typeof coupons.createCoupon>[1]) => done(await staffRun((s) => coupons.createCoupon(s, input), "Coupon created. Pharmacies can enter it on their Subscription page."));
export const setCouponActive = async (id: string, active: boolean) => done(await staffRun((s) => coupons.setCouponActive(s, id, active), active ? "Coupon switched on." : "Coupon switched off. It can’t be used any more."));

// ── Reference partners (self-service KYC & super admin)
export const savePartnerKyc = async (input: Parameters<typeof partners.savePartnerKycInput>[1]) => done(await staffRun((s) => partners.savePartnerKycInput(s, input), "Saved. Now complete API Setu / DigiLocker verification."));
export const uploadPartnerAddressDoc = async (form: FormData) => done(await staffRun((s) => partners.uploadPartnerAddressProof(s, form), "Current-address proof uploaded for review."));
export const verifyPartnerAddressDoc = async (partnerStaffId: string, ok: boolean) => done(await staffRun((s) => partners.verifyPartnerAddressProof(s, partnerStaffId, ok), ok ? "Partner current-address proof verified." : "Partner current-address proof marked unverified."));
export const payPartnerRazorpay = async (staffId: string) => done(await staffRun((s) => partners.payWithRazorpay(s, staffId)));
export const recordPartnerTransfer = async (staffId: string, utr: string) => done(await staffRun((s) => partners.recordBankTransfer(s, staffId, utr)));
export const partnerBankDetails = async (staffId: string) => staffRun((s) => partners.payoutBankDetails(s, staffId));
export const refreshPartnerPayout = async (id: string) => done(await staffRun((s) => partners.refreshPayout(s, id)));

// ── Medicine catalogue (super admin)
export const catalogueCreate = async (input: Parameters<typeof catalogue.createEntry>[1]) => done(await staffRun((s) => catalogue.createEntry(s, input), "Entry created as a draft."));
export const catalogueUpdate = async (gid: string, input: Parameters<typeof catalogue.updateEntry>[2], version: number) => done(await staffRun((s) => catalogue.updateEntry(s, gid, input, version), "Entry saved."));
export const catalogueVerify = async (gid: string, sourceRef: string) => done(await staffRun((s) => catalogue.verifyEntry(s, gid, { sourceRef }), "Entry verified. Pharmacies can now see it."));
export const catalogueDeprecate = async (gid: string, reason: string, replacement: string) => done(await staffRun((s) => catalogue.deprecateEntry(s, gid, reason, replacement.trim() || undefined), "Entry withdrawn."));
export const catalogueBarcodeAdd = async (gid: string, code: string, source: string, verified: boolean) => done(await staffRun((s) => catalogue.addBarcode(s, gid, code, source, verified), "Barcode added."));
export const catalogueBarcodeVerify = async (code: string) => done(await staffRun((s) => catalogue.verifyBarcode(s, code), "Barcode verified."));
export const catalogueImport = async (rows: Parameters<typeof catalogue.importEntries>[1]) => done(await staffRun((s) => catalogue.importEntries(s, rows)));
export const catalogueResolve = async (id: string, accept: boolean, note: string) => done(await staffRun((s) => catalogue.resolveCorrection(s, id, accept, note), accept ? "Correction applied." : "Correction declined."));

// ── Operating partners (organisations that manage Medoro sales employees; super admin)
export const opCreatePartner = async (i: Parameters<typeof op.createPartner>[1]) => done(await staffRun((s) => op.createPartner(s, i), "Partner created. Copy the temporary password now: it is shown once."));
export const opUpdatePartner = async (id: string, i: Parameters<typeof op.updatePartner>[2]) => done(await staffRun((s) => op.updatePartner(s, id, i), "Saved."));
export const opResetPassword = async (id: string) => done(await staffRun((s) => op.resetPartnerPassword(s, id), "Password reset. Copy the temporary password now: it is shown once."));
export const opSetStatus = async (id: string, status: string) => done(await staffRun((s) => op.setPartnerStatus(s, id, status), "Saved."));
export const opAssign = async (partnerId: string, staffId: string) => done(await staffRun((s) => op.assignEmployee(s, partnerId, staffId), "Employee assigned."));
export const opRelease = async (partnerId: string, staffId: string) => done(await staffRun((s) => op.releaseEmployee(s, partnerId, staffId), "Employee released."));
export const opSetTarget = async (partnerId: string, staffId: string, month: string, rupees: number) => done(await staffRun((s) => op.setTarget(s, partnerId, staffId, month, rupees), "Target saved. The partner must acknowledge it."));
export const opAssignable = async () => staffRun((s) => op.assignableEmployees(s));
export const opPrepareStatement = async (partnerId: string, month: string) => done(await staffRun((s) => op.prepareStatement(s, partnerId, month), "Statement prepared as a draft."));
export const opAdjustStatement = async (id: string, staffId: string, rupees: number, note: string) => done(await staffRun((s) => op.adjustStatement(s, id, staffId, rupees, note), "Adjustment saved."));
export const opIssueStatement = async (id: string) => done(await staffRun((s) => op.issueStatement(s, id), "Statement issued to the partner."));
export const opApproveStatement = async (id: string) => done(await staffRun((s) => op.approveStatement(s, id), "Statement verified. The partner can now send an invoice."));
export const opMarkPaid = async (id: string, ref: string) => done(await staffRun((s) => op.markStatementPaid(s, id, ref), "Marked as paid."));
export const opReplyNote = async (id: string, reply: string, close: boolean) => done(await staffRun((s) => op.replyNote(s, id, reply, close), "Reply sent."));
export const opDecideApplication = async (id: string, status: string, note: string) => done(await staffRun((s) => op.decideApplication(s, id, status, note), "Saved."));
export const opConvertApplication = async (id: string) => done(await staffRun((s) => op.convertApplication(s, id), "Approved. Partner account created. Copy the temporary password now: it is shown once."));
export const opDecideCandidate = async (id: string, approve: boolean, note: string) => done(await staffRun((s) => op.decideCandidate(s, id, approve, note), approve ? "Approved and added to HRMS recruitment." : "Marked as not selected."));
