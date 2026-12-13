"use server";

import { revalidatePath } from "next/cache";
import { runHms } from "@/domain/hms/next-context";
import * as admin from "@/domain/pharmaflow/admin";
import * as booking from "@/domain/pharmaflow/booking";
import * as billing from "@/domain/pharmaflow/billing";
import { dispenseOrder } from "@/domain/pharmaflow/dispense";
import { amendPrescription, cancelPrescription, createManualPrescription, retryIntegrationEvent } from "@/domain/pharmaflow/intake";
import { queueAction } from "@/domain/pharmaflow/queue";
import * as workflow from "@/domain/pharmaflow/workflow";

type R<T> = Promise<{ ok: true; data: T; message?: string } | { ok: false; error: string }>;
const after = <T,>(paths: string[]) => (res: Awaited<R<T>>) => { if (res.ok) for (const p of paths) revalidatePath(p, "layout"); return res; };
const ALL = ["/pharmacy/dashboard", "/pharmacy/counters", "/pharmacy/kiosk", "/pharmacy/orders"];

// Administration
export const createPharmacyAction = async (raw: unknown) => runHms((c) => admin.createPharmacy(c, raw), "Pharmacy created.").then(after(["/pharmacy/admin"]));
export const updatePharmacyAction = async (raw: unknown) => runHms((c) => admin.updatePharmacy(c, raw), "Settings saved.").then(after(["/pharmacy/admin"]));
export const upsertCategoryAction = async (raw: unknown) => runHms((c) => admin.upsertCategory(c, raw), "Category saved.").then(after(["/pharmacy/admin"]));
export const upsertCounterAction = async (raw: unknown) => runHms((c) => admin.upsertCounter(c, raw), "Counter saved.").then(after(["/pharmacy/admin", ...ALL]));
export const setCounterStatusAction = async (raw: unknown) => runHms((c) => admin.setCounterStatus(c, raw)).then(after(ALL));
export const assignStaffAction = async (raw: unknown) => runHms((c) => admin.assignStaff(c, raw), "Staff assignment saved.").then(after(["/pharmacy/admin"]));
export const generateSlotsAction = async (raw: unknown) => runHms((c) => admin.generateSlots(c, raw), "Collection slots created.").then(after(["/pharmacy/admin"]));
export const updateSlotAction = async (raw: unknown) => runHms((c) => admin.updateSlot(c, raw), "Slot updated.").then(after(["/pharmacy/admin"]));
export const upsertTemplateAction = async (raw: unknown) => runHms((c) => admin.upsertTemplate(c, raw), "Template saved.").then(after(["/pharmacy/admin"]));
export const createConnectionAction = async (raw: unknown) => runHms((c) => admin.createConnection(c, raw), "Connector created. Copy the API key now; it is shown once.").then(after(["/pharmacy/admin"]));
export const setConnectionStatusAction = async (id: string, status: "active" | "paused") => runHms((c) => admin.setConnectionStatus(c, id, status)).then(after(["/pharmacy/admin"]));
export const rotateDisplayKeyAction = async (pharmacyId: string) => runHms((c) => admin.rotateDisplayKey(c, pharmacyId), "New display key issued.").then(after(["/pharmacy/admin"]));
export const retryIntegrationEventAction = async (id: string) => runHms((c) => retryIntegrationEvent(c, id), "Event re-processed.").then(after(["/pharmacy/admin", ...ALL]));

// Prescriptions
export const manualPrescriptionAction = async (raw: unknown) => runHms((c) => createManualPrescription(c, raw), "Prescription recorded and sent to the pharmacy queue.").then(after(ALL));
export const amendPrescriptionAction = async (raw: unknown) => runHms((c) => amendPrescription(c, raw), "Prescription amended; the pharmacy has the new version.").then(after([...ALL, "/hms"]));
export const cancelPrescriptionAction = async (raw: { prescriptionId: string; hospitalId: string; reason: string }) => runHms((c) => cancelPrescription(c, raw), "Prescription cancelled.").then(after([...ALL, "/hms"]));

// Booking / helpdesk
export const staffBookAction = async (raw: unknown) => runHms((c) => booking.staffBook(c, raw), "Collection booked.").then(after(ALL));
export const staffRescheduleAction = async (raw: unknown) => runHms((c) => booking.staffReschedule(c, raw), "Booking rescheduled.").then(after(ALL));
export const staffCancelBookingAction = async (bookingId: string, reason: string) => runHms((c) => booking.staffCancelBooking(c, bookingId, reason), "Booking cancelled.").then(after(ALL));
export const staffCancelOrderAction = async (orderId: string, reason: string) => runHms((c) => booking.staffCancelOrder(c, orderId, reason), "Order cancelled.").then(after(ALL));
export const walkInAction = async (raw: unknown) => runHms((c) => booking.walkIn(c, raw), "Token issued.").then(after(ALL));

// Queue
export const queueActionAction = async (raw: unknown) => runHms((c) => queueAction(c, raw)).then(after(ALL));

// Workflow
export const verifyOrderAction = async (raw: unknown) => runHms((c) => workflow.verifyOrder(c, raw), "Verification recorded.").then(after(ALL));
export const startPreparationAction = async (raw: unknown) => runHms((c) => workflow.startPreparation(c, raw), "Preparation started; stock reserved.").then(after(ALL));
export const completePreparationAction = async (raw: unknown) => runHms((c) => workflow.completePreparation(c, raw), "Order is ready; patient notified.").then(after(ALL));
export const reopenPreparationAction = async (orderId: string, reason: string) => runHms((c) => workflow.reopenPreparation(c, orderId, reason), "Order sent back to preparation.").then(after(ALL));

// Billing & dispensing
export const createInvoiceAction = async (raw: unknown) => runHms((c) => billing.createInvoice(c, raw), "Bill raised.").then(after(ALL));
export const recordPaymentAction = async (raw: unknown) => runHms((c) => billing.recordPayment(c, raw), "Payment recorded.").then(after(ALL));
export const approveCreditAction = async (raw: unknown) => runHms((c) => billing.approveCredit(c, raw), "Hospital credit approved.").then(after(ALL));
export const refundAction = async (raw: unknown) => runHms((c) => billing.refundPayment(c, raw), "Refund posted.").then(after(ALL));
export const dispenseAction = async (raw: unknown) => runHms((c) => dispenseOrder(c, raw), "Medicines dispensed and stock updated.").then(after(ALL));
