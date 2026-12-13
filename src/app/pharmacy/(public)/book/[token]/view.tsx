"use client";

import Link from "next/link";
import { useState } from "react";
import { Pill } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { AvailBadge, label } from "@/components/pharmaflow/pf-ui";
import { usePublicLive } from "@/components/pharmaflow/use-public-live";

type Slot = { id: string; date: string; startTime: string; endTime: string; remaining: number; open: boolean };
type View = {
  orderNo: string; status: string; hospitalName: string; pharmacy: { id: string; name: string }; patientName: string; requirePhoneLast4: boolean;
  prescription: { ref: string; date: string | null; doctor: string; department: string; version: number };
  medicines: { name: string; strength: string | null; qty: number; availability: string }[];
  expired: boolean; options: { now: { open: boolean; reason: string | null }; days: { date: string; label: string; slots: Slot[] }[] } | null;
  booking: { id: string; bookingNo: string; type: string; date: string; time: string | null; rescheduleCount: number; canChange: { ok: boolean; reason?: string } } | null;
  token: { tokenNo: string; counter: string | null } | null; trackingToken: string;
};
const T = {
  en: { title: "Choose when to collect your medicines", now: "Collect now", later: "Later today", tomorrow: "Tomorrow", other: "Another day", confirm: "Confirm", phone: "Last 4 digits of your registered mobile", booked: "Collection booked", change: "Change booking", cancelB: "Cancel booking", track: "Track my order", avail: "Medicine availability is shown separately from slot availability.", closed: "Closed", left: "left" },
  hi: { title: "दवाइयाँ कब लेनी हैं, चुनें", now: "अभी लें", later: "आज बाद में", tomorrow: "कल", other: "किसी और दिन", confirm: "पुष्टि करें", phone: "पंजीकृत मोबाइल के अंतिम 4 अंक", booked: "बुकिंग हो गई", change: "बुकिंग बदलें", cancelB: "बुकिंग रद्द करें", track: "ऑर्डर ट्रैक करें", avail: "दवाइयों की उपलब्धता स्लॉट से अलग दिखाई जाती है।", closed: "बंद", left: "बचे" },
};

