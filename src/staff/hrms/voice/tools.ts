import "server-only";
import { db } from "@/server/db";
import { UserError } from "@/server/action";
import { addDays, todayISO } from "@/lib/dates";
import { audit, loadSettings, type Me } from "../auth";
import { leaveLabel } from "../constants";
import { myPayslips } from "../pay";
import { applyLeave, cancelLeave, holidays, leaveBalances, monthFor, myLeaves, requestCorrection } from "../time";
import { myTasks, raiseTicket } from "../work";
import { passages, search, type Passage } from "../ally-knowledge";
import { resultsFor } from "../kpi";
import { myLearning } from "../learning";
import { shiftOn } from "../shifts";
import { resolveSymbolicDate, spokenDay } from "./dates";
import { TOOLS, VoiceToolError, validateCall } from "./schema";

// The voice assistant's tools, run as the SIGNED-IN employee (`me` comes from the session cookie, never from the request).
// Each returns only the fields declared in voice-engine/schema/tools.json, as short values ready to be spoken. Every tool is a
// thin call to the HRMS function the screens already use, so permissions, validation and notifications are the HRMS's own.
// A tool that changes data (apply/cancel leave, attendance correction, ticket) is audited; the AI service only calls it after the
// employee said yes to a confirmation question.

type Out = Record<string, string | number>;
const REASONS: Record<string, string> = { fever: "Not feeling well", family: "Family matter", personal: "Personal work", travel: "Travel" };
const TOPIC_QUERY: Record<string, string> = {
  notice_period: "notice period", work_from_home: "work from home", reimbursement: "reimbursement claims", leave_policy: "leave policy", late_policy: "late coming",
  overtime: "overtime", probation: "probation", holidays: "holidays", onboarding: "joining documents onboarding",
};
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const hhmm = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(11, 16) : "");
const need = <T,>(v: T | undefined | null, msg: string): T => { if (v === undefined || v === null) throw new UserError(msg); return v; };

