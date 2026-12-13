"use client";

import { useEffect, useRef, useState } from "react";
import { BadgeCheck, ChevronLeft, Lock, MoreVertical, Pause, Phone, Play, RotateCcw, SkipForward, Video } from "lucide-react";
import { DEFAULT_TEMPLATES, renderTemplate, type PfNotificationEvent } from "@/domain/pharmaflow/templates";

/**
 * Interactive WhatsApp demo of PharmaFlow for one (fictional) patient. The messages are the product's real default
 * templates (English and Hindi) rendered with sample values; the choices the patient makes on the booking and payment
 * pages are shown as the sheets WhatsApp's in-app browser opens. Nothing here sends a message anywhere.
 */
type Lang = "en" | "hi";
type Choice = "now" | "later" | "tomorrow";
type Item =
  | { kind: "pill"; text: Record<Lang, string> }
  | { kind: "in"; time: string; text: Record<Lang, string>; link?: "book" | "track" | "receipt"; preview?: Record<Lang, string>; behind: Record<Lang, string[]>; event: PfNotificationEvent }
  | { kind: "out"; time: string; text: Record<Lang, string>; behind: Record<Lang, string[]> }
  | { kind: "sheet"; sheet: "book" | "pay"; behind: Record<Lang, string[]> };

const H = "City General Hospital";
const PH = "Main OPD Pharmacy";
const ORDER = "PF-MAIN-20261213-0042";
const TOKEN = "C-014";
const BOOK = "medoro.in/pharmacy/book/k7Hq2fW";
const TRACK = "medoro.in/pharmacy/track/u3Rt9pQ";

/** Renders the product's real default template for an event, in both languages, with the sample values. */
function msg(event: PfNotificationEvent, vars: Record<string, string>): Record<Lang, string> {
  const base = { hospital: H, pharmacy: PH, patient: "Anjali Rao", orderNo: ORDER, token: TOKEN, counter: "", link: TRACK, ...vars };
  return { en: renderTemplate(DEFAULT_TEMPLATES.en[event], base), hi: renderTemplate(DEFAULT_TEMPLATES.hi[event], base) };
}

const CHOICE_LABEL: Record<Choice, Record<Lang, string>> = {
  now: { en: "Collect now", hi: "अभी लें" },
  later: { en: "Later today · 12:30", hi: "आज बाद में · 12:30" },
  tomorrow: { en: "Tomorrow · 09:30", hi: "कल · 09:30" },
};

