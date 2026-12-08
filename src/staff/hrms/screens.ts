import "server-only";
import { defer } from "@/server/defer";
import { videosFor } from "./video-catalog";
import { myWaAlerts, waAdmin } from "./whatsapp";
import { db } from "@/server/db";
import { addDays, isoOf, todayISO } from "@/lib/dates";
import { can, loadPerms, loadSettings, type Me } from "./auth";
import { usage } from "./ally";
import * as aiHr from "./ai-hr/service";
import { welcomeIfNew } from "./ai-hr/welcome";
import { firstDay } from "./ai-hr/first-day";
import { listEvents, status as gcalStatus } from "./gcal";
import { backupStatus } from "./chat-backup";
import { HOME_OF, MODULES, REGISTERS, SCREENS, canOpen, screensFor } from "./constants";
import { registers, summary, workflows } from "./finance";
import { orgChart, orgHealth, timeline } from "./org";
import { accessGrants, approvalsFor, myDelegations } from "./approvals";
import { myActivity, workforceAdmin } from "./workforce";
import { kpiScreen } from "./kpi";
import { overtimeReport, payrollReadiness, rosterView } from "./shifts";
import { learningAdmin, myLearning } from "./learning";
import { mySurveys, surveysAdmin } from "./surveys";
import { management } from "./mgmt";
import { MONITOR_POLICY } from "./workforce-policy";
import { allAssets, myAssets } from "./assets";
import { selfieIds } from "./monitor";
import { AVATARS, REACTIONS, chatList, chatPeople, myChatProfile, reviewChats, reviewPeople, syncChannels, unreadTotal } from "./chat";
import { salesPulseTick } from "./sales-pulse";
import { LEAD_PLANS, allLeads, salesSummary, teamBoard } from "./leads";
import { sheetStatus } from "./lead-sheet";
import { sentLetters, unreadLetters } from "./letters-server";
import { promotions } from "./promotions";
import { expiringDocs, myDocs } from "./docs";
import { exitsBoard, myExit } from "./exits";
import { cycleBoard, myReviews } from "./appraisals";
import { myTeam, reportCount } from "./team";
import { allPolicies, myPolicies } from "./policies";
import { mailEnabled } from "@/server/mail";
import { myPayslips, payrollFor } from "./pay";
import { auditLog, departments, myProfile, notifications, officialDomain, roster, salaryRevisions } from "./people";
import { isWorkDay, myDay, addMonths, claims, closeExits, holidays, leaveBalances, monthFor, myLeaves, pendingApprovals, teamRequests, teamToday, today, whosOut } from "./time";
import { visibleTo } from "./visibility";
import { backfillSlugs } from "./careers";
import { academy, autoEnrol, ensureAcademy, hasAssignment, isSalesMe, isTrainer, lessonForLearner, myAcademyRow, myTraining, trainerDesk } from "./training/service";
import { allTasks, announcements, candidates, jobs, meetings, myProjects, myTasks, performance, projects, tickets } from "./work";

const ym = () => todayISO().slice(0, 7);
const monthArg = (v: string | undefined) => (v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : ym());
const upcomingHolidays = () => holidays(todayISO(), addDays(todayISO(), 365)).then((h) => h.slice(0, 6));
/** People pickers (tasks, meetings, projects): the super admin is never listed for anyone else, and an ordinary employee sees only their team and HR. */
const people = async (me: Me) => {
  const all = await roster({ viewer: me }), ok = new Set(await visibleTo(me, all.map((p) => p.id)));
  return all.filter((p) => ok.has(p.id) || p.id === me.id).map((p) => ({ id: p.id, name: p.name, empNo: p.empNo, dept: p.dept, role: p.role }));
};

/** The side menu: every screen the person may open, grouped as before (Team Chat included). Training screens show only to the people they concern; My Team only to reporting managers. */
function navFor(me: Me, flags: { learner: boolean; trainer: boolean; manages: boolean }) {
  return screensFor(me.role, me.perms).filter((x) => !x.hidden && (x.id !== "training" || flags.learner) && (x.id !== "trdesk" || flags.trainer) && (x.id !== "myteam" || flags.manages)).map((x) => ({ id: x.id, label: x.label, icon: x.icon, group: x.group ?? "" }));
}

