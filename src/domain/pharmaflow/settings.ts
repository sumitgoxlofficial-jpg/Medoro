import { z } from "zod";

/**
 * Tenant-specific PharmaFlow configuration, stored as JSON on PfPharmacy.settings. Every field has a default so a
 * freshly created pharmacy works; hospitals change what they need from /pharmacy/admin. Nothing here is hard-coded
 * per hospital: categories, counters and templates live in their own tables.
 */
const HHMM = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM");

export const dayHoursSchema = z.object({ open: HHMM, close: HHMM }).nullable();

export const pfSettingsSchema = z.object({
  /** Operating hours per weekday (0 = Sunday). `null` closes the pharmacy that day. */
  operatingHours: z
    .object({ 0: dayHoursSchema, 1: dayHoursSchema, 2: dayHoursSchema, 3: dayHoursSchema, 4: dayHoursSchema, 5: dayHoursSchema, 6: dayHoursSchema })
    .default({ 0: { open: "09:00", close: "13:00" }, 1: { open: "08:00", close: "20:00" }, 2: { open: "08:00", close: "20:00" }, 3: { open: "08:00", close: "20:00" }, 4: { open: "08:00", close: "20:00" }, 5: { open: "08:00", close: "20:00" }, 6: { open: "08:00", close: "20:00" } }),
  holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(400).default([]),
  booking: z
    .object({
      allowNow: z.boolean().default(true),
      /** "Collect now" closes this many minutes before the pharmacy closes. */
      nowCutoffMinutes: z.number().int().min(0).max(240).default(30),
      /** The immediate queue stops taking new orders beyond this many waiting tokens; the patient is offered a slot instead. */
      maxNowQueue: z.number().int().min(1).max(500).default(40),
      slotMinutes: z.number().int().min(10).max(240).default(30),
      maxPerSlot: z.number().int().min(1).max(500).default(10),
      /** How many days ahead a patient may book (1 = today only, 2 = today and tomorrow …). */
      horizonDays: z.number().int().min(1).max(30).default(3),
      /** Scheduled orders enter the preparation queue this long before their slot. */
      prepLeadMinutes: z.number().int().min(0).max(24 * 60).default(60),
      /** A patient may cancel or reschedule until this long before the slot. */
      cancelWindowMinutes: z.number().int().min(0).max(24 * 60).default(30),
      maxReschedules: z.number().int().min(0).max(10).default(2),
      /** A ready order not collected this long after the slot (or after ready, for NOW) is flagged as a no-show. */
      noShowGraceMinutes: z.number().int().min(10).max(24 * 60).default(90),
      /** An unbooked prescription's booking link expires after this many hours. */
      bookingLinkHours: z.number().int().min(1).max(24 * 30).default(72),
      /** Patients confirm booking actions with the last 4 digits of their registered mobile number. */
      requirePhoneLast4: z.boolean().default(true),
      allowWaitlist: z.boolean().default(true),
    })
    .prefault({}),
  payment: z
    .object({
      /** pay_before_dispense: paid or approved credit before dispensing; pay_at_counter: dispense then collect; credit_allowed: hospital credit without approval. */
      policy: z.enum(["pay_before_dispense", "pay_at_counter", "credit_allowed"]).default("pay_before_dispense"),
      allowOnline: z.boolean().default(true),
      allowPartialFulfilment: z.boolean().default(true),
      /** Discount % a billing operator may give without an override. */
      discountCapPct: z.number().min(0).max(100).default(0),
      invoicePrefix: z.string().trim().max(12).default("PH"),
    })
    .prefault({}),
  notifications: z
    .object({
      whatsapp: z.boolean().default(true),
      sms: z.boolean().default(true),
      email: z.boolean().default(false),
      defaultLanguage: z.string().trim().min(2).max(8).default("en"),
      languages: z.array(z.string().trim().min(2).max(8)).min(1).default(["en", "hi"]),
      reminderMinutesBefore: z.number().int().min(0).max(24 * 60).default(60),
      hospitalDisplayName: z.string().trim().max(80).default(""),
    })
    .prefault({}),
  queue: z
    .object({
      autoAssignCounter: z.boolean().default(true),
      /** An order later than its promise by this many minutes raises a delay alert. */
      delayThresholdMinutes: z.number().int().min(1).max(600).default(15),
      /** Default minutes per order used until counters have a measured service time. */
      defaultServiceMinutes: z.number().int().min(1).max(120).default(4),
      /** How long a stock reservation lives after preparation if the patient does not collect. */
      reservationHours: z.number().int().min(1).max(24 * 7).default(48),
    })
    .prefault({}),
  display: z
    .object({
      voice: z.boolean().default(true),
      theme: z.enum(["light", "dark"]).default("light"),
      languages: z.array(z.string().trim().min(2).max(8)).min(1).default(["en"]),
      instructions: z.string().trim().max(400).default("Please wait for your token to be called. Keep your tracking link or token slip ready."),
    })
    .prefault({}),
});

