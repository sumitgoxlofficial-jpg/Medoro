"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/server/action";

export const inputCls = "border border-[#CDD2D7] rounded-[10px] px-3 py-2.5 text-[14px] outline-none focus:border-[#0B5E5B] focus:shadow-[0_0_0_3px_rgba(20,184,166,.18)] bg-white w-full";
export const btnCls = "inline-flex items-center justify-center rounded-[10px] bg-[#0B5E5B] text-white text-[13.5px] font-semibold px-4 py-2.5 border-0 cursor-pointer disabled:opacity-50 disabled:cursor-default hover:bg-[#094A48]";
export const ghostCls = "inline-flex items-center justify-center rounded-[10px] bg-white text-[#0B5E5B] border border-[#0B5E5B]/40 text-[13px] font-semibold px-3.5 py-2 cursor-pointer disabled:opacity-50 hover:bg-[#F0F9F8]";

/** Runs a server action and shows its message or error; the page data is refreshed afterwards. */
export function useAction() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = <T,>(fn: () => Promise<ActionResult<T>>, after?: (data: T) => void) => {
    setMsg(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      setMsg({ ok: true, text: r.message ?? "Done." });
      after?.(r.data);
      router.refresh();
    });
  };
  return { busy, msg, run, clear: () => setMsg(null) };
}

export function Msg({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null;
  return <div role={msg.ok ? "status" : "alert"} className={`text-[13px] rounded-lg px-3 py-2 ${msg.ok ? "bg-[#E8F6EF] text-[#18794E]" : "bg-[#FDECEA] text-[#C0362C]"}`}>{msg.text}</div>;
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-[#3D454D]">{label}{children}</label>;
}
