"use client";
import Link from "next/link";
import { Badge, type Tone } from "@/components/ui/badge";

export const ORDER_TONE: Record<string, Tone> = {
  received: "gray", booked: "blue", queued: "amber", verifying: "amber", clarification: "red", verified: "teal", preparing: "purple", ready: "green", arrived: "green",
  dispensed: "green", partially_dispensed: "amber", cancelled: "gray", no_show: "red", expired: "gray", superseded: "gray",
};
export const PAY_TONE: Record<string, Tone> = { unbilled: "gray", invoiced: "amber", partially_paid: "amber", paid: "green", credit_approved: "blue", waived: "teal", refunded: "red" };
export const AVAIL_TONE: Record<string, Tone> = { available: "green", partial: "amber", unavailable: "red", unknown: "gray", withheld: "gray" };

export const label = (s: string | null | undefined) => (s ?? "").replace(/_/g, " ");
export const inr = (paise: number | bigint | string | null | undefined) => `₹${(Number(paise ?? 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const hhmm = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }) : "—");
export const dmy = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—");
export const ago = (d: Date | string | null | undefined) => { if (!d) return ""; const m = Math.round((Date.now() - new Date(d).getTime()) / 60_000); return m < 1 ? "just now" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} m`; };
export const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "") : `${Date.now()}${Math.random().toString(36).slice(2)}`).slice(0, 40);

export function StatusBadge({ status }: { status: string }) { return <Badge tone={ORDER_TONE[status] ?? "gray"}>{label(status)}</Badge>; }
export function PayBadge({ status }: { status: string }) { return <Badge tone={PAY_TONE[status] ?? "gray"}>{label(status)}</Badge>; }
export function AvailBadge({ status }: { status: string }) { return <Badge tone={AVAIL_TONE[status] ?? "gray"}>{label(status)}</Badge>; }

export function Stat({ label: l, value, tone, href }: { label: string; value: number | string; tone?: Tone; href?: string }) {
  const body = (
    <div className="bg-white border border-line rounded-[10px] shadow-card px-3.5 py-3 flex flex-col gap-0.5 min-w-[120px]">
      <div className="text-[11.5px] uppercase tracking-wide text-faint font-medium">{l}</div>
      <div className="text-[24px] font-semibold tracking-tight" style={tone ? { color: { green: "#1E7F4F", amber: "#94570A", red: "#B3261E", blue: "#2459C9", gray: "#4B535B", teal: "#0B5E5B", purple: "#5B45B0" }[tone] } : undefined}>{value}</div>
    </div>
  );
  return href ? <Link href={href} className="block hover:-translate-y-px transition-transform">{body}</Link> : body;
}

export type OrderRow = {
  id: string; orderNo: string; status: string; bookingType: string | null; priorityRank: number; collectionDate: Date | string | null; collectionStart: string | null; paymentStatus: string; fulfilment: string; promisedAt: Date | string | null; readyAt: Date | string | null; createdAt: Date | string; updatedAt: Date | string; clarificationNote: string | null; version: number;
  patient: { uhid: string; fullName: string }; prescription: { rxNo: string; version: number; doctor: { fullName: string; department: { name: string } } };
  category: { name: string; tokenPrefix: string; color: string | null } | null; counter: { name: string; number: number } | null;
  tokens: { tokenNo: string; status: string; estimatedWaitMinutes: number }[]; items: { medicineName: string; availability: string; status: string; requestedQty: number }[];
};

/** One order line used by every queue section. */
export function OrderCard({ o, right, now }: { o: OrderRow; right?: React.ReactNode; now?: number }) {
  const late = o.promisedAt && new Date(o.promisedAt).getTime() < (now ?? new Date(o.updatedAt).getTime()) && !["ready", "arrived", "dispensed", "partially_dispensed", "cancelled", "no_show"].includes(o.status);
  const short = o.items.filter((i) => i.availability === "partial" || i.availability === "unavailable").length;
  return (
    <div className={`border rounded-lg px-3.5 py-2.5 flex items-start gap-3 bg-white ${late ? "border-[#F0C8C3]" : "border-line"}`}>
      <div className="flex flex-col items-center min-w-[64px]">
        <span className="font-mono font-bold text-[18px] text-teal leading-tight">{o.tokens[0]?.tokenNo ?? "—"}</span>
        <span className="text-[11px] text-faint">{o.category?.name ?? label(o.bookingType) ?? ""}</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <Link href={`/pharmacy/orders/${o.id}`} className="font-semibold text-[14px] text-ink-strong hover:underline">{o.patient.fullName}</Link>
          <span className="text-[12px] text-muted font-mono">{o.patient.uhid}</span>
          <StatusBadge status={o.status} />
          {o.paymentStatus !== "unbilled" ? <PayBadge status={o.paymentStatus} /> : null}
          {o.fulfilment === "partial" ? <Badge tone="amber">partial</Badge> : null}
          {late ? <Badge tone="red">delayed</Badge> : null}
          {short ? <Badge tone="amber">{short} short</Badge> : null}
          {o.priorityRank <= 2 ? <Badge tone="red">priority</Badge> : null}
        </div>
        <div className="text-[12.5px] text-muted mt-0.5 truncate">
          {o.orderNo} · {o.prescription.rxNo} v{o.prescription.version} · Dr {o.prescription.doctor.fullName} · {o.prescription.doctor.department.name}
          {o.collectionStart ? ` · ${dmy(o.collectionDate)} ${o.collectionStart}` : o.bookingType ? ` · ${label(o.bookingType)}` : ""}
          {o.counter ? ` · ${o.counter.name}` : ""}
        </div>
        <div className="text-[12px] text-faint mt-0.5 truncate">{o.items.map((i) => `${i.medicineName} ×${i.requestedQty}`).join(", ")}</div>
        {o.clarificationNote ? <div className="text-[12px] text-bad mt-0.5">Clarification: {o.clarificationNote}</div> : null}
      </div>
      <div className="flex flex-col items-end gap-1 text-[12px] text-faint whitespace-nowrap">
        <span>{ago(o.createdAt)}</span>
        {right}
      </div>
    </div>
  );
}
