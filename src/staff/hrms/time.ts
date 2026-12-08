import "server-only";
import { lateAfterFor } from "./shifts";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { UserError } from "@/server/action";
import { ALLOWED, MAX_BYTES, MAX_LABEL, getObject, putObject, sniff } from "@/server/storage";
import { addDays, dateOnly, isoOf, todayISO } from "@/lib/dates";
import { audit, can, holders, inScope, partnersOf, loadSettings, need, needAdmin, notify, type Me } from "./auth";
import { visibleTo } from "./visibility";
import { closeIdle, idleToday, parseSelfie, purgeOld, saveSelfie } from "./monitor";
import { APPLY_IDS, CLAIM_TYPES, LEAVE_IDS, LEAVE_TYPES, UNPAID, daysText, leaveDays, leaveLabel, toMin, type Settings } from "./constants";
import { applyDuePromotions } from "./promotions";

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const IST = 330 * 60_000;
/** "HH:MM" in India time. */
/** Minutes of the daily lunch break that fall between check-in and check-out (the lunch hour is not work). */
export function lunchOverlapMin(inAt: Date, outAt: Date, s: Pick<Settings, "lunchFrom" | "lunchTo">) {
  const IST_MS = 5.5 * 3600_000, day0 = Math.floor((inAt.getTime() + IST_MS) / 86400_000) * 86400_000 - IST_MS; // midnight India time of the check-in day
  const from = day0 + toMin(s.lunchFrom) * 60_000, to = day0 + toMin(s.lunchTo) * 60_000;
  return Math.max(0, Math.round((Math.min(outAt.getTime(), to) - Math.max(inAt.getTime(), from)) / 60_000));
}
/** Time actually worked: check-in to check-out, less the lunch hour and any other breaks taken. */
export const workedMin = (a: { inAt: Date; outAt: Date; breakMin: number }, s: Pick<Settings, "lunchFrom" | "lunchTo">) =>
  Math.max(0, Math.round((a.outAt.getTime() - a.inAt.getTime()) / 60_000) - lunchOverlapMin(a.inAt, a.outAt, s) - a.breakMin);
export const hm = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
/** Minutes since midnight → "HH:MM" (comparable with istClock). */
const clockOf = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const istClock = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(11, 16);
/** Is this date one of the weekly days off (Settings; Saturday and Sunday unless changed)? */
export const weekend = (day: string, off: number[] = [0, 6]) => off.includes(dateOnly(day).getUTCDay());
const daysBetween = (from: string, to: string) => { const out: string[] = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; };
export const monthBounds = (ym: string) => { const first = ym + "-01"; const d = dateOnly(first); const last = isoOf(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))); return { first, last }; };
export const ymOf = (day: string) => day.slice(0, 7);
export const addMonths = (ym: string, n: number) => { const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1)); return isoOf(d).slice(0, 7); };

// ── Holidays
export async function holidays(from?: string, to?: string) {
  const rows = await db.hrHoliday.findMany({ where: from && to ? { day: { gte: dateOnly(from), lte: dateOnly(to) } } : {}, orderBy: { day: "asc" } });
  return rows.map((h) => ({ id: h.id, day: isoOf(h.day), name: h.name, kind: h.kind }));
}
export async function addHoliday(me: Me, raw: { day: string; name: string; kind?: string }) {
  need(me, "attendance");
  const i = z.object({ day: iso, name: z.string().trim().min(2, "Enter the holiday name.").max(80), kind: z.string().trim().max(40).default("National holiday") }).parse(raw);
  if (await db.hrHoliday.findUnique({ where: { day: dateOnly(i.day) } })) throw new UserError("There is already a holiday on that date.");
  await db.hrHoliday.create({ data: { day: dateOnly(i.day), name: i.name, kind: i.kind || "National holiday" } });
  await audit(me, "Holiday added", `${i.day} · ${i.name}`);
}
export async function removeHoliday(me: Me, id: string) {
  need(me, "attendance");
  const h = await db.hrHoliday.findUnique({ where: { id } });
  if (!h) throw new UserError("Holiday not found.");
  await db.hrHoliday.delete({ where: { id } });
  await audit(me, "Holiday removed", `${isoOf(h.day)} · ${h.name}`);
}
/** Gazetted holidays that fall on the same date every year. */
const FIXED_HOLIDAYS: [string, string][] = [["01-26", "Republic Day"], ["04-14", "Dr. Ambedkar Jayanti"], ["08-15", "Independence Day"], ["10-02", "Gandhi Jayanti"], ["12-25", "Christmas"]];
/**
 * Festival holidays move with the moon, so they are listed per year (central government gazetted list). They can shift by a
 * day, and states add their own: HR checks them in the calendar and edits what differs. Years without a list get the fixed ones.
 */
const FESTIVAL_HOLIDAYS: Record<number, [string, string][]> = {
  2026: [["03-04", "Holi"], ["03-21", "Id-ul-Fitr"], ["03-26", "Ram Navami"], ["03-31", "Mahavir Jayanti"], ["04-03", "Good Friday"], ["05-01", "Buddha Purnima"], ["05-27", "Id-ul-Zuha (Bakrid)"],
    ["06-26", "Muharram"], ["08-26", "Milad-un-Nabi"], ["09-04", "Janmashtami"], ["10-20", "Dussehra"], ["11-08", "Diwali"], ["11-24", "Guru Nanak Jayanti"]],
};
/** Adds the official holidays of a year (existing dates are left alone). */
export async function addNationalHolidays(me: Me, year: number) {
  need(me, "attendance");
  const y = z.number().int().min(2020).max(2100).parse(year);
  const festivals = FESTIVAL_HOLIDAYS[y];
  const all = [...FIXED_HOLIDAYS, ...(festivals ?? [])];
  const r = await db.hrHoliday.createMany({ data: all.map(([d, name]) => ({ day: dateOnly(`${y}-${d}`), name, kind: "National holiday" })), skipDuplicates: true });
  await audit(me, "Official holidays added", `${y} · ${r.count} new`);
  return { added: r.count, festivals: !!festivals };
}