/** What every page needs: who is signed in, their menu, bell and today's attendance. */
export async function shell(me: Me) {
  const partner = me.role === "partner"; // an operating partner: scoped HR workspace, no check-in, academy or chat
  const admin = me.role === "admin" || partner; // the super admin (and an operating partner) has no check-in, camera or idle tracking
  if (!partner) await closeExits().catch(() => {}); // people whose recorded last working day has passed
  if (!partner) await defer(() => aiHr.maybeTick()); // AI HR Assistant: at most once a minute, after the page is sent (free scheduling)
  // The Sales Academy is automatic: the course installs itself, and a sales employee is enrolled on their first page view.
  if (!partner) await ensureAcademy();
  if (!partner && isSalesMe(me) && !(await hasAssignment(me.id))) await autoEnrol([me.id]);
  if (!partner) await welcomeIfNew(me, isSalesMe(me)); // Naina sends a new joiner their first steps, once
  const f1 = admin ? null : await firstDay(me.id).catch(() => null), first = f1?.next ? f1 : null; // the "Your first day" checklist, until every step is done
  const firstNaina = first ? (await aiHr.loadConfig()).enabled : false;
  const [s, notes, att, brk, chatUnread, learner, trainer, manages, prof] = await Promise.all([loadSettings(), notifications(me), today(me), db.hrBreak.findFirst({ where: { staffId: me.id, endAt: null }, orderBy: { startAt: "desc" } }), unreadTotal(me.id), partner ? false : hasAssignment(me.id), partner ? false : isTrainer(me.id), reportCount(me.id), db.hrProfile.findUnique({ where: { staffId: me.id }, select: { shiftStart: true } })]);
  return {
    me: { id: me.id, phone: me.phone, personalEmail: me.personalEmail, name: me.name, first: me.first, empNo: me.empNo, email: me.email, role: me.role, dept: me.dept, designation: me.designation, photo: me.photo, growth: me.staffRole === "sales", console: me.staffRole === "super_admin" || me.staffRole === "care" },
    nav: navFor(me, { learner, trainer, manages: manages > 0 }), more: [] as { id: string; label: string }[],
    first: first ? { ...first, naina: firstNaina } : null,
    home: HOME_OF[me.role], notes, att, onBreak: brk ? { kind: brk.kind, since: brk.startAt.toISOString() } : null, checkin: s.checkin && !admin, selfie: s.selfie && !admin, monitor: s.idleMonitor && !admin ? s.idleMinutes : 0, today: todayISO(), chatUnread, workHours: s.workHours, lunch: { from: s.lunchFrom, to: s.lunchTo }, lateAfter: s.lateAfter, start: prof?.shiftStart || s.lateAfter, needsPhoto: !admin && s.selfie && s.checkin && !att.inAt && (await isWorkDay(me.id)),
  };
}
export type Shell = Awaited<ReturnType<typeof shell>>;