export type PfSettings = z.infer<typeof pfSettingsSchema>;
export type PfSettingsInput = z.input<typeof pfSettingsSchema>;

/** Parses stored settings, filling every missing field with its default. Never throws on an empty object. */
export function parseSettings(raw: unknown): PfSettings {
  const r = pfSettingsSchema.safeParse(raw ?? {});
  return r.success ? r.data : pfSettingsSchema.parse({});
}

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const fromMinutes = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

/** Opening hours for a date (YYYY-MM-DD), or null when closed (holiday or no hours that weekday). */
export function hoursFor(settings: PfSettings, dateIso: string): { open: string; close: string } | null {
  if (settings.holidays.includes(dateIso)) return null;
  const dow = new Date(`${dateIso}T00:00:00.000Z`).getUTCDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  return settings.operatingHours[dow] ?? null;
}

/** Local wall-clock minutes for a timezone (IANA), e.g. 14:35 → 875. */
export function localMinutes(now: Date, timezone: string): { dateIso: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hour = Number(get("hour")) % 24;
  return { dateIso: `${get("year")}-${get("month")}-${get("day")}`, minutes: hour * 60 + Number(get("minute")) };
}

/** The instant a pharmacy-local date + HH:MM refers to, for any IANA timezone (no server-zone assumption). */
export function zonedInstant(dateIso: string, hhmm: string, timezone: string): Date {
  const guess = new Date(`${dateIso}T${hhmm}:00.000Z`);
  const local = localMinutes(guess, timezone);
  const wantMinutes = toMinutes(hhmm);
  const dayDiff = Math.round((new Date(`${local.dateIso}T00:00:00.000Z`).getTime() - new Date(`${dateIso}T00:00:00.000Z`).getTime()) / 86_400_000);
  const offsetMinutes = dayDiff * 1440 + local.minutes - wantMinutes; // how far the zone is ahead of UTC
  return new Date(guess.getTime() - offsetMinutes * 60_000);
}

/** Whether "Collect now" is open right now. */
export function nowBookingOpen(settings: PfSettings, now: Date, timezone: string): { open: boolean; reason?: string } {
  if (!settings.booking.allowNow) return { open: false, reason: "Immediate collection is not offered by this pharmacy." };
  const { dateIso, minutes } = localMinutes(now, timezone);
  const h = hoursFor(settings, dateIso);
  if (!h) return { open: false, reason: "The pharmacy is closed today." };
  if (minutes < toMinutes(h.open)) return { open: false, reason: `The pharmacy opens at ${h.open}.` };
  if (minutes > toMinutes(h.close) - settings.booking.nowCutoffMinutes) return { open: false, reason: "The pharmacy is closing; choose a collection slot instead." };
  return { open: true };
}

/** Slot start times for a date from the operating hours and slot length. */
export function slotTimesFor(settings: PfSettings, dateIso: string): { startTime: string; endTime: string }[] {
  const h = hoursFor(settings, dateIso);
  if (!h) return [];
  const out: { startTime: string; endTime: string }[] = [];
  const close = toMinutes(h.close);
  for (let t = toMinutes(h.open); t + settings.booking.slotMinutes <= close; t += settings.booking.slotMinutes) {
    out.push({ startTime: fromMinutes(t), endTime: fromMinutes(t + settings.booking.slotMinutes) });
  }
  return out;
}
