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
