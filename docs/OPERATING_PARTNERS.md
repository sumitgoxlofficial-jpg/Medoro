# Operating partners

An **operating partner** is an outside organisation (the first is Ecobyte Infosystems, agreement `MEDORO/ECOBYTE/2026/001`) that
recruits, trains and supervises Medoro sales employees at its own premises and earns a percentage of their collected eligible
net sales revenue. Medoro stays the employer: the partner never sees pay, bank or KYC data and cannot hire, fire or change salaries.

Partners sign in at **`/operating-partner/login`** with a partner ID (`OP-001`) or email and a password. They have their own
cookie (`medoro_op`, path `/operating-partner`) and their own session table, so a partner session opens nothing in the staff
console or the HRMS.

## Medoro side (super admin): Staff console → Operating partners

| Tab | What you do |
|---|---|
| Partners & teams | Create a partner (shows the temporary password **once**), edit agreement terms (incentive %, TDS %, notice), reset password, suspend/reactivate, assign or release employees, set each employee's monthly target |
| Incentive statements | Prepare the month's statement, enter refunds / chargebacks / unpaid amounts per employee, issue it, verify it, mark it paid |
| Issues & coaching | Read training/coaching records, reply to escalations |
| Candidates | Approve (creates an HRMS recruitment record at the interview stage) or reject recommended candidates |

Only active `sales` / `employee` team members can be assigned, and one employee belongs to one partner at a time.

## Partner side