type Q = Record<string, string | undefined>;
export const loaders = {
  home: async (me: Me) => {
    const s = await loadSettings();
    const [tasks, bal, slips, ann, hols, meets, proj] = await Promise.all([
      myTasks(me), leaveBalances(me.id, s), myPayslips(me.id), announcements(5, me), upcomingHolidays(),
      meetings(me, new Date(`${todayISO()}T00:00:00+05:30`), new Date(`${addDays(todayISO(), 1)}T00:00:00+05:30`)), myProjects(me),
    ]);
    return { tasks, bal, slip: slips[0] ?? null, ann, hols, meets, proj, canPost: can(me, "employees"), newLetters: await unreadLetters(me.id), day: await myDay(me), month: me.role === "admin" ? null : (await monthFor(me.id, ym(), s)).counts };
  },
  appraisal: async (me: Me) => myReviews(me),
  approvals: async (me: Me) => {
    const staff = await db.staffUser.findMany({ where: { kind: "team", role: { notIn: ["partner", "super_admin"] }, status: "active", deletedAt: null }, select: { id: true, name: true, empNo: true }, orderBy: { name: "asc" } });
    const seen = new Set(await visibleTo(me, staff.map((s) => s.id)));
    const canCtc = can(me, "payroll") || can(me, "employees");
    return {
      ...(await approvalsFor(me)), delegations: await myDelegations(me),
      people: staff.filter((s) => s.id !== me.id && (canCtc || seen.has(s.id))), canCtc,
      modules: MODULES.filter((m) => !can(me, m.id)).map((m) => ({ id: m.id, label: m.label })), allModules: MODULES.map((m) => ({ id: m.id, label: m.label })),
      grants: me.role === "admin" ? await accessGrants(me) : null,
      ctcNeedsApproval: (await loadSettings()).ctcNeedsApproval,
    };
  },
  myactivity: async (me: Me, q: Q = {}) => ({ ...(await myActivity(me, /^\d{4}-\d{2}-\d{2}$/.test(q.day ?? "") ? q.day! : todayISO())), policy: MONITOR_POLICY }),
  workforce: async (me: Me, q: Q = {}) => {
    const staff = await db.staffUser.findMany({ where: { kind: "team", role: { notIn: ["partner", "super_admin"] }, status: "active", deletedAt: null, ...(me.role === "partner" ? { id: { in: me.scope ?? [] } } : {}) }, select: { id: true, name: true, empNo: true }, orderBy: { name: "asc" } });
    return { ...(await workforceAdmin(me, /^\d{4}-\d{2}-\d{2}$/.test(q.day ?? "") ? q.day! : todayISO())), people: staff };
  },
  mgmt: async (me: Me) => management(me),
  learning: async (me: Me) => {
    const hr = can(me, "employees"), partner = me.role === "partner"; // a partner sees their own people's course progress, never the lessons or quiz answers
    const staff = hr ? await db.staffUser.findMany({ where: { kind: "team", role: { notIn: ["partner", "super_admin"] }, status: "active", deletedAt: null, ...(partner ? { id: { in: me.scope ?? [] } } : {}) }, select: { id: true, name: true, empNo: true }, orderBy: { name: "asc" } }) : [];
    return { mine: me.role === "admin" || partner ? [] : await myLearning(me), sales: me.role === "admin" || partner ? null : await myAcademyRow(me), admin: hr ? await learningAdmin(me) : null, people: staff };
  },
  engage: async (me: Me) => ({ mine: me.role === "admin" ? [] : await mySurveys(me), admin: can(me, "employees") ? await surveysAdmin(me) : null }),
  hrshifts: async (me: Me, q: Q = {}) => {
    const month = /^\d{4}-\d{2}$/.test(q.m ?? "") ? q.m! : todayISO().slice(0, 7);
    return { ...(await rosterView(me, /^\d{4}-\d{2}-\d{2}$/.test(q.day ?? "") ? q.day! : todayISO())), month, overtime: await overtimeReport(me, month), readiness: can(me, "payroll") ? await payrollReadiness(me, month) : null };
  },
  kpis: async (me: Me, q: Q = {}) => kpiScreen(me, /^\d{4}-\d{2}-\d{2}$/.test(q.day ?? "") ? q.day! : todayISO()),
  orgchart: async (me: Me) => ({ chart: await orgChart(me), health: can(me, "employees") && me.role !== "partner" ? await orgHealth(me) : null, history: await timeline(me, me.id), hr: can(me, "employees") }),
  hrappraisals: async (me: Me, q: Q) => cycleBoard(me, q.c),
  myteam: async (me: Me) => myTeam(me),
  myprojects: async (me: Me) => ({ projects: await myProjects(me) }),
  assets: async (me: Me) => ({ mine: await myAssets(me), all: can(me, "employees") ? await allAssets(me) : null, people: can(me, "employees") ? await people(me) : [] }),
  mytasks: async (me: Me) => ({ tasks: await myTasks(me), projects: await myProjects(me) }),
  calendar: async (me: Me, q: Q) => {
    const month = monthArg(q.m), first = month + "-01", last = addDays(addMonths(month, 1) + "-01", -1);
    const [hols, out, meets, all, g] = await Promise.all([
      holidays(first, last), whosOut(first, last, me),
      meetings(me, new Date(`${first}T00:00:00+05:30`), new Date(`${addDays(last, 1)}T00:00:00+05:30`)), people(me), gcalStatus(me.id),
    ]);
    const upcoming = await meetings(me, new Date(Date.now() - 2 * 3600_000), new Date(Date.now() + 60 * 86400_000));
    // Google events for the month. A Google problem shows as a message; it never breaks the page.
    let gEvents: Awaited<ReturnType<typeof listEvents>> = [], gError = "";
    if (g.connected) {
      try { gEvents = await listEvents(me, new Date(`${first}T00:00:00+05:30`).toISOString(), new Date(`${addDays(last, 1)}T00:00:00+05:30`).toISOString()); }
      catch (e) { gError = e instanceof Error ? e.message : "Couldn’t read Google Calendar."; }
    }
    const notice = q.google === "connected" ? "Google Calendar connected." : q.google === "denied" ? "Google Calendar wasn’t connected: access was not allowed." : q.google === "off" ? "Google Calendar isn’t set up on this server yet. Ask the super admin." : q.google === "failed" ? (q.why ?? "Couldn’t connect Google Calendar.").slice(0, 200) : q.google === "error" ? "Couldn’t connect Google Calendar. Try again." : "";
    return { month, hols, out, meets, upcoming, people: all, weekOff: (await loadSettings()).weekOff, canHolidays: can(me, "attendance"), nextHols: await upcomingHolidays(), google: { ...g, events: gEvents, error: gError, notice } };
  },
  attendance: async (me: Me, q: Q) => {
    const s = await loadSettings(), month = monthArg(q.m);
    const first = month + "-01", last = addDays(addMonths(month, 1) + "-01", -1);
    return { ...(await monthFor(me.id, month, s)), isCurrent: month === ym(), prev: addMonths(month, -1), next: addMonths(month, 1), lateAfter: s.lateAfter, checkin: s.checkin && me.role !== "admin", selfie: s.selfie && me.role !== "admin", monitor: s.idleMonitor && me.role !== "admin" ? s.idleMinutes : 0, selfies: await selfieIds(me.id, first, last), day: await myDay(me) };
  },
  leave: async (me: Me) => {
    const s = await loadSettings();
    const [bal, mine, out, myClaims, team] = await Promise.all([leaveBalances(me.id, s), myLeaves(me), whosOut(todayISO(), addDays(todayISO(), 14)), claims({ staffId: me.id }), teamRequests(me)]);
    return { bal, mine, out, claims: myClaims, team };
  },
  payslips: async (me: Me) => ({ slips: await myPayslips(me.id) }),
  jobs: async () => ({ jobs: await jobs(true) }),
  chat: async (me: Me, q: Q) => {
    const partner = me.role === "partner"; // an operating partner chats with their own people only: no company channels, sales pulse or Naina
    if (!partner) { await syncChannels(); await salesPulseTick(); }
    const [chats, people, mine, g, backup, naina] = await Promise.all([chatList(me), chatPeople(me), myChatProfile(me), gcalStatus(me.id), backupStatus(me.id), partner ? null : aiHr.nainaInfo(me).catch(() => null)]);
    const notice = q.backup === "connected" ? "Google Drive connected. Your first backup is running now, and from here on your chats back up by themselves every day." : q.backup === "denied" ? "Google Drive wasn’t connected: access was not allowed." : q.backup === "off" ? "Google isn’t set up on this server yet. Ask the super admin." : q.backup === "failed" ? (q.why ?? "Couldn’t connect Google Drive.").slice(0, 200) : q.backup === "error" ? "Couldn’t connect Google Drive. Try again." : "";
    return { chats, people, me: mine, open: q.c ?? "", google: g.connected, backup: { ...backup, notice }, isAdmin: me.role === "admin", reactions: [...REACTIONS], avatars: [...AVATARS], naina };
  },
  chatreview: async (me: Me, q: Q) => ({ people: await reviewPeople(me), pick: q.p ?? "", chats: q.p ? await reviewChats(me, q.p).catch(() => []) : [] }),
  policies: async (me: Me) => ({ policies: await myPolicies(me) }),
  hrvideos: async (me: Me) => ({ videos: videosFor(me.role, me.perms) }),
  hrpolicies: async (me: Me) => ({ policies: await allPolicies(me) }),
  support: async (me: Me) => ({ tickets: await tickets(me), canResolve: can(me, "employees") }),
  training: async (me: Me, q: Q) => ({ t: await myTraining(me), tab: q.tab ?? "overview", lesson: q.lesson ? await lessonForLearner(me, q.lesson).catch(() => null) : null }),
  trdesk: async (me: Me) => trainerDesk(me),
  academy: async (me: Me) => academy(me),
  profile: async (me: Me) => ({ p: await myProfile(me), letters: await sentLetters(me), docs: await myDocs(me.id), exit: await myExit(me), wa: await myWaAlerts(me) }),

  slhome: async (me: Me) => ({ ...(await salesSummary(me)), day: await myDay(me), month: (await monthFor(me.id, ym(), await loadSettings())).counts }),
  slboard: async (me: Me) => salesSummary(me),
  slleads: async (me: Me) => salesSummary(me),

  hrhome: async (me: Me) => dashboard(me),
  sahome: async (me: Me) => dashboard(me),
  perf: async (me: Me, q: Q) => ({ ...(await performance(me, q.p === "week" || q.p === "month" ? q.p : "today")), people: await people(me) }),
  assigntasks: async (me: Me) => ({ tasks: await allTasks(me), people: await people(me), projects: (await projects(me)).map((p) => ({ id: p.id, name: p.name })) }),
  assignprojects: async (me: Me) => ({ projects: await projects(me), people: await people(me) }),
  hrleads: async (me: Me) => ({ leads: await allLeads(me), team: await teamBoard(undefined, me.role === "partner" ? me.scope ?? [] : undefined), plans: LEAD_PLANS, sheet: me.role === "partner" ? { ...(await sheetStatus(me)), url: "", auto: false, assign: false } : await sheetStatus(me) }),
  hremployees: async (me: Me) => ({ people: await roster({ includeInactive: true, viewer: me }), depts: await departments(), isAdmin: me.role === "admin", meId: me.id, mail: mailEnabled(), revisions: me.role === "partner" ? [] : await salaryRevisions(), promotions: me.role === "partner" ? [] : await promotions() }),
  hrnewemp: async (me: Me) => ({ depts: await departments(), managers: await people(me), isAdmin: me.role === "admin", domain: officialDomain(), mail: mailEnabled() }),
  departments: async (me: Me) => {
    const [depts, staff] = await Promise.all([departments(), roster({ viewer: me })]);
    return { depts: depts.map((d) => ({ ...d, count: staff.filter((p) => p.dept === d.name).length, head: staff.find((p) => p.id === d.headId)?.name ?? "" })), people: staff.map((p) => ({ id: p.id, name: p.name })) };
  },
  recruit: async (me: Me) => { const own = me.role === "partner"; if (!own) await backfillSlugs(); return { partner: own, jobs: own ? [] : await jobs(), cands: await candidates(me), depts: await departments(), site: (process.env.APP_URL ?? "").replace(/\/+$/, "") }; },
  hrattendance: async (me: Me) => ({ rows: await teamToday(me) }),
  hrleave: async (me: Me) => {
    const s = await loadSettings();
    const [pending, out, hrClaims, hols, staff] = await Promise.all([pendingApprovals(me), whosOut(todayISO(), addDays(todayISO(), 14), me), me.role === "partner" ? [] : claims({ status: ["pending_hr"] }), holidays(todayISO().slice(0, 4) + "-01-01", `${Number(todayISO().slice(0, 4)) + 1}-12-31`), people(me)]);
    return { pending, out, claims: hrClaims.map((c) => ({ ...c, mine: c.staffId === me.id })), hols, people: staff, year: Number(todayISO().slice(0, 4)), policy: s.leave };
  },
  credentials: async (me: Me) => ({ people: await roster({ viewer: me }) }),
  onboarding: async (me: Me) => {
    const cutoff = addDays(todayISO(), -45);
    return { joiners: (await roster({ viewer: me })).filter((p) => (p.joinDate && p.joinDate >= cutoff) || p.onboarding.some((x) => !x) && !!p.joinDate && p.joinDate >= addDays(todayISO(), -120)) };
  },
  hrexits: async (me: Me) => exitsBoard(me),
  payroll: async (me: Me, q: Q) => { const month = monthArg(q.m); return { run: await payrollFor(me, month), prev: addMonths(month, -1), next: addMonths(month, 1) }; },
  reports: async (me: Me) => reports(me),
  allyusage: async (me: Me) => usage(me),
  aihr: async (me: Me, q: Q = {}) => {
    const tab = ["overview", "calls", "escalations", "knowledge", "scenarios", "playground", "status", "settings"].includes(q.tab ?? "") ? q.tab! : "overview";
    const reason = (["late", "absent", "missing_checkout", "overtime", "manual", "offline", "work_update", "standup", "task_followup"] as const).find((r) => r === q.reason) ?? "";
    const staff = tab === "overview" || tab === "calls" ? await db.staffUser.findMany({ where: { kind: "team", role: { notIn: ["partner", "super_admin"] }, status: "active", deletedAt: null }, select: { id: true, name: true, empNo: true }, orderBy: { name: "asc" } }) : [];
    return {
      tab, reason, admin: me.role === "admin", hr: can(me, "employees"), people: staff,
      overview: tab === "overview" ? await aiHr.overview(me) : null,
      calls: tab === "calls" || tab === "overview" ? await aiHr.listCalls(me, { reason, status: q.status ?? "", days: Number(q.days) || 30 }) : null,
      actions: tab === "escalations" ? await aiHr.actionsBoard(me, q.all === "1" ? "all" : "open") : null,
      unclear: tab === "escalations" ? await aiHr.unclearAnswers(me) : null,
      knowledge: tab === "knowledge" && can(me, "employees") ? await aiHr.knowledgeAdmin(me, (q.q ?? "").slice(0, 80)) : null,
      scenarios: tab === "scenarios" ? await aiHr.scenarioAdmin(me) : null,
      vocabulary: tab === "scenarios" ? await aiHr.vocabularyAdmin(me) : null,
      status: tab === "status" || tab === "settings" ? await aiHr.modelStatus(me) : null,
    };
  },
  aicall: async (me: Me) => aiHr.myCalls(me),

  finhome: async (me: Me) => ({ sum: await summary(me) }),
  fin_reports: async (me: Me) => ({ sum: await summary(me) }),
  fin_gst: async (me: Me) => ({ sum: await summary(me) }),
  fin_salescrm: async (me: Me) => ({ regs: await registers(me, "fin_salescrm") }),
  fin_mktgcrm: async (me: Me) => ({ regs: await registers(me, "fin_mktgcrm") }),
  fin_workflows: async (me: Me) => ({ wf: await workflows(me) }),
  fin_contacts: async (me: Me) => ({ regs: await registers(me, "fin_contacts") }),
  fin_sales: async (me: Me) => ({ regs: await registers(me, "fin_sales") }),
  fin_purchases: async (me: Me) => ({ regs: await registers(me, "fin_purchases") }),
  fin_accounting: async (me: Me) => ({ regs: await registers(me, "fin_accounting") }),
  fin_products: async (me: Me) => ({ regs: await registers(me, "fin_products") }),
  fin_banking: async (me: Me) => ({ regs: await registers(me, "fin_banking") }),

  saapprovals: async () => ({ waiting: await claims({ status: ["pending_admin"] }), settled: await claims({ status: ["approved", "rejected"] }, 15) }),
  saperms: async () => ({ perms: await loadPerms() }),
  auditlogs: async (me: Me) => ({ rows: await auditLog(me) }),
  settings: async (me: Me) => ({ s: await loadSettings(), wa: await waAdmin(me) }),
} satisfies Record<string, (me: Me, q: Q) => Promise<unknown>>;
export type ScreenId = keyof typeof loaders;
export type Data<K extends ScreenId> = Awaited<ReturnType<(typeof loaders)[K]>>;