// ── Attendance
/** Is today a day this person is expected to work? Not a weekend, a holiday or approved leave. */
export async function isWorkDay(staffId: string, day = todayISO()) {
  if (weekend(day, (await loadSettings()).weekOff)) return false;
  const [hol, leave] = await Promise.all([db.hrHoliday.findUnique({ where: { day: dateOnly(day) } }), approvedLeaveOn(staffId, day)]);
  return !hol && (!leave || leave.half);
}
export async function today(me: Me) {
  const a = await db.hrAttendance.findUnique({ where: { staffId_day: { staffId: me.id, day: dateOnly(todayISO()) } } });
  return { inAt: a?.inAt?.toISOString() ?? null, outAt: a?.outAt?.toISOString() ?? null, status: a?.status ?? null, breakMin: a?.breakMin ?? 0 };
}
export async function checkIn(me: Me, selfie?: string) {
  const day = todayISO(), now = new Date();
  const s = await loadSettings();
  const photo = s.selfie && me.role !== "admin" ? parseSelfie(selfie) : null; // checked first: no selfie, no check-in, when the rule is on
  const have = await db.hrAttendance.findUnique({ where: { staffId_day: { staffId: me.id, day: dateOnly(day) } } });
  if (have?.inAt) throw new UserError("You have already checked in today.");
  const onLeave = await approvedLeaveOn(me.id, day);
  if (onLeave && !onLeave.half) throw new UserError("You are on approved leave today. Ask HR to cancel the leave first.");
  // Late after the rostered shift's start + grace, else the person's own shift start, else the company time.
  const own = (await db.hrProfile.findUnique({ where: { staffId: me.id }, select: { shiftStart: true } }))?.shiftStart;
  const { lateAfter } = await lateAfterFor(me.id, day, { shiftStart: own, lateAfter: s.lateAfter });
  const status = istClock(now) > lateAfter ? "late" : "present";
  await db.hrAttendance.upsert({ where: { staffId_day: { staffId: me.id, day: dateOnly(day) } }, update: { inAt: now, status }, create: { staffId: me.id, day: dateOnly(day), inAt: now, status } });
  await db.hrProfile.update({ where: { staffId: me.id }, data: { presence: "active", presenceNote: "", presenceAt: now } });
  if (photo) await saveSelfie(me.id, day, "in", photo);
  await purgeOld().catch(() => {}); // selfies and idle records past their retention
  await audit(me, "Checked in", istClock(now) + (photo ? " · selfie" : ""));
  return { status, at: now.toISOString() };
}
export async function checkOut(me: Me, selfie?: string) {
  const photo = (await loadSettings()).selfie ? parseSelfie(selfie) : null;
  const a = await db.hrAttendance.findUnique({ where: { staffId_day: { staffId: me.id, day: dateOnly(todayISO()) } } });
  if (!a?.inAt) throw new UserError("Check in first.");
  if (a.outAt) throw new UserError("You have already checked out today.");
  const now = new Date();
  await db.$transaction([
    db.hrAttendance.update({ where: { id: a.id }, data: { outAt: now } }),
    db.hrBreak.updateMany({ where: { staffId: me.id, endAt: null }, data: { endAt: now } }),
    db.hrProfile.update({ where: { staffId: me.id }, data: { presence: "offline", presenceNote: "" } }),
  ]);
  await closeIdle(me.id, now);
  if (photo) await saveSelfie(me.id, todayISO(), "out", photo);
  await audit(me, "Checked out", istClock(now) + (photo ? " · selfie" : ""));
}

const approvedLeaveOn = (staffId: string, day: string) => db.hrLeave.findFirst({ where: { staffId, status: "approved", fromDay: { lte: dateOnly(day) }, toDay: { gte: dateOnly(day) } } });

/** Working days outside someone's employment: never paid. Other "before" cells ("No record") are paid. */
export const BEFORE_JOINING = "Before joining", AFTER_LEAVING = "After leaving";
export type DayCell = { day: string; kind: "present" | "late" | "absent" | "leave" | "holiday" | "weekend" | "upcoming" | "today" | "before"; label: string; inAt: string | null; outAt: string | null; correctable: boolean };

