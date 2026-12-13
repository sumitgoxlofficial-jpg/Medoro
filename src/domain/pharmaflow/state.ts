import { UserError } from "@/server/action";

/**
 * PharmaFlow state machines. Every transition in the services goes through `assertTransition`, so an order can never
 * skip verification, be dispensed twice or be dispensed from a cancelled booking. Pure module: unit-tested.
 */
export const ORDER_STATUSES = [
  "received", // prescription reached the pharmacy, patient has not chosen a collection time
  "booked", // scheduled collection chosen; waits for its preparation window
  "queued", // token issued, waiting for a pharmacist
  "verifying",
  "clarification", // prescriber clarification requested
  "verified",
  "preparing",
  "ready",
  "arrived", // patient at the counter, identity being checked
  "dispensed",
  "partially_dispensed",
  "cancelled",
  "no_show",
  "expired",
  "superseded", // prescription amended: a new order replaces this one
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  received: ["booked", "queued", "cancelled", "expired", "superseded"],
  booked: ["queued", "booked", "cancelled", "no_show", "expired", "superseded"],
  queued: ["verifying", "verified", "cancelled", "no_show", "superseded", "booked"],
  verifying: ["verified", "clarification", "cancelled", "superseded"],
  clarification: ["verifying", "verified", "cancelled", "superseded"],
  verified: ["preparing", "cancelled", "superseded", "clarification"],
  preparing: ["ready", "verified", "cancelled", "superseded"],
  ready: ["arrived", "dispensed", "partially_dispensed", "no_show", "cancelled", "preparing"],
  arrived: ["dispensed", "partially_dispensed", "ready", "cancelled"],
  partially_dispensed: ["dispensed", "preparing", "ready", "cancelled"],
  dispensed: [],
  cancelled: [],
  no_show: ["queued", "booked", "cancelled"],
  expired: ["booked", "queued"],
  superseded: [],
};

export const OPEN_ORDER_STATUSES: readonly OrderStatus[] = ["received", "booked", "queued", "verifying", "clarification", "verified", "preparing", "ready", "arrived", "partially_dispensed"];
export const CLOSED_ORDER_STATUSES: readonly OrderStatus[] = ["dispensed", "cancelled", "no_show", "expired", "superseded"];
/** Orders in these states hold stock reservations that must be released when the order closes. */
export const RESERVING_STATUSES: readonly OrderStatus[] = ["preparing", "ready", "arrived", "partially_dispensed"];

export function canTransition(from: string, to: OrderStatus): boolean {
  const allowed = ORDER_TRANSITIONS[from as OrderStatus];
  return !!allowed && allowed.includes(to);
}

export function assertTransition(from: string, to: OrderStatus, what = "order"): void {
  if (!canTransition(from, to)) {
    throw new UserError(`This ${what} is ${label(from)}; it cannot move to ${label(to)}.`);
  }
}

export const TOKEN_STATUSES = ["waiting", "called", "in_progress", "ready", "served", "skipped", "cancelled"] as const;
export type TokenStatus = (typeof TOKEN_STATUSES)[number];

export const TOKEN_TRANSITIONS: Record<TokenStatus, readonly TokenStatus[]> = {
  waiting: ["called", "in_progress", "cancelled", "skipped"],
  called: ["in_progress", "ready", "skipped", "waiting", "called", "cancelled", "served"],
  in_progress: ["ready", "waiting", "skipped", "cancelled", "served"],
  ready: ["served", "called", "waiting", "skipped", "cancelled"],
  served: [],
  skipped: ["waiting", "called", "cancelled"],
  cancelled: [],
};

export function assertTokenTransition(from: string, to: TokenStatus): void {
  const allowed = TOKEN_TRANSITIONS[from as TokenStatus];
  if (!allowed || !allowed.includes(to)) throw new UserError(`Token is ${label(from)}; it cannot be marked ${label(to)}.`);
}

export const BOOKING_STATUSES = ["confirmed", "rescheduled", "cancelled", "no_show", "completed", "expired"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const PAYMENT_STATUSES = ["unbilled", "invoiced", "partially_paid", "paid", "credit_approved", "waived", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Whether the configured payment policy lets this order be dispensed. */
export function dispensingAllowedByPayment(policy: "pay_before_dispense" | "pay_at_counter" | "credit_allowed", paymentStatus: string): { ok: boolean; reason?: string } {
  if (policy === "pay_at_counter" || policy === "credit_allowed") return { ok: true };
  if (["paid", "credit_approved", "waived"].includes(paymentStatus)) return { ok: true };
  return { ok: false, reason: paymentStatus === "unbilled" ? "Raise the bill and collect payment (or approve credit) before dispensing." : "Payment is pending. Collect the balance or approve hospital credit before dispensing." };
}

/** Patient-facing wording for an order state. */
export const PATIENT_STATUS_TEXT: Record<OrderStatus, string> = {
  received: "Prescription received. Choose when to collect.",
  booked: "Collection booked.",
  queued: "In the pharmacy queue.",
  verifying: "Pharmacist is verifying your prescription.",
  clarification: "Awaiting clarification from your doctor.",
  verified: "Prescription verified. Preparation will begin shortly.",
  preparing: "Your medicines are being prepared.",
  ready: "Ready for collection.",
  arrived: "Please proceed to your counter.",
  dispensed: "Dispensed. Thank you.",
  partially_dispensed: "Part of your order has been dispensed; the rest is pending.",
  cancelled: "This order was cancelled.",
  no_show: "The collection window passed. Please rebook.",
  expired: "The booking link has expired. Contact the pharmacy helpdesk.",
  superseded: "Your doctor updated this prescription. A new order has replaced it.",
};

export function label(s: string): string {
  return s.replace(/_/g, " ");
}
