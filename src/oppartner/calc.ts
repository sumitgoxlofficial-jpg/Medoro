// Pure rules of the operating-partner agreement (no server imports): incentive maths and working-day deadlines.
import { addDays, dateOnly } from "@/lib/dates";

export const GST_PCT = 18;

export type StatementLine = {
  staffId: string; name: string; empNo: string;
  targetPaise: number;
  /** What customers paid for this employee's wins this month, GST included. */
  collectedPaise: number;
  /** The GST part of it (not part of eligible revenue). */
  gstPaise: number;
  /** Revenue before GST. */
  salesPaise: number;
  /** Refunds, chargebacks, unpaid invoices and carried-over adjustments (revenue portion), entered by Medoro. */
  refundPaise: number;
  note: string;
  eligiblePaise: number;
};

/** GST contained in a GST-inclusive amount. */
export const gstIn = (inclusivePaise: number, pct = GST_PCT) => inclusivePaise - Math.round((inclusivePaise * 100) / (100 + pct));

export function lineOf(l: Pick<StatementLine, "staffId" | "name" | "empNo" | "targetPaise" | "collectedPaise" | "refundPaise" | "note">, gstPct = GST_PCT): StatementLine {
  const gstPaise = gstIn(l.collectedPaise, gstPct);
  const salesPaise = l.collectedPaise - gstPaise;
  return { ...l, gstPaise, salesPaise, eligiblePaise: salesPaise - l.refundPaise };
}

/** Eligible revenue is the team total (a net refund carried from an earlier month can't make it negative). 5% of it, less TDS. */
export function incentive(lines: Pick<StatementLine, "eligiblePaise">[], ratePct: number, tdsPct: number) {
  const eligiblePaise = Math.max(0, lines.reduce((a, l) => a + l.eligiblePaise, 0));
  const grossPaise = Math.round((eligiblePaise * ratePct) / 100);
  const tdsPaise = Math.round((grossPaise * tdsPct) / 100);
  return { eligiblePaise, grossPaise, tdsPaise, netPaise: grossPaise - tdsPaise };
}

/** The n-th working day after `iso` (Monday to Friday; `holidays` are skipped too). */
export function addWorkingDays(iso: string, n: number, holidays: ReadonlySet<string> = new Set()): string {
  let d = iso, left = n;
  while (left > 0) {
    d = addDays(d, 1);
    const dow = dateOnly(d).getUTCDay();
    if (dow !== 0 && dow !== 6 && !holidays.has(d)) left--;
  }
  return d;
}

/** Last day of a YYYY-MM month. */
export const monthEnd = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
export const monthStart = (month: string) => month + "-01";
export const nextMonth = (month: string) => addDays(monthEnd(month), 1).slice(0, 7);
export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Statement deadlines from the agreement: Medoro prepares in 7 working days; the partner has 5 to raise a discrepancy; payment is due 10 working days after verification and invoice. */
export const prepareBy = (month: string, h?: ReadonlySet<string>) => addWorkingDays(monthEnd(month), 7, h);
export const reviewBy = (issuedISO: string, h?: ReadonlySet<string>) => addWorkingDays(issuedISO, 5, h);
export const payBy = (approvedISO: string, invoiceISO: string, h?: ReadonlySet<string>) => addWorkingDays(approvedISO > invoiceISO ? approvedISO : invoiceISO, 10, h);

export const STATEMENT_STATUS: Record<string, string> = {
  draft: "Being prepared", issued: "Waiting for your review", disputed: "Discrepancy raised", reviewed: "Reviewed, awaiting Medoro verification",
  approved: "Verified: send your invoice", invoiced: "Invoice received: payment due", paid: "Paid",
};