/** One person's calendar month: a cell per day plus the counts. */
export async function monthFor(staffId: string, ym: string, s: Settings) {
  const { first, last } = monthBounds(ym);
  return { ym, ...(await rangeFor(staffId, first, last, s)) };
}
/** One person's days from `first` to `last`: a cell per day plus the counts. Absence is only counted when check-in is switched on. */
export async function rangeFor(staffId: string, first: string, last: string, s: Settings) {
  const todayDay = todayISO();
  const [att, hols, leaves, profile, corrections] = await Promise.all([
    db.hrAttendance.findMany({ where: { staffId, day: { gte: dateOnly(first), lte: dateOnly(last) } } }),
    holidays(first, last),
    db.hrLeave.findMany({ where: { staffId, status: "approved", fromDay: { lte: dateOnly(last) }, toDay: { gte: dateOnly(first) } } }),
    db.hrProfile.findUnique({ where: { staffId }, select: { joinDate: true, exitDate: true, createdAt: true } }),
    db.hrCorrection.findMany({ where: { staffId, status: "pending", day: { gte: dateOnly(first), lte: dateOnly(last) } } }),
  ]);
  const start = profile?.joinDate ? isoOf(profile.joinDate) : profile ? todayISO(profile.createdAt) : first;
  // Nobody could check in before their HRMS profile existed, so those days are never counted as absent.
  const created = profile ? todayISO(profile.createdAt) : first;
  const tracked = created > start ? created : start;
  const left = profile?.exitDate ? isoOf(profile.exitDate) : null; // last working day of someone who has left
  const byDay = new Map(att.map((a) => [isoOf(a.day), a]));
  const holBy = new Map(hols.map((h) => [h.day, h.name]));
  const asked = new Set(corrections.map((c) => isoOf(c.day)));
  const counts = { present: 0, late: 0, absent: 0, leave: 0, unpaid: 0, holidays: 0, overtimeMin: 0, workDays: 0 };
  const cells: DayCell[] = daysBetween(first, last).map((day) => {
    const a = byDay.get(day), lv = leaves.find((l) => isoOf(l.fromDay) <= day && isoOf(l.toDay) >= day);
    const inAt = a?.inAt?.toISOString() ?? null, outAt = a?.outAt?.toISOString() ?? null;
    const cell = (kind: DayCell["kind"], label: string, correctable = false): DayCell => ({ day, kind, label, inAt, outAt, correctable: correctable && !asked.has(day) });
    const working = !weekend(day, s.weekOff) && !holBy.has(day);
    // A half-day leave on a day the person also worked: half a day of leave (or of loss of pay, when unpaid).
    const halfNote = () => { if (!lv?.half || !working) return ""; if (lv.type === UNPAID) counts.unpaid += 0.5; else counts.leave += 0.5; return ` · half-day ${leaveLabel(lv.type)}`; };
    if (working && day >= start && day <= todayDay && (!left || day <= left)) counts.workDays++;
    if (a?.inAt && missedOut(a)) {
      const late = a.status === "late";
      if (late) counts.late++; else counts.present++;
      counts.absent += 0.5; // check-out is compulsory: half a day's loss of pay until HR corrects the day
      return cell(late ? "late" : "present", `${late ? "Late" : "Present"} · in ${fmtTime(a.inAt)} · ${MISSED_OUT}: half-day loss of pay until HR approves a correction${halfNote()}`, true);
    }
    if (a?.inAt) {
      const worked = a.outAt ? workedMin({ inAt: a.inAt, outAt: a.outAt, breakMin: a.breakMin }, s) : 0;
      if (a.outAt) counts.overtimeMin += Math.max(0, worked - s.workHours * 60);
      const late = a.status === "late";
      if (late) counts.late++; else counts.present++;
      const text = `${late ? "Late" : "Present"} · in ${fmtTime(a.inAt)}${a.outAt ? ` · out ${fmtTime(a.outAt)} · ${hm(worked)} worked${worked < s.workHours * 60 ? ` (${hm(s.workHours * 60 - worked)} short)` : ""}` : ""}${a.note ? ` · ${a.note}` : ""}${halfNote()}`;
      return cell(late ? "late" : "present", text, late);
    }
    if (a?.status === "present") { counts.present++; return cell("present", `Present · ${a.note || "marked by HR"}${halfNote()}`); }
    if (holBy.has(day)) { if (day <= todayDay) counts.holidays++; return cell("holiday", `Holiday · ${holBy.get(day)}`); }
    if (weekend(day, s.weekOff)) return cell("weekend", "Weekly off");
    if (left && day > left) return cell("before", AFTER_LEAVING);
    if (day < start) return cell("before", BEFORE_JOINING);
    if (lv) {
      const n = lv.half ? 0.5 : 1;
      if (lv.type === UNPAID) counts.unpaid += n; else counts.leave += n;
      if (!lv.half) return cell("leave", `On leave · ${leaveLabel(lv.type)}`);
      // The other half of a half-day leave was a working half: with no check-in it is half a day absent.
      const missed = day < todayDay && s.checkin && day >= tracked;
      if (missed) counts.absent += 0.5;
      return cell("leave", `Half-day ${leaveLabel(lv.type)}${missed ? " · no check-in for the other half" : ""}`, missed);
    }
    if (day > todayDay) return cell("upcoming", "Upcoming");
    if (day === todayDay) return cell("today", "Today · not checked in yet");
    if (!s.checkin || day < tracked) return cell("before", "No record");
    counts.absent++;
    return cell("absent", asked.has(day) ? "Absent · correction requested" : "Absent · no check-in", true);
  });
  return { cells, counts };
}
export const fmtTime = (d: Date) => { const [h, m] = istClock(d).split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

export async function requestCorrection(me: Me, raw: { day: string; reason: string }) {
  const i = z.object({ day: iso, reason: z.string().trim().min(5, "Say what happened, in a few words.").max(300) }).parse(raw);
  if (i.day >= todayISO()) throw new UserError("Corrections are for past days.");
  if (i.day < addDays(todayISO(), -45)) throw new UserError("Corrections can be requested for the last 45 days.");
  // Days before someone joined are never absent, so there is nothing to correct (and a "present" mark there would be wrong).
  const profile = await db.hrProfile.findUnique({ where: { staffId: me.id }, select: { joinDate: true, createdAt: true } });
  const joined = profile?.joinDate ? isoOf(profile.joinDate) : profile ? todayISO(profile.createdAt) : null;
  if (joined && i.day < joined) throw new UserError(`You joined on ${joined}. Corrections are for days from then on.`);
  if (await db.hrCorrection.findFirst({ where: { staffId: me.id, day: dateOnly(i.day), status: "pending" } })) throw new UserError("You already asked for a correction on this day.");
  await db.hrCorrection.create({ data: { staffId: me.id, day: dateOnly(i.day), reason: i.reason } });
  await notify([...(await holders("attendance")), ...(await partnersOf(me.id))].filter((x) => x !== me.id), `${me.name} asked for an attendance correction on ${i.day}.`, "hrleave");
}
export async function decideCorrection(me: Me, id: string, approve: boolean) {
  need(me, "attendance");
  const c = await db.hrCorrection.findUnique({ where: { id } });
  if (c && me.role === "partner") inScope(me, c.staffId); // an operating partner decides only their own people's requests
  if (!c || c.status !== "pending") throw new UserError("This request was already decided.");
  if (c.staffId === me.id && me.role !== "admin") throw new UserError("Someone else has to decide your own request.");
  const row = await db.hrAttendance.findUnique({ where: { staffId_day: { staffId: c.staffId, day: c.day } } });
  if (approve && row?.inAt && missedOut(row)) {
    // A missed check-out: the person was in, so the day is restored as a full working day, keeping its present/late mark.
    await db.$transaction([
      db.hrCorrection.update({ where: { id }, data: { status: "approved", decidedBy: me.id, decidedAt: new Date() } }),
      db.hrAttendance.update({ where: { id: row.id }, data: { outAt: fullDayOut(row.day, row.inAt, await loadSettings()), note: row.note.replace(MISSED_OUT, "Check-out corrected by HR") } }),
    ]);
    await notify([c.staffId], `Your attendance correction for ${isoOf(c.day)} was approved.`, "attendance");
    await audit(me, "Attendance correction approved", `${isoOf(c.day)} · missed check-out`);
    return;
  }
  await db.$transaction([
    db.hrCorrection.update({ where: { id }, data: { status: approve ? "approved" : "rejected", decidedBy: me.id, decidedAt: new Date() } }),
    ...(approve ? [db.hrAttendance.upsert({ where: { staffId_day: { staffId: c.staffId, day: c.day } }, update: { status: "present", note: "Corrected by HR" }, create: { staffId: c.staffId, day: c.day, status: "present", note: "Corrected by HR" } })] : []),
  ]);
  await notify([c.staffId], `Your attendance correction for ${isoOf(c.day)} was ${approve ? "approved" : "rejected"}.`, "attendance");
  await audit(me, `Attendance correction ${approve ? "approved" : "rejected"}`, isoOf(c.day));
}

/**
 * The signed-in person's working day so far, for their own "My day" card: the P / A mark, check-in and out, every break,
 * idle time in the HRMS tab and the target. The browser ticks the hours live from these times.
 * Codes: P present, L late (present, after the start time), A absent (no check-in on a working day),
 * LV on approved leave, H holiday, WO weekly off.
 */
export async function myDay(me: Me) {
  const day = todayISO(), s = await loadSettings(), now = Date.now();
  const [a, breaks, idle, hol, leave, profile] = await Promise.all([
    db.hrAttendance.findUnique({ where: { staffId_day: { staffId: me.id, day: dateOnly(day) } } }),
    db.hrBreak.findMany({ where: { staffId: me.id, startAt: { gte: new Date(`${day}T00:00:00+05:30`) } }, orderBy: { startAt: "asc" } }),
    db.hrIdle.findMany({ where: { staffId: me.id, day: dateOnly(day) } }),
    db.hrHoliday.findUnique({ where: { day: dateOnly(day) } }),
    approvedLeaveOn(me.id, day),
    db.hrProfile.findUnique({ where: { staffId: me.id }, select: { shiftStart: true } }),
  ]);
  const start = (await lateAfterFor(me.id, day, { shiftStart: profile?.shiftStart, lateAfter: s.lateAfter })).start;
  const off = weekend(day, s.weekOff);
  type Code = "P" | "L" | "A" | "LV" | "H" | "WO";
  const code: Code = a?.inAt ? (a.status === "late" ? "L" : "P") : a?.status === "present" ? "P" : leave && !leave.half ? "LV" : hol ? "H" : off ? "WO" : "A";
  const label = { P: "Present", L: "Present · late", A: istClock(new Date(now)) > start ? "Absent · not checked in" : "Not checked in yet", LV: `On leave · ${leave ? leaveLabel(leave.type) : ""}`, H: `Holiday · ${hol?.name ?? ""}`, WO: "Weekly off" }[code];
  const idleMin = idle.reduce((t, r) => t + (r.endAt ? r.minutes : Math.min(240, Math.max(0, Math.round((now - r.startAt.getTime()) / 60_000)))), 0);
  return {
    day, code, label, start, halfLeave: !!leave?.half,
    inAt: a?.inAt?.toISOString() ?? null, outAt: a?.outAt?.toISOString() ?? null, breakMin: a?.breakMin ?? 0,
    breaks: breaks.map((b) => ({ kind: b.kind, startAt: b.startAt.toISOString(), endAt: b.endAt?.toISOString() ?? null })),
    idleMin, idleNow: idle.some((r) => !r.endAt),
    targetMin: Math.round(s.workHours * 60), lunch: { from: s.lunchFrom, to: s.lunchTo },
  };
}
export type MyDay = Awaited<ReturnType<typeof myDay>>;

/** Everyone's status today, for HR. */
export async function teamToday(me: Me) {
  need(me, "attendance");
  const day = todayISO(), set = await loadSettings();
  const [staff, att, leaves, idle, shots, missed] = await Promise.all([
    db.staffUser.findMany({ where: { kind: "team", role: { not: "partner" }, status: "active", ...(me.role === "partner" ? { id: { in: me.scope ?? [] } } : {}) }, select: { id: true, name: true, empNo: true, hr: { select: { dept: true, role: true } } }, orderBy: { name: "asc" } }),
    db.hrAttendance.findMany({ where: { day: dateOnly(day) } }),
    db.hrLeave.findMany({ where: { status: "approved", fromDay: { lte: dateOnly(day) }, toDay: { gte: dateOnly(day) } } }),
    idleToday(),
    db.hrSelfie.findMany({ where: { day: dateOnly(day) }, select: { id: true, staffId: true, kind: true } }),
    db.hrAttendance.findMany({ where: { day: { gte: dateOnly(day.slice(0, 8) + "01"), lt: dateOnly(day) }, note: { contains: MISSED_OUT } }, select: { staffId: true } }),
  ]);
  // The working day is over once a full day (from the company start time, lunch included) has passed: still in = not checked out.
  const dayOver = istClock(new Date()) >= clockOf(toMin(set.lateAfter) + set.workHours * 60 + Math.max(0, toMin(set.lunchTo) - toMin(set.lunchFrom)));
  const off = weekend(day, set.weekOff) || !!(await db.hrHoliday.findUnique({ where: { day: dateOnly(day) } }));
  return staff.filter((u) => u.hr?.role !== "admin").map((u) => { // the super admin is not on the attendance roll
    const a = att.find((x) => x.staffId === u.id), onLeave = leaves.some((l) => l.staffId === u.id);
    const status = a?.inAt ? (!a.outAt && dayOver ? "Not checked out" : a.status === "late" ? "Late" : "Present") : onLeave ? "On leave" : off ? "Day off" : "Not in yet";
    return { id: u.id, name: u.name, empNo: u.empNo, dept: u.hr?.dept ?? "", inAt: a?.inAt ? fmtTime(a.inAt) : "", outAt: a?.outAt ? fmtTime(a.outAt) : "", status,
      worked: a?.inAt ? hm(workedMin({ inAt: a.inAt, outAt: a.outAt ?? new Date(), breakMin: a.breakMin }, set)) : "", short: !!(a?.inAt && a.outAt && workedMin({ inAt: a.inAt, outAt: a.outAt, breakMin: a.breakMin }, set) < set.workHours * 60),
      idleMin: idle.get(u.id)?.minutes ?? 0, idleNow: idle.get(u.id)?.open ?? false, selfieIn: shots.find((x) => x.staffId === u.id && x.kind === "in")?.id ?? null, selfieOut: shots.find((x) => x.staffId === u.id && x.kind === "out")?.id ?? null, missed: missed.filter((x) => x.staffId === u.id).length };
  });
}

/**
 * Deactivates people whose last working day has passed (an exit recorded in advance). Runs at most every ten
 * minutes from ordinary page loads; `now` forces it (payroll).
 */
/** Marks a day whose check-out was missed. Check-out is compulsory: such a day is half a day's loss of pay until HR approves a correction. */
export const MISSED_OUT = "Missed check-out";
/** A full working day after check-in (work hours + the lunch hour), never past midnight India time: the hours HR restores on a correction. */
function fullDayOut(day: Date, inAt: Date, s: Settings) {
  const span = (s.workHours * 60 + Math.max(0, toMin(s.lunchTo) - toMin(s.lunchFrom))) * 60_000;
  const midnight = new Date(`${addDays(isoOf(day), 1)}T00:00:00+05:30`).getTime() - 60_000;
  return new Date(Math.min(inAt.getTime() + span, midnight));
}
/**
 * Closes past days someone forgot to check out of. Check-out is compulsory, so no hours are credited (check-out is set to
 * the check-in time), the day is noted as a missed check-out (half a day's loss of pay until HR approves a correction) and
 * the employee is told. Returns how many were closed.
 */
export async function closeOpenDays() {
  const open = await db.hrAttendance.findMany({ where: { day: { lt: dateOnly(todayISO()) }, inAt: { not: null }, outAt: null }, take: 500 });
  for (const a of open) {
    await db.$transaction([
      db.hrAttendance.update({ where: { id: a.id }, data: { outAt: a.inAt, note: [a.note, MISSED_OUT].filter(Boolean).join(" · ") } }),
      db.hrBreak.updateMany({ where: { staffId: a.staffId, endAt: null, startAt: { lt: new Date(`${addDays(isoOf(a.day), 1)}T00:00:00+05:30`) } }, data: { endAt: a.inAt } }),
    ]);
    await notify([a.staffId], `You didn’t check out on ${isoOf(a.day)}. It counts as half a day’s loss of pay unless HR approves a correction: open Attendance, tap the day and request one.`, "attendance");
  }
  return open.length;
}
export const missedOut = (a: { note: string } | null | undefined) => !!a?.note.includes(MISSED_OUT);
let exitsCheckedAt = 0;
export async function closeExits(now = false) {
  if (!now && Date.now() - exitsCheckedAt < 600_000) return;
  exitsCheckedAt = Date.now();
  await db.staffUser.updateMany({ where: { kind: "team", status: "active", hr: { exitDate: { lt: dateOnly(todayISO()) } } }, data: { status: "deactivated", tokenVersion: { increment: 1 } } });
  await applyDuePromotions(true); // promotions whose effective date has come change the profile (and the CTC payroll uses)
  await closeOpenDays();
}

// ── Leave
/** The part of a year's leave someone gets: all of it, or from the month they joined when they joined in that year. */
export function yearShare(joinDate: string, year: string) {
  const y = joinDate.slice(0, 4);
  if (!joinDate || y < year) return 1;
  if (y > year) return 0;
  return (13 - Number(joinDate.slice(5, 7))) / 12;
}
export async function leaveBalances(staffId: string, s: Settings, year = todayISO().slice(0, 4)) {
  const [p, rows, carry] = await Promise.all([
    db.hrProfile.findUnique({ where: { staffId }, select: { leaveExtra: true, joinDate: true } }),
    db.hrLeave.findMany({ where: { staffId, status: { in: ["approved", "pending"] }, fromDay: { gte: dateOnly(`${year}-01-01`), lte: dateOnly(`${year}-12-31`) } } }),
    carriedPrivilege(staffId, s, year),
  ]);
  const extra = (p?.leaveExtra ?? {}) as Record<string, number>;
  const share = yearShare(p?.joinDate ? isoOf(p.joinDate) : "", year);
  return LEAVE_TYPES.map((l) => {
    const carried = l.id === "privilege" ? carry : 0;
    const total = Math.round(s.leave[l.id] * share) + (Number(extra[l.id]) || 0) + carried;
    const used = rows.filter((r) => r.type === l.id && r.status === "approved").reduce((a, r) => a + leaveDays(r), 0);
    const pending = rows.filter((r) => r.type === l.id && r.status === "pending").reduce((a, r) => a + leaveDays(r), 0);
    return { id: l.id, label: l.short, total, used, pending, carried, left: Math.max(0, total - used - pending) };
  });
}
/**
 * Unused privilege leave brought into `year` from earlier years, at most `carryForward` days. Worked out year by year
 * from the year of joining (ten years back at most), so what was carried once and not used keeps carrying, up to the cap.
 */
async function carriedPrivilege(staffId: string, s: Settings, year: string) {
  if (!s.carryForward) return 0;
  const p = await db.hrProfile.findUnique({ where: { staffId }, select: { joinDate: true } });
  if (!p?.joinDate) return 0;
  const y = Number(year), from = Math.max(Number(isoOf(p.joinDate).slice(0, 4)), y - 10);
  if (from >= y) return 0;
  const rows = await db.hrLeave.findMany({ where: { staffId, type: "privilege", status: "approved", fromDay: { gte: dateOnly(`${from}-01-01`), lte: dateOnly(`${y - 1}-12-31`) } }, select: { fromDay: true, days: true, half: true } });
  let carry = 0;
  for (let k = from; k < y; k++) {
    const used = rows.filter((r) => isoOf(r.fromDay).startsWith(String(k))).reduce((a, r) => a + leaveDays(r), 0);
    carry = Math.min(s.carryForward, Math.max(0, Math.round(s.leave.privilege * yearShare(isoOf(p.joinDate), String(k))) + carry - used));
  }
  return carry;
}
export async function grantLeave(me: Me, staffId: string, type: string, days: number) {
  need(me, "attendance");
  if (staffId === me.id && me.role !== "admin") throw new UserError("Someone else has to change your own leave balance.");
  const ty = z.enum(LEAVE_IDS).parse(type), n = z.number().int().min(-30).max(30).parse(days);
  const p = await db.hrProfile.findUnique({ where: { staffId } });
  if (!p) throw new UserError("Employee not found.");
  const old = (p.leaveExtra ?? {}) as Record<string, number>;
  // Rebuilt from the known leave types only, so no other key can be written.
  const extra = Object.fromEntries(LEAVE_IDS.map((k) => [k, (Number(old[k]) || 0) + (k === ty ? n : 0)]));
  await db.hrProfile.update({ where: { staffId }, data: { leaveExtra: extra } });
  await notify([staffId], `${n > 0 ? n + " day(s) added to" : -n + " day(s) removed from"} your ${leaveLabel(ty)} balance.`, "leave");
  await audit(me, "Leave balance adjusted", `${staffId} · ${ty} · ${n > 0 ? "+" : ""}${n}`);
}

export async function applyLeave(me: Me, raw: { type: string; from: string; to: string; reason: string; half?: boolean }) {
  const i = z.object({ type: z.enum(APPLY_IDS), from: iso, to: iso, reason: z.string().trim().max(300).default(""), half: z.boolean().default(false) }).parse(raw);
  if (i.to < i.from) throw new UserError("The last day can’t be before the first day.");
  if (i.half && i.to !== i.from) throw new UserError("A half day is for one date. Pick the same first and last day.");
  if (i.from < addDays(todayISO(), -30)) throw new UserError("Leave can be applied up to 30 days back.");
  if (i.to > addDays(i.from, 60)) throw new UserError("Apply for at most 60 days at a time.");
  const hol = new Set((await holidays(i.from, i.to)).map((h) => h.day));
  const s = await loadSettings();
  const days = daysBetween(i.from, i.to).filter((d) => !weekend(d, s.weekOff) && !hol.has(d)).length;
  if (!days) throw new UserError("Those dates are all weekends or holidays.");
  const clash = await db.hrLeave.findFirst({ where: { staffId: me.id, status: { in: ["pending", "approved"] }, fromDay: { lte: dateOnly(i.to) }, toDay: { gte: dateOnly(i.from) } } });
  if (clash) throw new UserError("You already have leave on some of these dates.");
  const need_ = i.half ? 0.5 : days;
  if (i.type !== UNPAID) {
    const bal = (await leaveBalances(me.id, s, i.from.slice(0, 4))).find((b) => b.id === i.type)!;
    if (bal.left < need_) throw new UserError(`You have ${bal.left} ${leaveLabel(i.type)} day${bal.left === 1 ? "" : "s"} left; this request needs ${need_}. You can apply for unpaid leave instead.`);
  }
  await db.hrLeave.create({ data: { staffId: me.id, type: i.type, fromDay: dateOnly(i.from), toDay: dateOnly(i.to), days, half: i.half, reason: i.reason } });
  // HR and the person's reporting manager can decide it.
  const mgr = (await db.hrProfile.findUnique({ where: { staffId: me.id }, select: { managerId: true } }))?.managerId;
  const tell = new Set([...(await holders("attendance")), ...(await partnersOf(me.id)), ...(mgr ? [mgr] : [])]);
  tell.delete(me.id);
  await notify([...tell], `${me.name} applied for ${daysText(need_)} of ${leaveLabel(i.type)}.`, mgr && tell.has(mgr) ? "leave" : "hrleave");
  return need_;
}
export async function cancelLeave(me: Me, id: string) {
  const l = await db.hrLeave.findFirst({ where: { id, staffId: me.id } });
  if (!l) throw new UserError("Leave request not found.");
  if (l.status !== "pending" && !(l.status === "approved" && isoOf(l.fromDay) > todayISO())) throw new UserError("Only pending or upcoming leave can be cancelled.");
  await db.hrLeave.update({ where: { id }, data: { status: "cancelled" } });
}
export async function decideLeave(me: Me, id: string, approve: boolean) {
  const l = await db.hrLeave.findUnique({ where: { id } });
  if (l && me.role === "partner") inScope(me, l.staffId); // an operating partner decides only their own people's leave
  // The person's reporting manager can decide it; so can anyone with Attendance & leave.
  const mine = !!l && (await db.hrProfile.findUnique({ where: { staffId: l.staffId }, select: { managerId: true } }))?.managerId === me.id;
  if (!mine) need(me, "attendance");
  if (!l || l.status !== "pending") throw new UserError("This request was already decided.");
  if (l.staffId === me.id && me.role !== "admin") throw new UserError("Someone else has to approve your own leave.");
  await db.hrLeave.update({ where: { id }, data: { status: approve ? "approved" : "rejected", decidedBy: me.id, decidedAt: new Date() } });
  await notify([l.staffId], `Your ${l.half ? "half-day " : ""}${leaveLabel(l.type)} (${isoOf(l.fromDay)}${l.days > 1 ? " to " + isoOf(l.toDay) : ""}) was ${approve ? "approved" : "rejected"}.`, "leave");
  await audit(me, `Leave ${approve ? "approved" : "rejected"}`, `${l.staffId} · ${l.type} · ${isoOf(l.fromDay)}`);
}
export async function myLeaves(me: Me) {
  const rows = await db.hrLeave.findMany({ where: { staffId: me.id }, orderBy: { createdAt: "desc" }, take: 40 });
  return rows.map((l) => ({ id: l.id, type: l.type, from: isoOf(l.fromDay), to: isoOf(l.toDay), days: leaveDays(l), half: l.half, reason: l.reason, status: l.status, canCancel: l.status === "pending" || (l.status === "approved" && isoOf(l.fromDay) > todayISO()) }));
}
/** Approved leave overlapping the window: who is out. Reasons stay private. */
export async function whosOut(from: string, to: string, viewer?: Pick<Me, "id" | "role">) {
  const all = await db.hrLeave.findMany({ where: { status: "approved", fromDay: { lte: dateOnly(to) }, toDay: { gte: dateOnly(from) } }, orderBy: { fromDay: "asc" } });
  // An ordinary employee sees who is out in their own team and HR; nobody but the super admin sees the super admin's leave.
  const ok = viewer ? new Set(await visibleTo(viewer, [...new Set(all.map((r) => r.staffId))])) : null;
  const rows = ok ? all.filter((r) => ok.has(r.staffId) || r.staffId === viewer!.id) : all;
  const names = new Map((await db.staffUser.findMany({ where: { id: { in: rows.map((r) => r.staffId) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return rows.map((l) => ({ id: l.id, staffId: l.staffId, name: names.get(l.staffId) ?? "", type: l.type, from: isoOf(l.fromDay), to: isoOf(l.toDay), days: leaveDays(l), half: l.half }));
}

const leaveText = (l: { type: string; fromDay: Date; toDay: Date; days: number; half: boolean }) => `${leaveLabel(l.type)} · ${isoOf(l.fromDay)}${l.days > 1 ? " to " + isoOf(l.toDay) : ""} · ${daysText(leaveDays(l))}`;
/** Leave requests from the people who report to me, waiting for a decision. */
export async function teamRequests(me: Me) {
  const reports = await db.hrProfile.findMany({ where: { managerId: me.id, staff: { status: "active" } }, select: { staffId: true, staff: { select: { name: true } } } });
  if (!reports.length) return [];
  const rows = await db.hrLeave.findMany({ where: { status: "pending", staffId: { in: reports.map((r) => r.staffId) } }, orderBy: { createdAt: "asc" } });
  return rows.map((l) => ({ id: l.id, name: reports.find((r) => r.staffId === l.staffId)?.staff.name ?? "", text: leaveText(l), note: l.reason }));
}

/** Everything waiting for HR: leave and attendance corrections. */
export async function pendingApprovals(me: Me) {
  if (!can(me, "attendance")) return [];
  const of = me.role === "partner" ? { staffId: { in: me.scope ?? [] } } : {};
  const [leaves, corr] = await Promise.all([
    db.hrLeave.findMany({ where: { status: "pending", ...of }, orderBy: { createdAt: "asc" } }),
    db.hrCorrection.findMany({ where: { status: "pending", ...of }, orderBy: { createdAt: "asc" } }),
  ]);
  const names = new Map((await db.staffUser.findMany({ where: { id: { in: [...leaves, ...corr].map((r) => r.staffId) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return [
    ...leaves.map((l) => ({ id: l.id, kind: "leave" as const, name: names.get(l.staffId) ?? "", mine: l.staffId === me.id, text: leaveText(l), note: l.reason })),
    ...corr.map((c) => ({ id: c.id, kind: "correction" as const, name: names.get(c.staffId) ?? "", mine: c.staffId === me.id, text: `Attendance correction · ${isoOf(c.day)}`, note: c.reason })),
  ];
}

// ── Reimbursement claims: the employee submits, HR reviews, the super admin gives the final sign-off, payroll pays.
export async function submitClaim(me: Me, form: FormData) {
  const i = z.object({
    type: z.enum(CLAIM_TYPES), amount: z.coerce.number().int("Enter the amount in whole rupees.").min(1, "Enter the amount.").max(1_000_000), note: z.string().trim().max(200).default(""),
  }).parse({ type: form.get("type"), amount: form.get("amount"), note: form.get("note") ?? "" });
  const file = form.get("bill");
  let billKey: string | null = null, billName = "";
  if (file instanceof File && file.size) {
    const ext = ALLOWED[file.type as keyof typeof ALLOWED];
    if (!ext) throw new UserError("Attach the bill as a PDF, JPG or PNG.");
    if (file.size > MAX_BYTES) throw new UserError(`The bill is too large (limit ${MAX_LABEL}).`);
    const bytes = Buffer.from(await file.arrayBuffer());
    if (sniff(bytes) !== file.type) throw new UserError("That bill isn’t really a PDF, JPG or PNG. Attach the original file.");
    billKey = `_hrms/claims/${randomUUID()}.${ext}`;
    billName = file.name.replace(/[^\w.\- ]/g, "").slice(0, 80) || `bill.${ext}`;
    await putObject(billKey, bytes, file.type);
  }
  await db.hrClaim.create({ data: { staffId: me.id, type: i.type, amount: i.amount, note: i.note, billKey, billName } });
  await notify((await holders("attendance")).filter((x) => x !== me.id), `${me.name} submitted a ${i.type} claim for ₹${i.amount.toLocaleString("en-IN")}.`, "hrleave");
}
const claimRow = (c: { id: string; staffId: string; type: string; amount: number; note: string; billKey: string | null; billName: string; status: string; createdAt: Date; paidMonth: string | null }, names: Map<string, string>) =>
  ({ id: c.id, staffId: c.staffId, by: names.get(c.staffId) ?? "", type: c.type, amount: c.amount, note: c.note, hasBill: !!c.billKey, billName: c.billName, status: c.status, at: c.createdAt.toISOString(), paidMonth: c.paidMonth });
export async function claims(where: { staffId?: string; status?: string[] }, take = 60) {
  const rows = await db.hrClaim.findMany({ where: { ...(where.staffId ? { staffId: where.staffId } : {}), ...(where.status ? { status: { in: where.status } } : {}) }, orderBy: { createdAt: "desc" }, take });
  const names = new Map((await db.staffUser.findMany({ where: { id: { in: rows.map((r) => r.staffId) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return rows.map((c) => claimRow(c, names));
}
export async function hrDecideClaim(me: Me, id: string, approve: boolean) {
  need(me, "attendance");
  const c = await db.hrClaim.findUnique({ where: { id } });
  if (!c || c.status !== "pending_hr") throw new UserError("This claim is not waiting for HR.");
  if (c.staffId === me.id && me.role !== "admin") throw new UserError("Someone else has to review your own claim.");
  await db.hrClaim.update({ where: { id }, data: { status: approve ? "pending_admin" : "rejected", hrBy: me.id, decidedAt: approve ? null : new Date() } });
  if (approve) await notify((await db.staffUser.findMany({ where: { role: "super_admin", status: "active" }, select: { id: true } })).map((u) => u.id), `A ${c.type} claim for ₹${c.amount.toLocaleString("en-IN")} needs your final sign-off.`, "saapprovals");
  else await notify([c.staffId], `Your ${c.type} claim for ₹${c.amount.toLocaleString("en-IN")} was rejected by HR.`, "leave");
  await audit(me, `Claim ${approve ? "sent to super admin" : "rejected"}`, `${c.type} · ₹${c.amount}`);
}
export async function adminDecideClaim(me: Me, id: string, approve: boolean) {
  needAdmin(me);
  const c = await db.hrClaim.findUnique({ where: { id } });
  if (!c || c.status !== "pending_admin") throw new UserError("This claim is not waiting for the final sign-off.");
  await db.hrClaim.update({ where: { id }, data: { status: approve ? "approved" : "rejected", adminBy: me.id, decidedAt: new Date() } });
  await notify([c.staffId], approve ? `Your ${c.type} claim for ₹${c.amount.toLocaleString("en-IN")} is approved. It is paid with your next salary.` : `Your ${c.type} claim for ₹${c.amount.toLocaleString("en-IN")} was rejected.`, "leave");
  await audit(me, `Claim ${approve ? "approved" : "rejected"}`, `${c.type} · ₹${c.amount}`);
}
/** The uploaded bill, for its owner, HR reviewers and the super admin. */
export async function claimBill(me: Me, id: string) {
  const c = await db.hrClaim.findUnique({ where: { id } });
  if (!c?.billKey || (c.staffId !== me.id && !can(me, "attendance") && !can(me, "payroll"))) return null;
  const bytes = await getObject(c.billKey);
  if (!bytes) return null;
  const ext = c.billKey.split(".").pop()!;
  const type = (Object.entries(ALLOWED).find(([, e]) => e === ext)?.[0]) ?? "application/octet-stream";
  return { bytes, type, name: c.billName || `bill.${ext}` };
}