export async function runVoiceTool(me: Me, rawName: unknown, rawArgs: unknown): Promise<Out> {
  const { name, args } = validateCall(rawName, rawArgs);
  const today = todayISO();
  const s = await loadSettings();
  const day = (sym: unknown, past = false) => need(resolveSymbolicDate(String(sym), today, past), "I couldn’t work out that date.");

  switch (name) {
    case "get_leave_balance": {
      const b = await leaveBalances(me.id, s);
      const left = (id: string) => b.find((x) => x.id === id)?.left ?? 0;
      return { casual_left: left("casual"), sick_left: left("sick"), privilege_left: left("privilege"), comp_left: left("comp"), pending_days: b.reduce((a, x) => a + x.pending, 0) };
    }
    case "get_leave_status": {
      const rows = await myLeaves(me);
      const r = args.which === "pending" ? rows.find((x) => x.status === "pending") : args.which === "upcoming" ? rows.find((x) => x.status === "approved" && x.from > today) : rows[0];
      const l = need(r, "No such leave request.");
      return { status: l.status === "approved" ? "approved" : l.status === "pending" ? "waiting for approval" : l.status, leave_type_label: leaveLabel(l.type), from_day: spokenDay(l.from), to_day: spokenDay(l.to), days: l.days };
    }
    case "apply_leave": {
      const from = day(args.from_day), to = args.to_day ? day(args.to_day) : from;
      const reason = typeof args.reason === "string" ? REASONS[args.reason] ?? args.reason : "";
      const days = await applyLeave(me, { type: String(args.leave_type), from, to: to < from ? from : to, reason, half: args.half_day === true });
      await audit(me, "Leave applied by voice", `${args.leave_type} ${from}..${to}`);
      return { days_applied: days };
    }
    case "cancel_leave": {
      const rows = (await myLeaves(me)).filter((x) => x.canCancel);
      const l = need(args.which === "pending" ? rows.find((x) => x.status === "pending") : args.which === "upcoming" ? rows.find((x) => x.status === "approved") : rows[0], "No leave to cancel.");
      await cancelLeave(me, l.id);
      await audit(me, "Leave cancelled by voice", l.id);
      return { cancelled: "yes" };
    }
    case "get_my_attendance": {
      if (args.period === "this_month" || args.period === "last_month") {
        const ym = args.period === "this_month" ? today.slice(0, 7) : addDays(today.slice(0, 7) + "-01", -1).slice(0, 7);
        const c = (await monthFor(me.id, ym, s)).counts;
        return { day_status: "", check_in: "", check_out: "", present_days: c.present, late_days: c.late, absent_days: c.absent, leave_days: c.leave };
      }
      const d = args.period === "today" ? today : args.period === "yesterday" ? addDays(today, -1) : day(args.date, true);
      const cell = need((await monthFor(me.id, d.slice(0, 7), s)).cells.find((x) => x.day === d), "No record for that day.");
      return { day_status: cell.kind === "late" ? "late" : cell.kind, check_in: hhmm(cell.inAt) || "not recorded", check_out: hhmm(cell.outAt) || "not recorded", present_days: 0, late_days: 0, absent_days: 0, leave_days: 0 };
    }
    case "request_attendance_correction": {
      const d = day(args.date, true);
      await requestCorrection(me, { day: d, reason: REASONS[String(args.reason)] ?? String(args.reason) });
      await audit(me, "Attendance correction asked by voice", d);
      return { request_status: "waiting for HR" };
    }
    case "get_payslip": {
      const slips = await myPayslips(me.id);
      let ym = today.slice(0, 7);
      if (args.month === "last_month") ym = addDays(ym + "-01", -1).slice(0, 7);
      if (args.month === "named") {
        const i = MONTHS.findIndex((m) => m.toLowerCase() === String(args.month_name ?? "").toLowerCase());
        if (i < 0) throw new UserError("Which month?");
        const y = Number(today.slice(0, 4));
        ym = `${i + 1 > Number(today.slice(5, 7)) ? y - 1 : y}-${String(i + 1).padStart(2, "0")}`;
      }
      const p = need(slips.find((x) => x.month === ym), "No payslip for that month yet.");
      return { month_label: p.label, net_pay: p.net, paid_on: p.paidOn ? spokenDay(p.paidOn) : "not paid yet", payslip_status: p.paidOn ? "paid" : "processed" };
    }
    case "get_my_tasks": {
      const open = (await myTasks(me)).filter((t) => !t.done);
      const overdue = open.filter((t) => t.overdue);
      const list = args.filter === "overdue" ? overdue : open;
      const top = list[0];
      return { open_count: open.length, overdue_count: overdue.length, top_task_title: top?.title ?? "none", top_task_due: top?.due ? spokenDay(top.due) : "no due date" };
    }
    case "get_holidays": {
      const all = await holidays(today, `${Number(today.slice(0, 4)) + 1}-12-31`);
      const next = all[0];
      const inMonth = all.filter((h) => h.day.slice(0, 7) === today.slice(0, 7)).length;
      return { next_holiday_name: next?.name ?? "none listed", next_holiday_date: next ? spokenDay(next.day) : "", holiday_count: inMonth };
    }
    case "get_shift": {
      const d = args.day === "tomorrow" ? addDays(today, 1) : today;
      const sh = need(await shiftOn(me.id, d), "No shift is assigned for that day.");
      return { shift_name: sh.name, shift_start: sh.start, shift_end: sh.end };
    }
    case "search_policy": {
      const rows = await db.hrPolicy.findMany({ where: { archivedAt: null }, select: { title: true, category: true, body: true } });
      const hits = search(TOPIC_QUERY[String(args.topic)] ?? String(args.topic), rows.flatMap(passages) as Passage[]);
      const h = need(hits[0], "I couldn’t find that in the company policies.");
      const text = h.text.replace(/\s+/g, " ").trim();
      return { policy_answer: text.length > 260 ? text.slice(0, 257).trimEnd() + "…" : text, policy_source: h.policy };
    }
    case "raise_ticket": {
      const code = await raiseTicket(me, { category: String(args.category), subject: String(args.subject), body: String(args.body) });
      await audit(me, "Ticket raised by voice", code);
      return { ticket_code: code };
    }
    case "get_my_kpis": {
      const r = await resultsFor(me.id, today);
      need(r.items.length ? r : null, "No KPIs apply to you.");
      return { kpi_total: r.total ?? "none yet", kpi_count: r.items.length };
    }
    case "get_my_profile": {
      // Work basics only: role, department, manager's first name, time with the company, today's shift and check-in, a birthday or anniversary today.
      // Never salary, medical, ID documents or other people's data. The assistant loads this once when a call starts.
      const p = await db.hrProfile.findUnique({ where: { staffId: me.id }, select: { managerId: true, joinDate: true, dob: true } });
      const mgr = p?.managerId ? await db.staffUser.findUnique({ where: { id: p.managerId }, select: { name: true } }) : null;
      const sh = await shiftOn(me.id, today);
      const cell = (await monthFor(me.id, today.slice(0, 7), s)).cells.find((x) => x.day === today);
      const md = today.slice(5), join = p?.joinDate?.toISOString().slice(0, 10) ?? "", dob = p?.dob?.toISOString().slice(5, 10) ?? "";
      const years = join ? Math.max(0, Math.floor((Date.parse(today) - Date.parse(join)) / (365.25 * 86_400_000))) : 0;
      const off = cell && ["leave", "holiday", "weekend"].includes(cell.kind) ? (cell.kind === "weekend" ? "weekly_off" : cell.kind === "leave" ? "on_leave" : "holiday") : "";
      const status = cell?.inAt ? "checked_in" : off || (sh ? "not_checked_in" : "no_shift");
      const special = dob && dob === md ? "birthday" : join && join.slice(5) === md && years >= 1 ? "work_anniversary" : "";
      return { designation: me.designation || "", department: me.dept || "", manager_first_name: (mgr?.name ?? "").trim().split(/\s+/)[0] ?? "", years_with_company: years, shift_start: sh?.start ?? "", shift_end: sh?.end ?? "", today_status: status, special_day: special, anniversary_years: special === "work_anniversary" ? years : 0 };
    }
    case "get_my_courses": {
      const c = (await myLearning(me)).filter((x) => !x.completedAt);
      return { pending_courses: c.length, next_course_title: c[0]?.title ?? "none", next_course_due: c[0]?.dueOn ?? "no due date" };
    }
  }
  throw new VoiceToolError("Unknown tool.");
}

export const isConsequential = (name: string) => !!TOOLS[name]?.consequential;