export function demoScript(choice: Choice | null): Item[] {
  const items: Item[] = [
    { kind: "pill", text: { en: "Today", hi: "आज" } },
    {
      kind: "in", time: "10:12", event: "prescription_received", link: "book",
      text: msg("prescription_received", { link: BOOK }),
      preview: { en: "Book your medicine collection · 3 medicines, all in stock", hi: "दवाई लेने का समय बुक करें · 3 दवाइयाँ, सभी उपलब्ध" },
      behind: {
        en: ["Dr. Mehta signed the e-prescription on Doctor Desk at 10:12. The hand-over to the pharmacy ran inside the same database transaction through the outbox, so it cannot be lost.", "Template prescription_received, sent on the hospital's official WhatsApp Cloud API number. If WhatsApp cannot deliver, the same text goes by SMS. The link is private and revocable; it carries no UHID or phone number.", "Hospital side: the order appears under New Prescriptions on the pharmacist command centre within a second."],
        hi: ["डॉ. मेहता ने 10:12 पर Doctor Desk पर ई-प्रिस्क्रिप्शन साइन किया। फ़ार्मेसी को हैंड-ओवर उसी डेटाबेस ट्रांज़ैक्शन में आउटबॉक्स से हुआ, इसलिए यह खो नहीं सकता।", "टेम्पलेट prescription_received, अस्पताल के आधिकारिक WhatsApp Cloud API नंबर से। WhatsApp न पहुँचे तो वही संदेश SMS से जाता है। लिंक निजी और रद्द करने योग्य है; इसमें UHID या फ़ोन नंबर नहीं है।", "अस्पताल की ओर: ऑर्डर एक सेकंड में फ़ार्मासिस्ट कमांड सेंटर पर New Prescriptions में दिखता है।"],
      },
    },
    {
      kind: "sheet", sheet: "book",
      behind: {
        en: ["The link opens the booking page inside WhatsApp. The patient sees each medicine's availability and the real options for this pharmacy: Collect now (a token at once), Later today (slots with seats left), Tomorrow or another date.", "Seats are decremented atomically in the database; the last seat in a slot can never be sold twice, even when two patients tap at the same second."],
        hi: ["लिंक WhatsApp के अंदर बुकिंग पेज खोलता है। मरीज़ हर दवा की उपलब्धता और इस फ़ार्मेसी के असली विकल्प देखता है: अभी लें (तुरंत टोकन), आज बाद में (खाली सीटों वाले स्लॉट), कल या कोई और तारीख़।", "सीटें डेटाबेस में एटॉमिक रूप से घटती हैं; किसी स्लॉट की आख़िरी सीट दो बार कभी नहीं बिक सकती।"],
      },
    },
  ];
  if (!choice) return items;

  const confirmTime = choice === "tomorrow" ? "10:16" : "10:15";
  const confirm: Item = choice === "now"
    ? {
      kind: "in", time: confirmTime, event: "booking_confirmed", link: "track",
      text: msg("booking_confirmed", { date: "Sat 13 Dec", time: `now · token ${TOKEN} (~12 min)` }),
      behind: {
        en: ["Collect now issued token C-014 at once from the pharmacy's atomic sequence and placed the order in the immediate queue; Counter 2 was allocated by category, current load and measured service time.", "The estimated wait (~12 min) comes from the live queue in front of her, not from a fixed number."],
        hi: ["अभी लें ने फ़ार्मेसी की एटॉमिक सीक्वेंस से तुरंत टोकन C-014 दिया और ऑर्डर को तत्काल कतार में रखा; काउंटर 2 श्रेणी, मौजूदा लोड और मापे गए सेवा समय से चुना गया।", "अनुमानित प्रतीक्षा (~12 मिनट) उसके आगे की लाइव कतार से आती है, किसी तय संख्या से नहीं।"],
      },
    }
    : {
      kind: "in", time: confirmTime, event: "booking_confirmed", link: "track",
      text: msg("booking_confirmed", choice === "later" ? { date: "Sat 13 Dec", time: "12:30" } : { date: "Sun 14 Dec", time: "09:30" }),
      behind: {
        en: ["One seat of the chosen slot is taken under a database lock; the order is now Booked with a promised time. The patient can reschedule or cancel from the tracking page within the hospital's rules.", "Hospital side: the order shows under Today's Scheduled (or Tomorrow's) with the slot time, not in the live queue yet, so pharmacists can prepare in order of promised time."],
        hi: ["चुने गए स्लॉट की एक सीट डेटाबेस लॉक में ली गई; ऑर्डर अब Booked है और उसका वादा किया गया समय है। मरीज़ अस्पताल के नियमों में रहकर ट्रैकिंग पेज से समय बदल या रद्द कर सकता है।", "अस्पताल की ओर: ऑर्डर Today's Scheduled (या Tomorrow's) में स्लॉट समय के साथ दिखता है, अभी लाइव कतार में नहीं।"],
      },
    };
  items.push(confirm);

  const t = choice === "now"
    ? { prep: "10:17", ready: "10:24", pay: "10:26", call: "10:29", done: "10:32", pillPrep: null as Record<Lang, string> | null }
    : choice === "later"
      ? { prep: "11:40", ready: "11:41", pay: "11:42", call: "12:28", done: "12:31", pillPrep: { en: "11:30 · one hour before the slot", hi: "11:30 · स्लॉट से एक घंटा पहले" } }
      : { prep: "08:40", ready: "08:41", pay: "08:43", call: "09:27", done: "09:31", pillPrep: { en: "Tomorrow · Sun 14 Dec", hi: "कल · रवि 14 दिस" } };

  if (choice !== "now") {
    items.push({ kind: "pill", text: t.pillPrep! });
    items.push({
      kind: "in", time: choice === "later" ? "11:30" : "08:30", event: "booking_reminder", link: "track",
      text: msg("booking_reminder", { time: choice === "later" ? "12:30" : "09:30" }),
      behind: {
        en: ["The scheduler sends the reminder the configured number of minutes before the slot and, at the same moment, promotes the order from Booked to Queued: token C-014 is issued and Counter 2 allocated, so preparation starts before the patient leaves home.", "A patient who does not come within the grace period becomes a no-show; the reserved stock is released and a rebooking link is sent."],
        hi: ["शेड्यूलर स्लॉट से तय मिनट पहले रिमाइंडर भेजता है और उसी क्षण ऑर्डर को Booked से Queued करता है: टोकन C-014 जारी, काउंटर 2 आवंटित, ताकि मरीज़ के घर से निकलने से पहले तैयारी शुरू हो।", "ग्रेस अवधि में न आने पर no-show; आरक्षित स्टॉक छूट जाता है और दोबारा बुकिंग लिंक जाता है।"],
      },
    });
  }

  items.push({
    kind: "in", time: t.prep, event: "preparation_started", link: "track",
    text: msg("preparation_started", {}),
    behind: {
      en: ["Counter 2 called token C-014 for preparation. The pharmacist verified the prescription against her recorded Penicillin allergy, duplicate-ingredient and interaction rules, and mapped each line to stock.", "Start preparation reserved batches first-expiry-first-out under a row lock: Metformin MT-2271, Telmisartan TL-0912, Atorvastatin AT-5520. Two orders can never claim the same strips.", "Had a medicine been short, an availability_update message would list exactly what is short; nothing is substituted silently."],
      hi: ["काउंटर 2 ने तैयारी के लिए टोकन C-014 बुलाया। फ़ार्मासिस्ट ने दर्ज पेनिसिलिन एलर्जी, डुप्लीकेट-घटक और इंटरैक्शन नियमों से प्रिस्क्रिप्शन जाँचा और हर लाइन को स्टॉक से जोड़ा।", "तैयारी शुरू करने पर बैच पहले-एक्सपायरी-पहले (FEFO) रो लॉक में आरक्षित हुए। दो ऑर्डर एक ही स्ट्रिप कभी नहीं ले सकते।", "दवा कम होती तो availability_update संदेश बताता कि क्या कम है; चुपचाप कोई बदलाव नहीं।"],
    },
  });
  items.push({
    kind: "in", time: t.ready, event: "order_ready", link: "track",
    text: msg("order_ready", { counter: ", Counter 2" }),
    behind: {
      en: ["Mark READY moved the order to Ready and raised the pharmacy bill: ₹1,214.00, MRP with GST included per line. The tracking page now shows the bill and a Pay online button because this pharmacy allows online payment.", "Payment and dispensing are separate states: the pharmacist cannot dispense until the bill is paid or hospital credit is approved, and paying never deducts stock."],
      hi: ["READY करने पर ऑर्डर Ready हुआ और फ़ार्मेसी बिल बना: ₹1,214.00, हर लाइन पर GST सहित MRP। ट्रैकिंग पेज पर अब बिल और Pay online बटन है क्योंकि यह फ़ार्मेसी ऑनलाइन भुगतान की अनुमति देती है।", "भुगतान और डिस्पेंसिंग अलग-अलग स्थितियाँ हैं: बिल चुके या अस्पताल क्रेडिट स्वीकृत हो, तभी दवा दी जाती है; भुगतान से स्टॉक नहीं घटता।"],
    },
  });
  items.push({
    kind: "sheet", sheet: "pay",
    behind: {
      en: ["From the tracking page the patient pays through Razorpay (UPI, card or net banking). The order is created on the server, the gateway's signature is verified on the server, and the webhook settles the same payment again safely, so a double callback cannot record it twice."],
      hi: ["ट्रैकिंग पेज से मरीज़ Razorpay (UPI, कार्ड या नेट बैंकिंग) से भुगतान करता है। ऑर्डर सर्वर पर बनता है, गेटवे की सिग्नेचर सर्वर पर जाँची जाती है, और वेबहुक उसी भुगतान को सुरक्षित रूप से दोबारा सेटल करता है, इसलिए दो बार दर्ज नहीं हो सकता।"],
    },
  });
  items.push({
    kind: "in", time: t.pay, event: "payment_received", link: "receipt",
    text: msg("payment_received", { amount: "1,214.00" }),
    behind: {
      en: ["A HospitalPayment is recorded against the pharmacy invoice; the receipt is on the tracking page and in the hospital's cashier reconciliation for the day. Cash, UPI, card or approved credit at the counter are recorded the same way by the billing operator."],
      hi: ["फ़ार्मेसी इनवॉइस पर HospitalPayment दर्ज; रसीद ट्रैकिंग पेज और दिन के कैशियर रीकंसिलिएशन में। काउंटर पर नकद, UPI, कार्ड या स्वीकृत क्रेडिट बिलिंग ऑपरेटर उसी तरह दर्ज करता है।"],
    },
  });
  if (choice !== "now") items.push({ kind: "pill", text: choice === "later" ? { en: "12:28 · she arrives at the pharmacy", hi: "12:28 · वह फ़ार्मेसी पहुँचती है" } : { en: "09:27 · she arrives at the pharmacy", hi: "09:27 · वह फ़ार्मेसी पहुँचती है" } });
  items.push({
    kind: "in", time: t.call, event: "counter_assigned",
    text: msg("counter_assigned", { counter: "Counter 2" }),
    behind: {
      en: ["The counter pressed Call for collection. The waiting-area TV shows C-014 → Counter 2 and announces it in English and Hindi; the phone gets this message; the tracking page updates live over a server-sent event. The board shows tokens only, never names or medicines."],
      hi: ["काउंटर ने Call for collection दबाया। प्रतीक्षा-कक्ष की TV पर C-014 → Counter 2 दिखता है और अंग्रेज़ी-हिंदी में घोषणा होती है; फ़ोन पर यह संदेश आता है; ट्रैकिंग पेज लाइव अपडेट होता है। बोर्ड पर सिर्फ़ टोकन, कभी नाम या दवा नहीं।"],
    },
  });
  items.push({
    kind: "in", time: t.done, event: "collection_confirmed",
    text: msg("collection_confirmed", {}),
    behind: {
      en: ["The pharmacist checked the last four digits of her mobile, recorded counselling (after food) and confirmed dispensing. Only now is stock deducted: the sale, GST invoice INV/MAIN/26-27/008812, batch ledger, dispense record and her prescription history were written in one transaction; a second click cannot dispense twice.", "Everything above is in the order's append-only history with who and when, and in the hospital's hash-chained audit trail."],
      hi: ["फ़ार्मासिस्ट ने मोबाइल के आख़िरी चार अंक जाँचे, परामर्श (खाने के बाद) दर्ज किया और डिस्पेंसिंग की पुष्टि की। अब ही स्टॉक घटा: बिक्री, GST इनवॉइस, बैच लेजर, डिस्पेंस रिकॉर्ड और प्रिस्क्रिप्शन इतिहास एक ट्रांज़ैक्शन में लिखे गए; दूसरा क्लिक दोबारा नहीं दे सकता।", "ऊपर का सब कुछ ऑर्डर के append-only इतिहास और अस्पताल के hash-chained ऑडिट ट्रेल में है।"],
    },
  });
  items.push({
    kind: "out", time: t.done, text: { en: "Thank you 🙏 no queue at all today", hi: "धन्यवाद 🙏 आज कोई लाइन नहीं लगी" },
    behind: {
      en: ["Replies are received on the hospital's WhatsApp webhook and stored; STOP opts the patient out of WhatsApp, and PharmaFlow then uses SMS and the web link. The tracking page always works without WhatsApp."],
      hi: ["जवाब अस्पताल के WhatsApp वेबहुक पर मिलते और संग्रहित होते हैं; STOP लिखने पर मरीज़ WhatsApp से बाहर हो जाता है और PharmaFlow फिर SMS और वेब लिंक का उपयोग करता है। ट्रैकिंग पेज हमेशा WhatsApp के बिना भी चलता है।"],
    },
  });
  return items;
}

