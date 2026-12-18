import { rupees } from "@/staff/constants";

export const money = (paise: number) => rupees(paise);
export const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
export const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso.length === 10 ? iso + "T00:00:00Z" : iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—");
export const fmtTime = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—");
export const monthLabel = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

export function Page({ title, sub, children, right }: { title: string; sub?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div><h1 className="text-[22px] font-bold text-[#0f172a] leading-tight">{title}</h1>{sub && <p className="text-[13.5px] text-[#64748B] mt-1 max-w-[720px]">{sub}</p>}</div>
        {right}
      </div>
      {children}
    </div>
  );
}
export const Card = ({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) => (
  <section className={`workspace-panel bg-white border border-[#E2E8F0] rounded-[14px] p-5 ${className}`}>{title && <h2 className="text-[14px] font-bold text-[#0f172a] mb-3">{title}</h2>}{children}</section>
);
export const Stat = ({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "warn" }) => (
  <div className="workspace-panel workspace-stat bg-white border border-[#E2E8F0] rounded-[14px] px-5 py-4">
    <div className="text-[12px] font-semibold text-[#64748B] uppercase tracking-[.05em]">{label}</div>
    <div className={`text-[26px] font-bold mt-1 ${tone === "good" ? "text-[#18794E]" : tone === "warn" ? "text-[#94570A]" : "text-[#0f172a]"}`}>{value}</div>
    {sub && <div className="text-[12.5px] text-[#64748B] mt-0.5">{sub}</div>}
  </div>
);
export const Table = ({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: string }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-[13.5px] border-collapse">
      <thead><tr>{head.map((h, i) => <th key={h + i} className="text-left text-[11.5px] uppercase tracking-[.05em] text-[#64748B] font-semibold py-2 px-3 border-b border-[#E2E8F0] whitespace-nowrap">{h}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
    {empty && <p className="text-[13.5px] text-[#64748B] py-6 text-center">{empty}</p>}
  </div>
);
export const Td = ({ children, right, bold }: { children: React.ReactNode; right?: boolean; bold?: boolean }) => <td className={`py-2.5 px-3 border-b border-[#F1F5F9] ${right ? "text-right tabular-nums" : ""} ${bold ? "font-semibold" : ""}`}>{children}</td>;
const TONES: Record<string, string> = { good: "bg-[#E8F6EF] text-[#18794E]", warn: "bg-[#FEF3DC] text-[#94570A]", bad: "bg-[#FDECEA] text-[#C0362C]", info: "bg-[#E8F0FD] text-[#2459C9]", mute: "bg-[#F1F5F9] text-[#3D454D]" };
export const Pill = ({ tone = "mute", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${TONES[tone]}`}>{children}</span>;
export const Bar = ({ value }: { value: number }) => (
  <div className="workspace-meter h-2 rounded-full bg-[#E2E8F0] overflow-hidden min-w-[80px]"><div className="h-full bg-[#0B5E5B]" style={{ width: `${Math.min(100, value)}%` }} /></div>
);
