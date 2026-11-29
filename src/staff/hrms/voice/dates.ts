import { addDays } from "@/lib/dates";

// The voice assistant passes dates symbolically ("tomorrow", "mon", "next_mon", "d:2:12"), so what the model heard
// is never confused with a calendar: this resolves them against India's today.

const WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const dow = (iso: string) => new Date(iso + "T00:00:00Z").getUTCDay();

/** `past`: the date is something that already happened (attendance); a weekday then means the most recent one. */
export function resolveSymbolicDate(sym: string, today: string, past = false): string | null {
  if (sym === "today") return today;
  if (sym === "tomorrow") return addDays(today, 1);
  if (sym === "day_after_tomorrow") return addDays(today, 2);
  if (sym === "yesterday") return addDays(today, -1);
  const wm = /^(next_)?(mon|tue|wed|thu|fri|sat|sun)$/.exec(sym);
  if (wm) {
    const target = WD.indexOf(wm[2]);
    const cur = dow(today);
    if (past) { const back = (cur - target + 7) % 7; return addDays(today, -(back === 0 ? 7 : back)); }
    // "Monday" is the next one (today counts); "next Monday" is that weekday in the calendar week (Mon-Sun) after this one.
    if (wm[1]) {
      const isoToday = (cur + 6) % 7, isoTarget = (target + 6) % 7;
      return addDays(today, 7 - isoToday + isoTarget);
    }
    return addDays(today, (target - cur + 7) % 7);
  }
  const dm = /^d:(\d{1,2}):(\d{1,2})$/.exec(sym);
  if (dm) {
    const d = Number(dm[1]), m = Number(dm[2]);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const year = Number(today.slice(0, 4));
    const mk = (y: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const valid = (iso: string) => new Date(iso + "T00:00:00Z").getUTCDate() === d;
    let iso = mk(year);
    if (!valid(iso)) return null;
    // A date long gone for a future request means next year; a date well ahead for a past request means last year.
    if (!past && iso < addDays(today, -30)) iso = mk(year + 1);
    if (past && iso > addDays(today, 30)) iso = mk(year - 1);
    return valid(iso) ? iso : null;
  }
  return null;
}

/** "2 Dec", for speech and captions. */
export const spokenDay = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