const UI: Record<Lang, Record<string, string>> = {
  en: { play: "Play demo", pause: "Pause", next: "Next message", restart: "Restart", business: "Business account", online: "online", meta: "This business uses a secure service from Meta to manage this chat.", behind: "Behind this message", pick: "Choose your collection time", pickSub: "City General Hospital · Main OPD Pharmacy · 3 medicines, all in stock", now: "Token now · about 12 min wait", later: "4 seats left", tomorrow: "Slot open", other: "Another date", pay: "Pay ₹1,214.00", paySub: "Pharmacy bill · Order PF-MAIN-20261213-0042 · GST included", upi: "Pay with UPI", card: "Card or net banking", cash: "Or pay cash at the counter", type: "Type a message", tapPick: "Tap a choice on the phone to continue", seen: "Seen", step: "Message", of: "of", fictional: "Sample conversation with a fictional patient. Messages are PharmaFlow's real default templates; a hospital edits them in any language." },
  hi: { play: "डेमो चलाएँ", pause: "रोकें", next: "अगला संदेश", restart: "फिर से", business: "बिज़नेस अकाउंट", online: "ऑनलाइन", meta: "यह बिज़नेस इस चैट को प्रबंधित करने के लिए Meta की सुरक्षित सेवा का उपयोग करता है।", behind: "इस संदेश के पीछे", pick: "दवाई लेने का समय चुनें", pickSub: "City General Hospital · Main OPD Pharmacy · 3 दवाइयाँ, सभी उपलब्ध", now: "अभी टोकन · लगभग 12 मिनट", later: "4 सीटें बाक़ी", tomorrow: "स्लॉट खुला", other: "कोई और तारीख़", pay: "₹1,214.00 भुगतान करें", paySub: "फ़ार्मेसी बिल · ऑर्डर PF-MAIN-20261213-0042 · GST सहित", upi: "UPI से भुगतान", card: "कार्ड या नेट बैंकिंग", cash: "या काउंटर पर नकद दें", type: "संदेश लिखें", tapPick: "आगे बढ़ने के लिए फ़ोन पर एक विकल्प चुनें", seen: "देखा", step: "संदेश", of: "में से", fictional: "काल्पनिक मरीज़ के साथ नमूना बातचीत। संदेश PharmaFlow के असली डिफ़ॉल्ट टेम्पलेट हैं; अस्पताल इन्हें किसी भी भाषा में बदल सकता है।" },
};