export function BookView({ token }: { token: string }) {
  const toast = useToast();
  const { data, error, setData } = usePublicLive<View>(`/api/v1/pharmacy/tracking/${token}/booking`, `/api/v1/pharmacy/tracking/${token}/events`, 30_000);
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [slotId, setSlotId] = useState("");
  const [last4, setLast4] = useState("");
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);
  const t = T[lang];
  const call = async (method: string, body: object) => {
    setBusy(true);
    try {
      const r = await fetch(`/api/v1/pharmacy/tracking/${token}/booking`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) { toast(j.error ?? "Could not complete the booking.", "red"); return; }
      toast(lang === "hi" ? "हो गया।" : "Done.", "green");
      setChanging(false); setSlotId("");
      const fresh = await fetch(`/api/v1/pharmacy/tracking/${token}/booking`, { cache: "no-store" }).then((x) => x.json()).catch(() => null);
      if (fresh?.data) setData(fresh.data as View);
    } finally { setBusy(false); }
  };
  if (error && !data) return <Shell><Card className="p-6 text-center text-[14px]">{error}</Card></Shell>;
  if (!data) return <Shell><Card className="p-6 text-center text-faint">Loading…</Card></Shell>;
  const canBook = !!data.options && !data.expired;
  const phoneField = data.requirePhoneLast4 ? <Field label={t.phone}><Input inputMode="numeric" maxLength={4} value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, ""))} className="w-[140px] text-[18px] tracking-widest h-12" /></Field> : null;
  const SlotGrid = ({ slots }: { slots: Slot[] }) => <div className="flex flex-wrap gap-2">{slots.length === 0 ? <span className="text-faint text-[13px]">{t.closed}</span> : slots.map((s) => <button key={s.id} type="button" disabled={!s.open} onClick={() => setSlotId(s.id)} className={`px-3 h-11 rounded-lg border text-[14px] ${slotId === s.id ? "bg-teal text-white border-teal" : s.open ? "border-line bg-white hover:border-teal" : "border-line opacity-40"}`}>{s.startTime} <span className="text-[11.5px]">({s.remaining} {t.left})</span></button>)}</div>;
  return (
    <Shell lang={lang} setLang={setLang} hospital={data.hospitalName}>
      <Card className="p-4 flex flex-col gap-1 text-[14px]">
        <div className="flex items-center justify-between gap-2"><div className="font-semibold text-[16px]">{data.pharmacy.name}</div><Badge tone="teal">{data.orderNo}</Badge></div>
        <div className="text-muted">{data.patientName} · {data.prescription.ref} · Dr {data.prescription.doctor}, {data.prescription.department}{data.prescription.date ? ` · ${new Date(data.prescription.date).toLocaleDateString("en-IN")}` : ""}</div>
        <div className="mt-2 flex flex-col gap-1">{data.medicines.map((m, i) => <div key={i} className="flex items-center justify-between gap-2"><span>{m.name}{m.strength ? ` ${m.strength}` : ""} × {m.qty}</span><AvailBadge status={m.availability} /></div>)}</div>
        <div className="text-[12px] text-faint mt-1">{t.avail}</div>
      </Card>
      {data.booking && !changing ? (
        <Card className="p-4 flex flex-col gap-2 text-[14px]">
          <div className="font-semibold text-[16px] text-ok">{t.booked}</div>
          <div>{data.booking.type === "now" || data.booking.type === "walk_in" ? (data.token ? `Token ${data.token.tokenNo}${data.token.counter ? ` · ${data.token.counter}` : ""}` : label(data.booking.type)) : `${data.booking.date} ${data.booking.time ?? ""}`}</div>
          <div className="text-faint text-[12.5px]">{data.booking.bookingNo} · {label(data.status)}</div>
          <div className="flex gap-2 flex-wrap mt-1">
            <Link href={`/pharmacy/track/${data.trackingToken}`}><Button variant="primary" size="lg">{t.track}</Button></Link>
            {data.booking.canChange.ok ? <Button size="lg" onClick={() => setChanging(true)}>{t.change}</Button> : null}
            {["booked", "queued"].includes(data.status) ? <Button variant="ghost" size="lg" disabled={busy} onClick={() => call("DELETE", { bookingId: data.booking!.id, phoneLast4: last4 || undefined })}>{t.cancelB}</Button> : null}
          </div>
          {!data.booking.canChange.ok && data.booking.canChange.reason ? <div className="text-[12.5px] text-faint">{data.booking.canChange.reason}</div> : null}
          {data.requirePhoneLast4 && ["booked", "queued"].includes(data.status) ? phoneField : null}
        </Card>
      ) : null}
      {(canBook || changing) && data.options ? (
        <Card className="p-4 flex flex-col gap-4 text-[14px]">
          <div className="font-semibold text-[16px]">{t.title}</div>
          {!changing ? <div><Button variant="primary" size="lg" className="w-full" disabled={busy || !data.options.now.open || (data.requirePhoneLast4 && last4.length !== 4)} onClick={() => call("POST", { bookingType: "now", phoneLast4: last4 || undefined })}>{t.now}</Button>{!data.options.now.open && data.options.now.reason ? <div className="text-[12.5px] text-faint mt-1">{data.options.now.reason}</div> : null}</div> : null}
          {data.options.days.map((d) => <div key={d.date} className="flex flex-col gap-1.5"><div className="text-[12.5px] uppercase text-faint font-medium">{d.label === "today" ? t.later : d.label === "tomorrow" ? t.tomorrow : t.other} · {d.date}</div><SlotGrid slots={d.slots} /></div>)}
          {phoneField}
          <Button variant="primary" size="lg" disabled={busy || !slotId || (data.requirePhoneLast4 && last4.length !== 4)} onClick={() => changing && data.booking ? call("PATCH", { bookingId: data.booking.id, bookingType: "scheduled", slotId, phoneLast4: last4 || undefined }) : call("POST", { bookingType: "scheduled", slotId, phoneLast4: last4 || undefined })}>{t.confirm}</Button>
          {changing ? <Button variant="ghost" onClick={() => setChanging(false)}>Back</Button> : null}
        </Card>
      ) : null}
      {data.expired ? <Card className="p-4 text-[14px] text-bad">This booking link has expired. Please contact the pharmacy helpdesk at {data.pharmacy.name}.</Card> : null}
      {!canBook && !data.booking && !data.expired ? <Card className="p-4 text-[14px]">{label(data.status)} · <Link className="text-teal underline" href={`/pharmacy/track/${data.trackingToken}`}>{t.track}</Link></Card> : null}
    </Shell>
  );
}

function Shell({ children, lang, setLang, hospital }: { children: React.ReactNode; lang?: "en" | "hi"; setLang?: (l: "en" | "hi") => void; hospital?: string }) {
  return (
    <main className="mx-auto max-w-[520px] p-4 flex flex-col gap-3">
      <header className="flex items-center gap-2 py-2"><span className="size-9 rounded-lg bg-teal text-white flex items-center justify-center"><Pill size={18} /></span><div className="flex-1"><div className="font-semibold text-[15px] leading-tight">{hospital ?? "Hospital pharmacy"}</div><div className="text-[11.5px] text-faint">MEDORO PharmaFlow</div></div>{setLang ? <div className="flex gap-1">{(["en", "hi"] as const).map((l) => <button key={l} onClick={() => setLang(l)} className={`px-2.5 h-8 rounded-md text-[12.5px] border ${lang === l ? "bg-teal text-white border-teal" : "border-line bg-white"}`}>{l === "en" ? "EN" : "हिं"}</button>)}</div> : null}</header>
      {children}
      <footer className="text-[11.5px] text-faint text-center py-3">Your link is private. Do not share it. The hospital never asks for your password or payment details on chat.</footer>
    </main>
  );
}
