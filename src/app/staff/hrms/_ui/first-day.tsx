"use client";
import Link from "next/link";
import { CheckCircle2, Circle, MessageCircle } from "lucide-react";
import type { Shell } from "@/staff/hrms/screens";
import { Card, btnCls, cx, primaryCls } from "./kit";

type F = NonNullable<Shell["first"]>;

/** A new joiner's first steps on their dashboard: each ticks itself when done, and the next one is highlighted. */
export function FirstDayCard({ f }: { f: F }) {
  const pct = Math.round((f.done / Math.max(1, f.total)) * 100);
  const all = !f.next;
  return (
    <Card title={all ? "Your first steps are complete" : "Your first day"} sub={all ? `Well done, ${f.first}. All ${f.total} steps are complete.` : `Day ${f.day} · ${f.done} of ${f.total} steps complete · do them in order`}
      right={f.naina ? <Link href="/staff/hrms/chat?c=naina" className={btnCls + " no-underline"}><MessageCircle size={15} />Ask Naina</Link> : undefined}>
      <div className="px-5 pb-4 flex flex-col gap-3">
        <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="First steps complete">
          <div className="h-full rounded-full bg-gradient-to-r from-[#14B8A6] to-[#0B5E5B] transition-[width] duration-700" style={{ width: `${pct}%` }} />
        </div>
        <ol className="flex flex-col gap-1.5">
          {f.steps.map((s, k) => {
            const next = f.next?.id === s.id;
            return (
              <li key={s.id} className={cx("flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-3 py-2.5 border", next ? "bg-[#E9F8F5] border-[#9ADBD0]" : "border-transparent")}>
                {s.done ? <CheckCircle2 size={20} className="text-[#0B5E5B] flex-none" aria-label="Done" /> : <Circle size={20} className={cx("flex-none", next ? "text-[#14B8A6]" : "text-[#94A3B8]")} aria-label="Not done yet" />}
                <span className="flex-1 min-w-[180px]">
                  <span className={cx("block text-[13.5px]", s.done ? "text-[#64748B] line-through decoration-[#94A3B8]" : "font-semibold text-[#0f172a]")}>{k + 1}. {s.label}{s.detail && !s.done ? <span className="font-normal text-[#64748B]"> · {s.detail}</span> : null}</span>
                  {!s.done ? <span className="block text-[12.5px] text-[#475569] mt-0.5">{s.how}</span> : null}
                </span>
                {s.done ? <span className="text-[12px] font-semibold text-[#0B5E5B]">Done</span> : <Link href={s.href} className={(next ? primaryCls : btnCls) + " no-underline"}>{next ? "Start" : "Open"}</Link>}
              </li>
            );
          })}
        </ol>
        {f.naina && !all ? <p className="text-[12.5px] text-[#64748B] m-0">Not sure what to do? Type <strong>next</strong> in Naina&rsquo;s chat for your next step, or <strong>Hindi</strong> for the steps in Hinglish.</p> : null}
      </div>
    </Card>
  );
}