export function PharmaFlowWhatsAppDemo() {
  const [lang, setLang] = useState<Lang>("en");
  const [choice, setChoice] = useState<Choice | null>(null);
  const [shown, setShown] = useState(2); // items visible: pill + first message
  const [playing, setPlaying] = useState(false);
  const [paid, setPaid] = useState(false);
  const items = demoScript(choice);
  const visible = items.slice(0, shown);
  const current = visible[visible.length - 1];
  const waitingSheet = current?.kind === "sheet" && ((current.sheet === "book" && !choice) || (current.sheet === "pay" && !paid));
  const done = shown >= items.length;
  const scroller = useRef<HTMLDivElement>(null);
  const t = UI[lang];

  useEffect(() => {
    if (!playing || done || waitingSheet) return;
    const id = setTimeout(() => setShown((n) => Math.min(items.length, n + 1)), current?.kind === "pill" ? 700 : 1900);
    return () => clearTimeout(id);
  }, [playing, done, waitingSheet, shown, items.length, current?.kind]);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [shown, lang]);

  const next = () => { if (!waitingSheet) setShown((n) => Math.min(items.length, n + 1)); };
  const restart = () => { setChoice(null); setPaid(false); setShown(2); setPlaying(false); };
  const pick = (c: Choice) => { setChoice(c); setShown((n) => n + 1); };
  const pay = () => { setPaid(true); setShown((n) => n + 1); };
  const explain = [...visible].reverse().find((x): x is Exclude<Item, { kind: "pill" }> => x.kind !== "pill");
  const msgCount = visible.filter((x) => x.kind === "in" || x.kind === "out").length;
  const total = items.filter((x) => x.kind === "in" || x.kind === "out").length;

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[400px_minmax(0,1fr)]">
      {/* Phone */}
      <div className="mx-auto w-full max-w-[400px]">
        <div className="relative rounded-[46px] bg-[#101413] p-[10px] shadow-[0_40px_80px_-30px_rgba(0,0,0,.55)]">
          <div className="absolute left-1/2 top-[18px] z-20 h-[26px] w-[110px] -translate-x-1/2 rounded-full bg-[#101413]" aria-hidden />
          <div className="relative flex h-[760px] max-h-[70vh] min-h-[520px] lg:max-h-[82vh] flex-col overflow-hidden rounded-[38px] bg-[#EFEAE2] text-[#111B21]">
            <div className="flex items-center justify-between bg-[#008069] px-6 pt-3 text-[12px] font-semibold text-white"><span>10:12</span><span className="tracking-tight">●●● ▲ ▮</span></div>
            <header className="flex items-center gap-2 bg-[#008069] px-2 py-2 text-white">
              <ChevronLeft size={22} aria-hidden />
              <div className="flex size-9 items-center justify-center rounded-full bg-[#DCF8C6] text-[13px] font-bold text-[#075E54]">CG</div>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="flex items-center gap-1 truncate text-[15px] font-semibold">{H} <BadgeCheck size={15} className="fill-[#25D366] text-[#008069]" aria-label="Verified business" /></div>
                <div className="text-[12px] text-white/80">{playing ? t.online : t.business}</div>
              </div>
              <Video size={20} aria-hidden /><Phone size={18} aria-hidden /><MoreVertical size={20} aria-hidden />
            </header>
            <div ref={scroller} className="relative flex-1 overflow-y-auto px-3 py-2 [background-image:radial-gradient(rgba(0,0,0,.045)_1px,transparent_1px)] [background-size:14px_14px]" aria-live="polite">
              <div className="mx-auto mb-2 w-fit max-w-[92%] rounded-lg bg-[#FFEECD] px-3 py-1.5 text-center text-[11.5px] text-[#54656F] shadow-sm">🔒 {t.meta}</div>
              {visible.map((it, k) => {
                if (it.kind === "pill") return <div key={k} className="mx-auto my-2 w-fit rounded-lg bg-white/90 px-2.5 py-1 text-[11.5px] font-medium uppercase tracking-wide text-[#54656F] shadow-sm">{it.text[lang]}</div>;
                if (it.kind === "sheet") return null;
                const out = it.kind === "out";
                return (
                  <div key={k} className={`my-1 flex ${out ? "justify-end" : "justify-start"}`}>
                    <div className={`relative max-w-[86%] rounded-lg px-2.5 pb-1.5 pt-1.5 text-[13.5px] leading-[1.4] shadow-[0_1px_.5px_rgba(11,20,26,.13)] ${out ? "rounded-tr-none bg-[#D9FDD3]" : "rounded-tl-none bg-white"}`}>
                      <Bubble text={it.text[lang]} />
                      {!out && it.preview && it.link === "book" && (
                        <div className="mt-1.5 overflow-hidden rounded-md bg-[#F5F6F6]">
                          <div className="h-[6px] bg-[#0B5E5B]" />
                          <div className="px-2.5 py-2"><div className="text-[12.5px] font-semibold text-[#111B21]">{it.preview[lang]}</div><div className="text-[11.5px] text-[#54656F]">medoro.in</div></div>
                        </div>
                      )}
                      <div className="mt-0.5 flex items-center justify-end gap-1 text-[10.5px] text-[#667781]">{it.time}{out && <span className="text-[#53BDEB]" aria-label={t.seen}>✓✓</span>}</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-2 bg-[#F0F2F5] px-2 py-2"><div className="flex h-10 flex-1 items-center rounded-full bg-white px-4 text-[13.5px] text-[#8696A0]">{t.type}</div><div className="flex size-10 items-center justify-center rounded-full bg-[#00A884] text-white"><span className="text-[14px]">🎤</span></div></div>

            {/* In-app browser sheets */}
            {waitingSheet && current?.kind === "sheet" && (
              <div className="absolute inset-0 z-10 flex flex-col justify-end bg-black/35">
                <div className="rounded-t-3xl bg-white p-4 shadow-2xl">
                  <div className="mb-3 flex items-center gap-2 text-[11.5px] text-[#54656F]"><Lock size={12} aria-hidden /> medoro.in <span className="ml-auto rounded-full bg-[#E7F5F2] px-2 py-0.5 font-semibold text-[#0B5E5B]">MEDORO PharmaFlow</span></div>
                  {current.sheet === "book" ? (
                    <>
                      <div className="text-[16px] font-bold text-[#111B21]">{t.pick}</div>
                      <div className="mb-3 text-[12.5px] text-[#54656F]">{t.pickSub}</div>
                      <div className="grid gap-2">
                        {(["now", "later", "tomorrow"] as Choice[]).map((c) => (
                          <button key={c} type="button" onClick={() => pick(c)} className="flex items-center justify-between rounded-xl border border-[#D7E3E0] px-3.5 py-3 text-left hover:border-[#0B5E5B] hover:bg-[#F2F9F7]">
                            <span className="text-[14px] font-semibold text-[#111B21]">{CHOICE_LABEL[c][lang]}</span><span className="text-[12px] text-[#0B5E5B]">{t[c]}</span>
                          </button>
                        ))}
                        <div className="rounded-xl border border-dashed border-[#D7E3E0] px-3.5 py-2.5 text-[13px] text-[#8696A0]">{t.other} ›</div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-[16px] font-bold text-[#111B21]">{t.pay}</div>
                      <div className="mb-3 text-[12.5px] text-[#54656F]">{t.paySub}</div>
                      <div className="mb-3 rounded-xl bg-[#F5F7F6] p-3 text-[12.5px]">
                        {[["Metformin 500 mg × 60", "₹192.00"], ["Telmisartan 40 mg × 30", "₹486.00"], ["Atorvastatin 10 mg × 30", "₹536.00"]].map(([a, b]) => <div key={a} className="flex justify-between py-0.5"><span>{a}</span><span className="font-semibold">{b}</span></div>)}
                        <div className="mt-1 flex justify-between border-t border-[#E2E6E5] pt-1.5 font-bold"><span>Total</span><span>₹1,214.00</span></div>
                      </div>
                      <button type="button" onClick={pay} className="w-full rounded-xl bg-[#0B5E5B] px-4 py-3 text-[14.5px] font-semibold text-white hover:bg-[#084744]">{t.upi}</button>
                      <button type="button" onClick={pay} className="mt-2 w-full rounded-xl border border-[#D7E3E0] px-4 py-2.5 text-[13.5px] font-semibold text-[#111B21]">{t.card}</button>
                      <div className="mt-2 text-center text-[12px] text-[#8696A0]">{t.cash}</div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Controls + explanation */}
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setPlaying((p) => !p)} disabled={done} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--s-brand)] px-4 text-[14.5px] font-semibold text-white disabled:opacity-40 hover:bg-[var(--s-brand-ink)]">{playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{playing ? t.pause : t.play}</button>
          <button type="button" onClick={next} disabled={done || waitingSheet} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[var(--s-line)] bg-white px-4 text-[14.5px] font-semibold disabled:opacity-40 hover:bg-[var(--s-soft)]"><SkipForward size={16} aria-hidden />{t.next}</button>
          <button type="button" onClick={restart} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[var(--s-line)] bg-white px-4 text-[14.5px] font-semibold hover:bg-[var(--s-soft)]"><RotateCcw size={16} aria-hidden />{t.restart}</button>
          <div className="ml-auto inline-flex rounded-xl border border-[var(--s-line)] bg-white p-1 text-[13px] font-semibold" role="group" aria-label="Language">
            {(["en", "hi"] as Lang[]).map((l) => <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} className={`rounded-lg px-3 py-1.5 ${lang === l ? "bg-[var(--s-brand)] text-white" : "text-[var(--s-muted)]"}`}>{l === "en" ? "English" : "हिंदी"}</button>)}
          </div>
        </div>
        <div className="text-[13px] text-[var(--s-muted)]">{t.step} {msgCount} {t.of} {choice ? total : "9+"}{waitingSheet && <span className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-[#FFF4D6] px-2.5 py-0.5 font-semibold text-[#7A5A00]"><span className="size-1.5 animate-pulse rounded-full bg-[#E0A500]" />{t.tapPick}</span>}</div>

        <div className="rounded-2xl border border-[var(--s-line)] bg-white p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="text-[12.5px] font-semibold uppercase tracking-wider text-[var(--s-brand)]">{t.behind}</span>{explain && explain.kind === "in" && <code className="rounded-md bg-[var(--s-soft)] px-2 py-0.5 text-[12px] text-[var(--s-ink)]">pharmaflow.{explain.event}</code>}</div>
          <ul className="m-0 list-none space-y-2.5 p-0 text-[14.5px] leading-[1.6] text-[var(--s-ink-2)]">
            {(explain?.behind[lang] ?? []).map((line) => <li key={line} className="flex gap-2.5"><span className="mt-[9px] size-1.5 flex-none rounded-full bg-[var(--s-brand)]" />{line}</li>)}
          </ul>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(lang === "en"
            ? [["Patient", "No app, no password, no standing in line. A private link, a token, a counter number and a receipt, in her language."], ["Pharmacy", "Orders arrive sorted by promised time. Preparation happens before the patient reaches the counter; the counter hands over instead of assembling."], ["Hospital", "Every message, booking, bill, payment and dispense is a recorded transaction with who and when. Nothing depends on WhatsApp being up."]]
            : [["मरीज़", "कोई ऐप नहीं, कोई पासवर्ड नहीं, कोई लाइन नहीं। एक निजी लिंक, एक टोकन, एक काउंटर नंबर और रसीद, उसकी भाषा में।"], ["फ़ार्मेसी", "ऑर्डर वादा किए गए समय के क्रम में आते हैं। मरीज़ काउंटर तक पहुँचने से पहले तैयारी हो जाती है; काउंटर जोड़ने के बजाय सौंपता है।"], ["अस्पताल", "हर संदेश, बुकिंग, बिल, भुगतान और डिस्पेंस एक दर्ज ट्रांज़ैक्शन है, किसके द्वारा और कब सहित। कुछ भी WhatsApp के चलने पर निर्भर नहीं।"]]
          ).map(([a, b]) => <div key={a} className="rounded-2xl bg-[var(--s-soft)] p-4"><div className="text-[13px] font-semibold text-[var(--s-brand)]">{a}</div><p className="m-0 mt-1 text-[13.5px] leading-[1.55] text-[var(--s-ink-2)]">{b}</p></div>)}
        </div>
        <p className="m-0 text-[12.5px] text-[var(--s-muted)]">{t.fictional}</p>
      </div>
    </div>
  );
}

function Bubble({ text }: { text: string }) {
  const parts = text.split(/(medoro\.in\/[\w/.-]+)/g);
  return <span>{parts.map((p, i) => (p.startsWith("medoro.in/") ? <span key={i} className="break-all text-[#027EB5] underline">{p}</span> : <span key={i}>{p}</span>))}</span>;
}