async function dashboard(me: Me) {
  const today_ = todayISO();
  const partner = me.role === "partner"; // company-wide counts (jobs, claims, announcements, documents) are Medoro's, not the partner's
  const [staff, pending, out, openJobs, ann, hrClaims, adminClaims] = await Promise.all([
    roster({ viewer: me }), pendingApprovals(me), whosOut(today_, today_, me), partner ? 0 : db.hrJob.count({ where: { status: "active" } }), partner ? [] : announcements(5, me),
    !partner && can(me, "attendance") ? db.hrClaim.count({ where: { status: "pending_hr" } }) : 0, me.role === "admin" ? db.hrClaim.count({ where: { status: "pending_admin" } }) : 0,
  ]);
  const soon = addDays(today_, 7);
  return {
    staff, pending, onLeave: out.length, openJobs, ann, claimsWaiting: hrClaims + adminClaims, canPost: can(me, "employees") || me.role === "admin",
    joining: staff.filter((p) => p.joinDate && p.joinDate >= today_ && p.joinDate <= soon), depts: new Set(staff.map((p) => p.dept).filter(Boolean)).size,
    canApprove: can(me, "attendance"), expiring: partner ? [] : await expiringDocs(me),
  };
}

async function reports(me: Me) {
  const s = await loadSettings(), month = ym(), first = month + "-01";
  const [staff, slips, leaves, att] = await Promise.all([
    roster({ viewer: me }), me.role === "partner" ? [] : db.hrPayslip.findMany({ orderBy: { month: "desc" }, take: 2000 }), // no payslips or payroll for an operating partner
    db.hrLeave.findMany({ where: { status: "approved", fromDay: { gte: new Date(first.slice(0, 4) + "-01-01T00:00:00Z") }, ...(me.role === "partner" ? { staffId: { in: me.scope ?? [] } } : {}) } }),
    db.hrAttendance.findMany({ where: { day: { gte: new Date(first + "T00:00:00Z") }, ...(me.role === "partner" ? { staffId: { in: me.scope ?? [] } } : {}) } }),
  ]);
  const byDept = [...new Set(staff.map((p) => p.dept || "No department"))].sort().map((d) => ({ dept: d, count: staff.filter((p) => (p.dept || "No department") === d).length }));
  const months = [...new Set(slips.map((p) => p.month))].slice(0, 6).map((m) => ({ month: m, net: slips.filter((p) => p.month === m).reduce((a, p) => a + p.net, 0), gross: slips.filter((p) => p.month === m).reduce((a, p) => a + p.gross, 0), count: slips.filter((p) => p.month === m).length }));
  const perPerson = staff.map((p) => ({
    id: p.id, name: p.name, empNo: p.empNo, dept: p.dept, designation: p.designation, joinDate: p.joinDate ?? "", status: p.status,
    present: att.filter((a) => a.staffId === p.id && a.inAt).length, late: att.filter((a) => a.staffId === p.id && a.status === "late").length,
    leaveDays: leaves.filter((l) => l.staffId === p.id).reduce((a, l) => a + (l.half ? 0.5 : l.days), 0), lastIn: att.filter((a) => a.staffId === p.id && a.inAt).map((a) => isoOf(a.day)).sort().pop() ?? "",
  }));
  return { headcount: staff.length, byDept, months, perPerson, month, policy: s.leave, canPayroll: can(me, "payroll") };
}

/** The screen to show for a path segment: the asked one if this person may open it, else their dashboard. */
export function resolveScreen(me: Me, asked: string | undefined): ScreenId {
  const def = SCREENS.find((x) => x.id === asked);
  if (def && canOpen(me.role, me.perms, def) && def.id in loaders) return def.id as ScreenId;
  return HOME_OF[me.role] as ScreenId;
}
export const hasRegisters = (id: string) => id in REGISTERS;
