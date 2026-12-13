/**
 * Patient-facing message templates for PharmaFlow. Pure module (no server imports) so the same templates can be rendered
 * by the notification dispatcher and shown verbatim on the public product page.
 */
/** Patient-facing notification events. Each has a default template per language; hospitals override them per pharmacy. */
export const PF_NOTIFICATION_EVENTS = [
  "prescription_received",
  "booking_confirmed",
  "booking_reminder",
  "booking_rescheduled",
  "booking_cancelled",
  "availability_update",
  "clarification_required",
  "preparation_started",
  "order_ready",
  "counter_assigned",
  "order_delayed",
  "payment_received",
  "collection_confirmed",
  "no_show",
] as const;
export type PfNotificationEvent = (typeof PF_NOTIFICATION_EVENTS)[number];

export const TEMPLATE_VARIABLES = ["hospital", "pharmacy", "patient", "orderNo", "token", "counter", "date", "time", "link", "amount", "medicines", "note"] as const;

export const DEFAULT_TEMPLATES: Record<string, Record<PfNotificationEvent, string>> = {
  en: {
    prescription_received: "{hospital}: your prescription {orderNo} has reached the pharmacy. Choose when to collect your medicines: {link}",
    booking_confirmed: "{hospital}: collection booked for {date} {time} at {pharmacy}. Order {orderNo}. Track live: {link}",
    booking_reminder: "{hospital}: reminder – your medicines are scheduled for collection at {time} today at {pharmacy}. {link}",
    booking_rescheduled: "{hospital}: your collection has been rescheduled to {date} {time}. Order {orderNo}. {link}",
    booking_cancelled: "{hospital}: your pharmacy booking {orderNo} was cancelled. You can book again here: {link}",
    availability_update: "{hospital}: medicine availability for order {orderNo} has changed: {medicines}. Details: {link}",
    clarification_required: "{hospital}: the pharmacist has asked your doctor to clarify prescription {orderNo}. We will update you here: {link}",
    preparation_started: "{hospital}: your medicines for order {orderNo} are being prepared. {link}",
    order_ready: "{hospital}: your medicines are READY. Token {token}, please come to {pharmacy}{counter}. {link}",
    counter_assigned: "{hospital}: token {token} – please proceed to {counter} at {pharmacy}.",
    order_delayed: "{hospital}: sorry, order {orderNo} is running about {note} late. We will notify you when it is ready. {link}",
    payment_received: "{hospital}: payment of ₹{amount} received for pharmacy order {orderNo}. Receipt: {link}",
    collection_confirmed: "{hospital}: medicines for order {orderNo} were dispensed. Take care, and follow your doctor's instructions.",
    no_show: "{hospital}: we missed you for order {orderNo}. Your medicines are kept aside; rebook a collection time here: {link}",
  },
  hi: {
    prescription_received: "{hospital}: आपका प्रिस्क्रिप्शन {orderNo} फ़ार्मेसी को मिल गया है। दवाइयाँ कब लेनी हैं, यहाँ चुनें: {link}",
    booking_confirmed: "{hospital}: {date} {time} पर {pharmacy} से दवाई लेने की बुकिंग हो गई। ऑर्डर {orderNo}। लाइव स्थिति: {link}",
    booking_reminder: "{hospital}: याद दिलाना – आज {time} पर {pharmacy} से आपकी दवाइयाँ लेनी हैं। {link}",
    booking_rescheduled: "{hospital}: आपकी बुकिंग {date} {time} पर बदल दी गई है। ऑर्डर {orderNo}। {link}",
    booking_cancelled: "{hospital}: आपकी फ़ार्मेसी बुकिंग {orderNo} रद्द हो गई। दोबारा बुक करें: {link}",
    availability_update: "{hospital}: ऑर्डर {orderNo} की दवाइयों की उपलब्धता बदली है: {medicines}। विवरण: {link}",
    clarification_required: "{hospital}: फ़ार्मासिस्ट ने आपके डॉक्टर से प्रिस्क्रिप्शन {orderNo} पर स्पष्टीकरण माँगा है। अपडेट यहाँ: {link}",
    preparation_started: "{hospital}: ऑर्डर {orderNo} की दवाइयाँ तैयार की जा रही हैं। {link}",
    order_ready: "{hospital}: आपकी दवाइयाँ तैयार हैं। टोकन {token}, कृपया {pharmacy}{counter} पर आएँ। {link}",
    counter_assigned: "{hospital}: टोकन {token} – कृपया {pharmacy} के {counter} पर जाएँ।",
    order_delayed: "{hospital}: क्षमा करें, ऑर्डर {orderNo} में लगभग {note} की देरी है। तैयार होने पर सूचना देंगे। {link}",
    payment_received: "{hospital}: फ़ार्मेसी ऑर्डर {orderNo} के लिए ₹{amount} का भुगतान मिला। रसीद: {link}",
    collection_confirmed: "{hospital}: ऑर्डर {orderNo} की दवाइयाँ दे दी गई हैं। डॉक्टर के निर्देशों का पालन करें।",
    no_show: "{hospital}: ऑर्डर {orderNo} के लिए आप नहीं आ सके। दवाइयाँ अलग रखी हैं; नया समय यहाँ बुक करें: {link}",
  },
};

export function renderTemplate(body: string, vars: Record<string, string | number | null | undefined>): string {
  return body.replace(/\{(\w+)\}/g, (_, k: string) => (vars[k] === null || vars[k] === undefined ? "" : String(vars[k]))).replace(/\s{2,}/g, " ").trim();
}
