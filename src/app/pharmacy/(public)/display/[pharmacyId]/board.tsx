"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize2, Moon, Sun, Volume2, VolumeX } from "lucide-react";
import { usePublicLive } from "@/components/pharmaflow/use-public-live";

type Board = {
  pharmacy: { id: string; name: string; hospitalName: string; timezone: string };
  display: { voice: boolean; theme: string; languages: string[]; instructions: string };
  calling: { tokenNo: string; calledAt: string | null; callCount: number; counter: { name: string; number: number } | null; order: { status: string } }[];
  ready: { tokenNo: string; counter: { name: string; number: number } | null }[];
  waitingCount: number; counters: { number: number; name: string; status: string }[]; at: string;
};
const SAY: Record<string, (t: string, c: string) => string> = {
  en: (t, c) => `Token ${t.split("").join(" ")}, please proceed to ${c}.`,
  hi: (t, c) => `टोकन ${t}, कृपया ${c} पर आएँ।`,
};

export function DisplayBoard({ pharmacyId, displayKey }: { pharmacyId: string; displayKey: string | null }) {
  const q = displayKey ? `?key=${encodeURIComponent(displayKey)}` : "";
  const { data, error, live } = usePublicLive<Board>(`/api/v1/pharmacy/display/${pharmacyId}${q}`, `/api/v1/pharmacy/display/${pharmacyId}/events${q}`, 10_000);
  const [dark, setDark] = useState<boolean | null>(null);
  const [voice, setVoice] = useState<boolean | null>(null);
  const spoken = useRef(new Map<string, number>());
  const theme = dark ?? data?.display.theme === "dark";
  const voiceOn = voice ?? data?.display.voice ?? true;
  useEffect(() => {
    if (!data || !voiceOn || typeof speechSynthesis === "undefined") return;
    for (const c of data.calling) {
      const key = `${c.tokenNo}:${c.callCount}`;
      if (spoken.current.has(key)) continue;
      spoken.current.set(key, Date.now());
      const counter = c.counter?.name ?? "the counter";
      for (const lang of data.display.languages) {
        const say = SAY[lang] ?? SAY.en;
        const u = new SpeechSynthesisUtterance(say(c.tokenNo, counter));
        u.lang = lang === "hi" ? "hi-IN" : "en-IN"; u.rate = 0.9;
        speechSynthesis.speak(u);
      }
    }
    if (spoken.current.size > 200) spoken.current.clear();
  }, [data, voiceOn]);
  const [clock, setClock] = useState("");
  useEffect(() => { const t = setInterval(() => setClock(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })), 1000); return () => clearInterval(t); }, []);
  const bg = theme ? "bg-[#0c1a1a] text-white" : "bg-white text-ink";
  if (error && !data) return <div className={`min-h-dvh ${bg} flex items-center justify-center text-[22px] p-10 text-center`}>{error}</div>;
  if (!data) return <div className={`min-h-dvh ${bg} flex items-center justify-center text-[22px]`}>Connecting…</div>;
  return (
    <div className={`min-h-dvh ${bg} flex flex-col`}>
      <header className={`flex items-center gap-4 px-8 py-4 border-b ${theme ? "border-white/10" : "border-line"}`}>
        <div className="size-12 rounded-xl bg-teal text-white flex items-center justify-center font-bold text-[20px]">Rx</div>
        <div className="flex-1"><div className="text-[26px] font-semibold leading-tight">{data.pharmacy.hospitalName}</div><div className="text-[16px] opacity-70">{data.pharmacy.name} · Pharmacy collection</div></div>
        <div className="text-[34px] font-mono font-semibold tabular-nums">{clock}</div>
        <div className="flex gap-2 ml-4">
          <button aria-label="Toggle voice" onClick={() => setVoice(!voiceOn)} className="size-10 rounded-lg border border-current/20 flex items-center justify-center">{voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
          <button aria-label="Toggle theme" onClick={() => setDark(!theme)} className="size-10 rounded-lg border border-current/20 flex items-center justify-center">{theme ? <Sun size={18} /> : <Moon size={18} />}</button>
          <button aria-label="Full screen" onClick={() => document.documentElement.requestFullscreen?.()} className="size-10 rounded-lg border border-current/20 flex items-center justify-center"><Maximize2 size={18} /></button>
        </div>
      </header>
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-6 p-8">
        <section>
          <h2 className="text-[20px] uppercase tracking-wide opacity-70 mb-3">Now calling</h2>
          {data.calling.length === 0 ? <div className="text-[28px] opacity-50 py-10">Please wait for your token to be called.</div> : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">{data.calling.map((c) => <div key={c.tokenNo} className="rounded-2xl bg-teal text-white px-8 py-6 flex items-center justify-between shadow-pop"><div className="font-mono font-bold text-[84px] leading-none">{c.tokenNo}</div><div className="text-right"><div className="text-[18px] opacity-80">Counter</div><div className="text-[48px] font-bold leading-none">{c.counter?.number ?? "—"}</div><div className="text-[16px] opacity-80">{c.counter?.name ?? ""}</div></div></div>)}</div>
          )}
          <h2 className="text-[20px] uppercase tracking-wide opacity-70 mt-8 mb-3">Ready for collection</h2>
          <div className="flex flex-wrap gap-3">{data.ready.length === 0 ? <span className="opacity-50 text-[20px]">No orders waiting for collection.</span> : data.ready.map((r) => <div key={r.tokenNo} className={`rounded-xl px-5 py-3 font-mono font-bold text-[34px] ${theme ? "bg-white/10" : "bg-teal-tint text-teal"}`}>{r.tokenNo}{r.counter ? <span className="text-[16px] font-sans font-medium opacity-70 ml-2">C{r.counter.number}</span> : null}</div>)}</div>
        </section>
        <aside className="flex flex-col gap-6">
          <div className={`rounded-2xl p-6 ${theme ? "bg-white/5" : "bg-page border border-line"}`}>
            <h2 className="text-[20px] uppercase tracking-wide opacity-70 mb-3">Counters</h2>
            <div className="flex flex-col gap-2">{data.counters.map((c) => <div key={c.number} className="flex items-center justify-between text-[22px]"><span>Counter {c.number} · {c.name}</span><span className={`text-[14px] px-3 py-1 rounded-full ${c.status === "open" ? "bg-ok text-white" : c.status === "paused" ? "bg-amber text-white" : "bg-gray-400 text-white"}`}>{c.status}</span></div>)}</div>
          </div>
          <div className={`rounded-2xl p-6 ${theme ? "bg-white/5" : "bg-page border border-line"}`}>
            <div className="text-[20px] uppercase tracking-wide opacity-70">Being prepared</div>
            <div className="text-[56px] font-bold leading-none mt-1">{data.waitingCount}</div>
            <div className="opacity-70 text-[16px]">orders in the pharmacy queue</div>
          </div>
          <div className={`rounded-2xl p-6 text-[20px] leading-snug ${theme ? "bg-white/5" : "bg-amber-bg border border-amber-line"}`}>{data.display.instructions}</div>
        </aside>
      </main>
      <footer className={`px-8 py-2 text-[13px] opacity-60 flex justify-between border-t ${theme ? "border-white/10" : "border-line"}`}><span>Tokens only — no names or medicines are shown in public.</span><span>{live === "live" ? "● live" : "● refreshing"} · MEDORO PharmaFlow</span></footer>
    </div>
  );
}