Dashboard · My team (limited profile, today's attendance, sales vs target) · Attendance (month grid) · Sales targets (acknowledge
Medoro's targets) · Reports (daily / weekly / monthly figures from the HRMS and CRM, plus remarks, submitted to Medoro) ·
Recruitment (recommend candidates; Medoro decides) · Coaching & issues (training, coaching, improvement plans, escalations) ·
Incentive statements (accept or raise a discrepancy, record the invoice) · Agreement summary · Account (password).

## Incentive statement (agreement §9, Annexure B)

1. After month-end Medoro prepares the draft from `ConversionRecord` (what customers paid, GST included). GST (18%) is taken out.
2. Medoro enters refunds, chargebacks and unpaid amounts per employee (`refundPaise`, the revenue portion).
3. Eligible net sales revenue = Σ (sales before GST − refunds), floored at 0 for the team. Incentive = eligible × `incentivePct`
   (default 5%), TDS = incentive × `tdsPct` (default 2%).
4. `draft → issued → reviewed | disputed → approved → invoiced → paid`. A disputed statement is fixed and issued again.
5. Deadlines (Mon–Fri, `HrHoliday` days skipped): prepared within 7 working days after month-end, partner has 5 working days to
   raise a discrepancy, payment is due 10 working days after the later of verification and the invoice date.

The maths and deadlines live in `src/oppartner/calc.ts` (tested against the agreement's own examples).

## Code map

* `prisma/schema.prisma` · `OpPartner*` models; migration `20270121000000_operating_partners` (row level security on).
* `src/oppartner/auth.ts` sign-in, session, password · `service.ts` data and Medoro-side actions · `calc.ts` incentive maths.
* `src/app/operating-partner/` partner portal · `src/app/staff/(console)/oppartners/` Medoro admin screen.

## Scoped HR workspace (the partner's HRMS)

The same sign-in also opens Medoro's HRMS (`/staff/hrms`, link "HR workspace" in the portal) as a scoped **Operating Partner**
HR role, for the partner's own assigned employees only.

- **Identity.** Each partner has one hidden `StaffUser` (`kind: "oppartner"`, empNo = partner code) created/synced by
  `src/oppartner/identity.ts`. Every Medoro directory reads `kind: "team"`, so it never shows up for Medoro staff. Password and
  status mirror the partner account; suspending/ending the partner or resetting the password signs the HR workspace out.
- **Scope.** `Me.scope` = the partner's active `OpPartnerEmployee` ids. `roster`, `visibleTo`/`teamIds`, attendance, approvals,
  tasks, projects, performance and reports all filter to it. Other Medoro employees can't be seen, messaged or managed; chat,
  AI HR and Naina are off. Pay, tax, bank, Aadhaar/PAN, payslips and claims are never loaded (the roster is redacted).
- **Default-deny.** Screens need `partner: true` (`constants.ts`); server actions need `hrRun(..., { partner: true })` and an
  `inScope()` check; file/data routes use `getReadyMe`, which refuses partners. Hiring, termination, salary and pay stay with Medoro.
- **Included now:** Dashboard, Performance, Calendar, Assign Tasks, Projects, My Employees, Onboarding, Attendance, Leave &
  corrections, Reports. **Not yet:** recruitment (ATS), leads, policies, exits, training, shifts, devices, AI HR (they stay refused).

### Letters and offers (partner HR workspace)
- **Joining letters** (offer, appointment, NDA) can be sent or emailed to the partner's own employees, as in Medoro HR. Exit and
  promotion letters are refused (Medoro issues them).
- **Offers** can be prepared, emailed and sent for e-signature **only for candidates the partner recommended and Medoro approved**
  (`OpPartnerCandidate.hrCandidateId`). Anything else is "Candidate not found". The Recruitment screen shows only those candidates.
- When the candidate signs, the employee record is created and **joins that partner's team automatically**; the recommendation
  is marked hired.
- **Approval gate.** An offer a partner saves is marked `pendingApproval` and Medoro HR is notified. It can't be emailed or sent
  for e-signature until Medoro HR clicks **Approve partner offer** on the Recruitment card (the partner is told when approved).
  Editing the offer again puts it back to pending.

### More HR modules for partners
- **Shifts & roster:** view the company's shifts and roster/assign them to the partner's own people only; overtime is theirs only. Creating or archiving shifts, and payroll readiness, stay with Medoro.
- **Policies:** read the company handbook; acknowledgement status shows only the partner's own people. Publishing/editing stays with Medoro.
- **Org chart:** their own team only; the company-wide organisation-health card is hidden.
- **Deliberately not given to partners** (Medoro-only, per the agreement or because they can't be scoped safely): payroll and payslips, settings, roles & permissions, audit logs, creating employees directly (hiring goes through the approved-offer flow), exits/termination, departments, credentials, AI HR, chat review, and the Sales Academy authoring screen (it holds the quiz answers).

### Hired by a partner = a normal Medoro employee
A person hired through a partner's approved offer is an ordinary Medoro employee (same HRMS: check-in, leave, payslips, chat,
Sales Academy, documents). The only difference is that they are assigned to the partner, so the partner manages them; Medoro's
Employees list shows a "Partner · <name>" tag next to them.

### Management and monitoring of their own employees (all scoped to `Me.scope`)
- **Workforce & monitoring:** company-PC enrolment codes and removal, daily activity (apps, active/idle/locked), activity disputes,
  check-in selfies and idle time on Attendance. Medoro's global settings (tracking on/off, app categories) stay with Medoro.
- **Appraisals:** the partner is the reporting manager for their people: reviews route to them, they write the manager review
  (`submitManager`), and they see their team's reviews. Opening/closing cycles and the final rating stay with Medoro HR.
- **Exits:** they see their people's resignations and leaving list and tick clearance items. Accepting a resignation or
  deactivating someone stays with Medoro (termination is Medoro's under the agreement). They are told when their people resign.
- **Sales Leads (view only):** their sales people's leads and the team board; the lead-sheet URL is hidden.
- **Team Training:** course progress of their own people only; no lessons or quiz answers.
- **Team Chat:** direct messages and groups with their own people only (the partner starts the chat; the employee can reply).
  No company channels, sales pulse or Naina.
- Requests from their people (leave, attendance corrections, activity disputes, resignations) notify the partner as well as HR.

Still Medoro-only: payroll/payslips, settings, roles, audit logs, credentials, departments, creating/terminating employees, AI HR,
chat review, the Academy authoring screen.

## Applying to become a partner (public)

- The landing page section "Operating partners" links to **`/operating-partner/apply`**, a public form (organisation, kind, contact,
  team size, experience). It is rate limited (5 per hour per address), has a honeypot field, and refuses an email that already has a
  partner account or an open application.
- Submissions are saved in `OpPartnerApplication` (migration `20270122000000_operating_partner_applications`, row level security on) and
  every super admin gets a notification.
- Staff console → Operating partners → **Applications**: *Mark contacted*, *Not selected*, or **Approve & create account**, which runs
  `createPartner` from the application and shows the temporary password once. Agreement terms (incentive %, TDS %, dates) are then
  filled in under *Partners & teams*.

