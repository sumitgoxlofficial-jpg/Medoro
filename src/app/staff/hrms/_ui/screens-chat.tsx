"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PULSE_COUNT, pulsePhoto } from "@/staff/hrms/pulse-shared";
import { TEAM_NAME } from "@/staff/hrms/sales-wins";
import { useRouter } from "next/navigation";
import type { ChatMsg, ChatRow, PollState, Presence } from "@/staff/hrms/chat";
import { EDIT_WINDOW_MS } from "@/staff/hrms/chat-shared";
import type { Data } from "@/staff/hrms/screens";
import {
  chatAddMembers, chatCreateGroup, chatDelete, chatEdit, chatGroupInfo, chatLeave, chatMeet, chatOpenDm, chatPoll, chatReact, chatReviewOpen, chatSend, chatSendFile, chatSendImage, chatSetAvatar,
  chatTyping, chatUpdateGroup, chatVote, chatRemoveMember, chatDeleteGroup, chatBackupNow, chatBackupRestore, chatBackupDisconnect,
} from "../actions";
import { SoundToggle } from "./chat-notify";
import { NAINA, NainaPanel, NainaRow } from "./naina";
import { Card, Empty, Field, Modal, Tabs, btnCls, cx, dangerCls, dayLong, inputCls, primaryCls, timeLabel, useRun } from "./kit";
import { useLocalStorage, useOnChange } from "@/lib/react-state";

type D = Data<"chat">;
type Person = D["people"][number];
type Poll = { chats: ChatRow[]; unread: number; presence: Presence | null; thread: { msgs: ChatMsg[]; readUpTo: number; typing: string[]; typingNames?: Record<string, string>; refresh: ChatMsg[] | null } | null };
type Backup = Awaited<ReturnType<typeof import("@/staff/hrms/chat-backup").backupStatus>> & { notice: string };
type Info = Awaited<ReturnType<typeof chatGroupInfo>> extends infer R ? (R extends { ok: true; data: infer T } ? T : never) : never;

const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const shortTime = (iso: string) => {
  const d = new Date(iso), now = new Date();
  return dayKey(iso) === dayKey(now.toISOString()) ? timeLabel(iso) : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
};
const dot = (p: string | undefined) => (p === "active" ? "#14B8A6" : p === "break" ? "#F59E0B" : "#94A3B8");
const statusText = (p: string | undefined) => (p === "active" ? "Online" : p === "break" ? "On a break" : "Offline");
const sizeLabel = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`);
const DOC_ACCEPT = ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** A PDF or Word document in a chat: its name and size, with a download link through the access-checked route. */
function FileCard({ m }: { m: ChatMsg }) {
  if (!m.file) return null;
  const pdf = m.file.type === "application/pdf";
  return (
    <a href={`/staff/hrms/chat/img/${m.id}`} download={m.file.name} className="flex items-center gap-2.5 min-w-[220px] max-w-[300px] bg-white/70 border border-[#CBD5E1] rounded-xl px-3 py-2 mb-1 no-underline text-inherit hover:bg-white">
      <span aria-hidden className={cx("flex-none w-9 h-10 rounded-md text-white text-[10px] font-bold flex items-center justify-center", pdf ? "bg-[#DC2626]" : "bg-[#2563EB]")}>{pdf ? "PDF" : "DOC"}</span>
      <span className="flex-1 min-w-0"><span className="block font-semibold text-[13px] truncate">{m.file.name}</span><span className="block text-[11px] text-[#64748B]">{sizeLabel(m.file.size)} · {pdf ? "PDF" : "Word"}</span></span>
      <span aria-label="Download" className="flex-none text-[16px]">⬇</span>
    </a>
  );
}
const initialsOf = (n: string) => n.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, "")[0] ?? "").join("").slice(0, 2).toUpperCase(); // "Naina (AI assistant)" → "NA"

/** Shrinks a picture in the browser so a phone photo is a few hundred KB, not several MB. */
async function shrink(file: File, max = 1280, square = false): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Only JPEG, PNG or WebP pictures can be used.");
  const bmp = await createImageBitmap(file);
  const c = document.createElement("canvas"), ctx = c.getContext("2d")!;
  if (square) {
    const side = Math.min(bmp.width, bmp.height); c.width = c.height = Math.min(max, side);
    ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, c.width, c.height);
  } else {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
  }
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.8));
  if (!blob) throw new Error("Couldn’t read that picture.");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}
const toDataUrl = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error("Couldn’t read that picture.")); r.readAsDataURL(f); });

/** Links in a message become clickable (https only). Everything else stays plain text. */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https:\/\/[^\s<]+)/g);
  return <>{parts.map((p, i) => (i % 2 ? <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="underline break-all">{p}</a> : <span key={i}>{p}</span>))}</>;
}

/** A person's picture: their chosen character, else their profile photo, else initials. `status` adds the online dot. */
function Face({ name, photo, avatar, size = 34, status, square }: { name: string; photo?: string | null; avatar?: string; size?: number; status?: string; square?: boolean }) {
  const r = square ? "rounded-[10px]" : "rounded-full";
  return (
    <span className="relative inline-flex flex-none" style={{ width: size, height: size }}>
      {avatar ? <span className={cx(r, "bg-[#EEF2FF] flex items-center justify-center")} style={{ width: size, height: size, fontSize: size * 0.55 }} aria-hidden>{avatar}</span>
        : photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt="" className={cx(r, "object-cover")} style={{ width: size, height: size }} />
          : <span className={cx(r, "bg-[#D6F3EF] text-[#0B5E5B] font-bold flex items-center justify-center")} style={{ width: size, height: size, fontSize: size * 0.36 }}>{initialsOf(name)}</span>}
      {status !== undefined ? <span className="absolute right-0 bottom-0 rounded-full border-2 border-white" style={{ width: Math.max(9, size * 0.3), height: Math.max(9, size * 0.3), background: dot(status) }} /> : null}
    </span>
  );
}

function PollCard({ poll, onVote }: { poll: PollState; onVote: (i: number) => void }) {
  return (
    <div className="flex flex-col gap-1.5 min-w-[230px]">
      <div className="font-bold text-[13.5px]">📊 {poll.q}</div>
      <div className="text-[11px] text-[#64748B]">{poll.multi ? "Select one or more" : "Select one"} · {poll.total} vote{poll.total === 1 ? "" : "s"}</div>
      {poll.options.map((o, i) => {
        const pct = poll.total ? Math.round((o.votes / poll.total) * 100) : 0;
        return (
          <button key={i} onClick={() => onVote(i)} aria-pressed={o.mine} className={cx("relative overflow-hidden text-left rounded-lg border px-2.5 py-1.5 cursor-pointer bg-white", o.mine ? "border-[#0B5E5B]" : "border-[#CDD2D7]")}>
            <span className="absolute inset-y-0 left-0 bg-[#D6F3EF]" style={{ width: `${pct}%` }} />
            <span className="relative flex items-center gap-2 text-[12.5px]"><span aria-hidden>{o.mine ? "●" : "○"}</span><span className="flex-1">{o.text}</span><span className="font-semibold">{o.votes}</span></span>
          </button>
        );
      })}
    </div>
  );
}

/** Line icons for the chat chrome (emoji render as empty boxes on some Windows machines). */
const PATHS: Record<string, string> = {
  search: '<circle cx="11" cy="11" r="7.5"/><path d="m20.5 20.5-4.2-4.2"/>',
  poll: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  video: '<path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2.5"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 16v-4.5M12 8h.01"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3.2"/>',
  clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  send: '<path d="M3.4 20.4 21 12 3.4 3.6 3.4 10.2 15 12 3.4 13.8z" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  smile: '<circle cx="12" cy="12" r="9.5"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  pencil: '<path d="M17 3a2.85 2.85 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
};
const Ic = ({ n, s = 20 }: { n: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden dangerouslySetInnerHTML={{ __html: PATHS[n] ?? "" }} />;
/** Round, borderless icon button used across the chat header, list and composer. */
const iconBtn = "flex-none size-10 max-[560px]:size-9 rounded-full flex items-center justify-center bg-transparent border-0 cursor-pointer text-[#54656F] hover:bg-black/[.06] disabled:opacity-40 disabled:cursor-default aria-pressed:bg-black/[.08]";
/** The same button on the teal WhatsApp-style header bars: white icons. */
const iconBtnBar = "flex-none size-10 max-[560px]:size-9 rounded-full flex items-center justify-center bg-transparent border-0 cursor-pointer text-white/90 hover:bg-white/15 hover:text-white disabled:opacity-40 disabled:cursor-default aria-pressed:bg-white/20";
/** Teal header bar shared by the chat list and the open conversation, as in WhatsApp. */
const headerBar = "relative h-[62px] flex-none flex items-center gap-1 bg-gradient-to-r from-[#0B5E5B] to-[#0E6F6A] text-white shadow-[0_1px_3px_rgba(0,0,0,.18)] z-[2]";
/** Each sender keeps one name colour in groups, as in WhatsApp. */
const NAME_COLORS = ["#0B7A70", "#C2410C", "#7C3AED", "#BE185D", "#1D4ED8", "#047857", "#B45309", "#0E7490"];
const nameColor = (id: string) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return NAME_COLORS[Math.abs(h) % NAME_COLORS.length]; };

function Bubble({ m, mine, sender, face, read, group, cont, reactions, onReact, onDelete, onEdit, onVote, onOpenImage, onCopy }: {
  m: ChatMsg; mine: boolean; sender: string; face: { photo?: string | null; avatar?: string }; read: boolean; group: boolean; cont: boolean; reactions: readonly string[];
  onReact: (e: string) => void; onDelete: () => void; onEdit: (body: string) => Promise<boolean>; onVote: (i: number) => void; onOpenImage: () => void; onCopy: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState<string | null>(null), [saving, setSaving] = useState(false);
  // A text message you sent can be edited for 5 minutes; the Edit button goes away by itself when the time is up.
  const editable = mine && !m.deleted && m.kind === "text";
  const [expired, setExpired] = useState(() => Date.now() - new Date(m.at).getTime() >= EDIT_WINDOW_MS);
  useEffect(() => {
    if (!editable || expired) return;
    const t = setTimeout(() => setExpired(true), Math.max(0, new Date(m.at).getTime() + EDIT_WINDOW_MS - Date.now()));
    return () => clearTimeout(t);
  }, [editable, expired, m.at]);
  const canEdit = editable && !expired;
  const save = async () => {
    const v = (editing ?? "").trim();
    if (!v || saving) return;
    if (v === m.body) { setEditing(null); return; }
    setSaving(true);
    const ok = await onEdit(v);
    setSaving(false);
    if (ok) setEditing(null);
  };
  const tick = mine && !m.deleted ? <span className={cx("text-[12px] leading-none", read ? "text-[#53BDEB]" : "text-[#8696A0]")} aria-label={read ? "Read" : "Sent"}>{read ? "✓✓" : "✓"}</span> : null;
  const showFace = group && !mine;
  return (
    <div className={cx("flex gap-1.5 group items-start", mine ? "justify-end" : "", cont ? "mt-0.5" : "mt-2")}>
      {showFace ? (cont ? <span className="w-8 flex-none" /> : <Face name={sender} photo={face.photo} avatar={face.avatar} size={32} />) : null}
      <div className={cx("max-w-[min(72%,560px)] max-[560px]:max-w-[85%] flex flex-col", mine ? "items-end" : "items-start")}>
        <div className={cx("rounded-[10px] px-2.5 pt-1.5 pb-1 text-[14.2px] leading-[1.38] text-[#111B21] shadow-[0_1px_.5px_rgba(11,20,26,.13)] relative",
          !cont && (mine ? "rounded-tr-[3px]" : "rounded-tl-[3px]"),
          m.kind === "win" && !m.deleted ? "bg-gradient-to-br from-[#FFFBEB] to-[#E7F8F2] ring-1 ring-[#FCD34D]" : mine ? "bg-[#D7F1EA]" : "bg-white")}>
          {group && !mine && !cont ? <div className="text-[12.5px] font-semibold mb-0.5" style={{ color: nameColor(m.senderId) }}>{sender}</div> : null}
          {m.deleted ? <span className="italic text-[#64748B]">This message was deleted</span>
            : m.kind === "meet" ? (
              <div className="flex flex-col gap-1.5">
                <span className="font-semibold">📹 Video call</span>
                <a href={m.body} target="_blank" rel="noopener noreferrer" className="bg-[#0B5E5B] text-white rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-center no-underline">Join Google Meet</a>
                <button onClick={onCopy} className="bg-transparent border-0 cursor-pointer text-[11.5px] text-[#0B5E5B] underline text-left">🔗 Copy meeting link</button>
              </div>
            ) : m.kind === "poll" && m.poll ? <PollCard poll={m.poll} onVote={onVote} /> : (
              <>
                {m.kind === "file" ? <FileCard m={m} /> : null}
                {m.hasImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <button onClick={onOpenImage} aria-label="Open picture" className="block bg-transparent border-0 p-0 cursor-zoom-in"><img src={`/staff/hrms/chat/img/${m.id}`} alt="Photo in chat" className="rounded-lg max-h-[280px] mb-1" loading="lazy" /></button>
                ) : null}
                {editing !== null ? (
                  <div className="flex flex-col gap-1.5 min-w-[220px]">
                    <textarea className={cx(inputCls, "resize-none")} rows={2} autoFocus aria-label="Edit message" value={editing} maxLength={4000} onChange={(e) => setEditing(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void save(); } else if (e.key === "Escape") setEditing(null); }} />
                    <div className="flex gap-1.5 justify-end">
                      <button className={btnCls} onClick={() => setEditing(null)} disabled={saving}>Cancel</button>
                      <button className={primaryCls} onClick={() => void save()} disabled={saving || !editing.trim()}>Save</button>
                    </div>
                  </div>
                ) : m.body ? <div className={cx("whitespace-pre-wrap break-words", m.kind === "win" ? "font-semibold text-[#0F172A]" : "")}><Linked text={m.body} /></div> : null}
              </>
            )}
          <div className="flex items-center justify-end gap-1 -mt-0.5 text-[11px] text-[#667781] whitespace-nowrap">
            {!m.deleted ? <button onClick={() => setMenu((o) => !o)} aria-label="React" className="opacity-0 group-hover:opacity-100 focus:opacity-100 bg-transparent border-0 p-0 cursor-pointer text-[#8696A0] hover:text-[#0B5E5B]"><Ic n="smile" s={15} /></button> : null}
            {canEdit && editing === null ? <button onClick={() => { setMenu(false); setEditing(m.body); }} aria-label="Edit message" title="Edit (you can edit a message for 5 minutes after sending it)" className="opacity-0 group-hover:opacity-100 focus:opacity-100 bg-transparent border-0 p-0 cursor-pointer text-[#8696A0] hover:text-[#0B5E5B]"><Ic n="pencil" s={14} /></button> : null}
            {mine && !m.deleted ? <button onClick={onDelete} aria-label="Delete message" title="Delete" className="opacity-0 group-hover:opacity-100 focus:opacity-100 bg-transparent border-0 p-0 cursor-pointer text-[#8696A0] hover:text-[#B3261E]"><Ic n="trash" s={14} /></button> : null}
            {m.edited && !m.deleted ? <span className="italic ml-1">edited</span> : null}<span className="ml-1">{timeLabel(m.at)}</span>{tick}
          </div>
        </div>
        {menu ? <div className="flex gap-1 bg-white rounded-full px-2 py-1 shadow-[0_4px_14px_rgba(11,20,26,.18)] mt-1 z-10" role="menu">{reactions.map((e) => <button key={e} role="menuitem" onClick={() => { setMenu(false); onReact(e); }} className="bg-transparent border-0 cursor-pointer text-[16px] hover:scale-125 transition-transform">{e}</button>)}</div> : null}
        {m.reactions.length ? <div className="flex gap-1 mt-1 flex-wrap">{m.reactions.map((r) => <button key={r.emoji} onClick={() => onReact(r.emoji)} aria-pressed={r.mine} className={cx("text-[11px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer", r.mine ? "bg-[#D7F1EA] border-[#0B5E5B]/40 text-[#0B5E5B]" : "bg-white border-[#E9EDEF] shadow-sm")}>{r.emoji} {r.n}</button>)}</div> : null}
      </div>
    </div>
  );
}

/** A real team milestone (from CRM totals), shown as a centred banner rather than a chat bubble. */
function MilestoneBanner({ m, reactions, onReact }: { m: ChatMsg; reactions: readonly string[]; onReact: (e: string) => void }) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="self-center max-w-[90%] text-center bg-gradient-to-r from-[#0B5E5B] to-[#14B8A6] text-white rounded-2xl px-4 py-2.5 shadow-sm">
      <div className="text-[10px] font-bold tracking-[.12em] opacity-80">{TEAM_NAME.toUpperCase()} · FROM CRM</div>
      <div className="text-[14px] font-bold">{m.body}</div>
      <div className="flex items-center justify-center gap-1.5 mt-1 text-[10.5px] opacity-90">
        {m.reactions.map((r) => <button key={r.emoji} onClick={() => onReact(r.emoji)} className={cx("rounded-full px-1.5 border-0 cursor-pointer text-[11.5px]", r.mine ? "bg-white text-[#0B5E5B]" : "bg-white/20 text-white")}>{r.emoji} {r.n}</button>)}
        <button onClick={() => setMenu((o) => !o)} aria-label="React" className="bg-white/20 border-0 rounded-full px-1.5 cursor-pointer">🎉+</button>
        {timeLabel(m.at)}
      </div>
      {menu ? <div className="flex justify-center gap-1 mt-1">{reactions.map((e) => <button key={e} onClick={() => { onReact(e); setMenu(false); }} className="bg-white/90 rounded-full border-0 cursor-pointer text-[15px] px-1">{e}</button>)}</div> : null}
    </div>
  );
}

export function ChatScreen({ d }: { d: D }) {
  const router = useRouter();
  const { run, toast } = useRun();
  const [chats, setChats] = useState<ChatRow[]>(d.chats);
  const [active, setActive] = useState<string>(d.chats.some((c) => c.id === d.open) || (d.open === NAINA && d.naina) ? d.open : "");
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [readUpTo, setReadUpTo] = useState(0), [typing, setTyping] = useState<string[]>([]), [typingBy, setTypingBy] = useState<Record<string, string>>({});
  const [pres, setPres] = useState<Presence>(() => Object.fromEntries(d.people.filter((p) => p.presence !== "offline").map((p) => [p.id, p.presence])));
  const [draft, setDraft] = useState(""), [sending, setSending] = useState(false), [q, setQ] = useState("");
  const [find, setFind] = useState(""), [findOpen, setFindOpen] = useState(false);
  const [modal, setModal] = useState<"" | "new" | "info" | "poll" | "avatar" | "backup">(d.backup.notice ? "backup" : ""), [showList, setShowList] = useState(!d.open);
  const [viewer, setViewer] = useState<string | null>(null), [incoming, setIncoming] = useState<ChatMsg | null>(null), [avatar, setAvatar] = useState(d.me.avatar);
  const log = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null), doc = useRef<HTMLInputElement>(null), top = useRef(0), pinned = useRef(true), activeRef = useRef(active), tickN = useRef(0), lastTyped = useRef(0), first = useRef(true);
  useEffect(() => { activeRef.current = active; }, [active]);
  const byId = useMemo(() => new Map<string, { name: string; photo: string | null; avatar: string }>([...d.people.map((p) => [p.id, { name: p.name, photo: p.photo, avatar: p.avatar }] as const), [d.me.id, { name: d.me.name, photo: d.me.photo, avatar }]]), [d.people, d.me, avatar]);
  const chat = chats.find((c) => c.id === active);
  const online = Object.keys(pres).filter((id) => id !== d.me.id).length + (chats.some((c) => c.sales) ? PULSE_COUNT : 0); // the Sales Pulse members are always online

  const apply = useCallback((p: Poll, chatId: string, reset: boolean) => {
    setChats(p.chats);
    window.dispatchEvent(new CustomEvent("hrms:chats", { detail: { chats: p.chats, active: activeRef.current } })); // the notifier rings for messages in other chats
    if (p.presence) setPres(p.presence);
    if (!p.thread || chatId !== activeRef.current) return;
    const { msgs: add, refresh } = p.thread;
    // A Meet call started by someone else in the last two minutes rings as a banner.
    if (!reset && !first.current) { const call = add.find((m) => m.kind === "meet" && m.senderId !== d.me.id && Date.now() - new Date(m.at).getTime() < 120_000); if (call) setIncoming(call); }
    first.current = false;
    setMsgs((cur) => {
      const base = reset ? [] : cur, seen = new Set(base.map((m) => m.id));
      const merged = [...base, ...add.filter((m) => !seen.has(m.id))];
      const fresh = new Map((refresh ?? []).map((m) => [m.id, m]));
      const out = merged.map((m) => { const r = fresh.get(m.id); return r ? { ...m, reactions: r.reactions, poll: r.poll, deleted: r.deleted, edited: r.edited, body: r.deleted ? "" : r.edited ? r.body : m.body, hasImage: r.deleted ? false : m.hasImage, file: r.deleted ? null : m.file } : m; });
      top.current = out.length ? out[out.length - 1].seq : 0;
      return out;
    });
    setReadUpTo(p.thread.readUpTo); setTyping(p.thread.typing); setTypingBy(p.thread.typingNames ?? {});
  }, [d.me.id]);

  const poll = useCallback(async (reset = false, forceFull = false) => {
    const id = activeRef.current;
    tickN.current += 1;
    const u = new URLSearchParams({ open: document.visibilityState === "visible" ? "1" : "0" });
    if (forceFull || reset || tickN.current % 4 === 0) u.set("full", "1");
    if (id && id !== NAINA) { u.set("chat", id); if (!reset && top.current) u.set("after", String(top.current)); }
    try {
      const r = await fetch(`/staff/hrms/chat/poll?${u}`, { cache: "no-store" });
      if (r.status === 401) { router.refresh(); return; }
      if (r.ok) apply((await r.json()) as Poll, id, reset || !top.current);
    } catch { /* offline: the next tick tries again */ }
  }, [apply, router]);

  // Live updates: a short poll while the tab is in view, a slower one in the background.
  useEffect(() => {
    let stop = false, t: ReturnType<typeof setTimeout>;
    const tick = async () => { await poll(); if (!stop) t = setTimeout(tick, document.visibilityState === "visible" ? 2500 : 15000); };
    t = setTimeout(tick, 2500);
    const onVis = () => { if (document.visibilityState === "visible") { clearTimeout(t); void tick(); } };
    document.addEventListener("visibilitychange", onVis);
    return () => { stop = true; clearTimeout(t); document.removeEventListener("visibilitychange", onVis); };
  }, [poll]);
  // Opening a conversation loads it fresh.
  useOnChange([active, poll], () => { setMsgs([]); setTyping([]); setFind(""); setFindOpen(false); });
  useEffect(() => { top.current = 0; pinned.current = true; first.current = true; if (active && active !== NAINA) void poll(true); }, [active, poll]);
  useEffect(() => { const el = log.current; if (el && pinned.current) el.scrollTop = el.scrollHeight; }, [msgs, typing]);

  const pick = (id: string) => { setActive(id); setShowList(false); window.history.replaceState(null, "", `/staff/hrms/chat?c=${id}`); };
  const afterSend = (m: ChatMsg) => { pinned.current = true; setMsgs((c) => (c.some((x) => x.id === m.id) ? c : [...c, m])); top.current = Math.max(top.current, m.seq); void poll(false, true); };
  const send = async () => {
    const body = draft.trim();
    if (!body || !active || sending) return;
    setSending(true);
    const r = await chatSend(active, body);
    setSending(false);
    if (!r.ok) { toast(r.error, "red"); return; }
    setDraft(""); afterSend(r.data);
  };
  const sendPicture = async (f: File | undefined) => {
    if (!f || !active) return;
    setSending(true);
    try {
      const small = await shrink(f), form = new FormData();
      form.set("image", small);
      const r = await chatSendImage(active, form);
      if (!r.ok) toast(r.error, "red"); else afterSend(r.data);
    } catch (e) { toast(e instanceof Error ? e.message : "Couldn’t send the picture.", "red"); }
    setSending(false);
    if (file.current) file.current.value = "";
  };
  const sendDocument = async (f: File | undefined) => {
    if (doc.current) doc.current.value = "";
    if (!f || !active) return;
    if (!/\.(pdf|docx?)$/i.test(f.name)) { toast("Only PDF or Word (.doc, .docx) documents can be sent.", "red"); return; }
    if (f.size > 10_000_000) { toast("That document is too large (10 MB at most).", "red"); return; }
    setSending(true);
    try {
      const form = new FormData();
      form.set("file", f);
      const caption = draft.trim();
      if (caption) form.set("caption", caption);
      const r = await chatSendFile(active, form);
      if (!r.ok) toast(r.error, "red"); else { if (caption) setDraft(""); afterSend(r.data); }
    } catch (e) { toast(e instanceof Error ? e.message : "Couldn’t send the document.", "red"); }
    setSending(false);
  };
  const meet = async () => {
    if (!active) return;
    setSending(true);
    const r = await chatMeet(active);
    setSending(false);
    if (!r.ok) { toast(r.error, "red"); return; }
    afterSend(r.data); window.open(r.data.body, "_blank", "noopener,noreferrer");
  };
  const copy = (link: string) => { void navigator.clipboard?.writeText(link).then(() => toast("Meeting link copied.", "green"), () => toast("Couldn’t copy the link.", "red")); };
  const patch = (id: string, f: (m: ChatMsg) => ChatMsg) => setMsgs((c) => c.map((m) => (m.id === id ? f(m) : m)));
  const react = async (id: string, e: string) => { const r = await chatReact(id, e); if (!r.ok) toast(r.error, "red"); else patch(id, (m) => ({ ...m, reactions: r.data.reactions })); };
  const vote = async (id: string, i: number) => { const r = await chatVote(id, i); if (!r.ok) toast(r.error, "red"); else patch(id, (m) => ({ ...m, poll: r.data.poll })); };
  const edit = async (id: string, body: string) => { const r = await chatEdit(id, body); if (!r.ok) { toast(r.error, "red"); return false; } patch(id, (m) => ({ ...m, body: r.data.body, edited: r.data.edited })); return true; };
  const del = (id: string) => run(() => chatDelete(id), () => { patch(id, (m) => ({ ...m, deleted: true, body: "", hasImage: false, file: null, poll: null, reactions: [] })); });
  const startDm = async (id: string) => {
    const r = await chatOpenDm(id);
    if (!r.ok) { toast(r.error, "red"); return; }
    setModal(""); await poll(false, true); pick(r.data.chatId);
  };
  const onType = (v: string) => { setDraft(v); if (active && Date.now() - lastTyped.current > 2500) { lastTyped.current = Date.now(); void chatTyping(active); } };

  const match = (c: ChatRow) => c.title.toLowerCase().includes(q.trim().toLowerCase());
  const channels = chats.filter((c) => c.kind === "group" && match(c)), dms = chats.filter((c) => c.kind === "dm" && match(c));
  const shown = find.trim() ? msgs.filter((m) => m.body.toLowerCase().includes(find.trim().toLowerCase())) : msgs;
  const typingNames = typing.map((id) => (byId.get(id)?.name ?? typingBy[id])?.split(" ")[0]).filter(Boolean) as string[];
  const row = (c: ChatRow) => (
    <button key={c.id} role="listitem" onClick={() => pick(c.id)} aria-current={c.id === active ? "true" : undefined} className={cx("w-full text-left flex gap-3 pl-3 pr-0 border-0 cursor-pointer items-center", c.id === active ? "bg-[#D9EAE5]/85" : "bg-transparent hover:bg-white/70")}>
      <Face name={c.title} photo={c.photo} avatar={c.kind === "dm" ? c.avatar : ""} size={48} status={c.kind === "dm" ? (pres[c.withId ?? ""] ?? "offline") : undefined} />
      <span className="min-w-0 flex-1 py-3 pr-3 border-b border-[#0B5E5B]/[.07]">
        <span className="flex items-baseline gap-2"><span className={cx("text-[15.5px] text-[#111B21] truncate", c.unread ? "font-bold" : "font-medium")}>{c.title}</span><span className={cx("ml-auto text-[11.5px] flex-none", c.unread ? "text-[#0B8A7A] font-semibold" : "text-[#667781]")}>{shortTime(c.lastAt)}</span></span>
        <span className="flex items-center gap-2 mt-0.5"><span className={cx("text-[13.5px] truncate", c.unread ? "text-[#111B21]" : "text-[#667781]")}>{c.last || (c.about || "No messages yet")}</span>
          {c.unread ? <span className="ml-auto flex-none bg-[#14A38F] text-white text-[11px] font-bold rounded-full min-w-[20px] h-[20px] px-1.5 flex items-center justify-center">{c.unread}</span> : null}</span>
      </span>
    </button>
  );
  const sub = !chat ? "" : chat.kind === "group" ? `${chat.members} members${chat.sys ? " · company channel" : ""}` : statusText(pres[chat.withId ?? ""]);

  return (
    <div className="flex flex-col">
      {incoming ? (
        <div role="alert" className="fixed top-4 right-4 z-[90] w-[min(360px,calc(100vw-32px))] flex items-center gap-3 bg-[#0B5E5B] text-white rounded-2xl px-4 py-3 shadow-[0_12px_32px_-8px_rgba(0,0,0,.35)]">
          <span className="text-[20px]" aria-hidden>📞</span>
          <div className="flex-1"><div className="text-[12px] opacity-80">Incoming video call</div><div className="font-bold text-[14px]">{byId.get(incoming.senderId)?.name ?? "A colleague"}</div></div>
          <a href={incoming.body} target="_blank" rel="noopener noreferrer" onClick={() => setIncoming(null)} className="bg-white text-[#0B5E5B] rounded-lg px-3 py-1.5 text-[13px] font-bold no-underline">Join</a>
          <button onClick={() => setIncoming(null)} className="bg-white/15 text-white border-0 rounded-lg px-3 py-1.5 text-[13px] cursor-pointer">Decline</button>
        </div>
      ) : null}
      <div className="hr-chat grid bg-white rounded-2xl overflow-hidden border border-[#E3E8EA] shadow-[0_18px_40px_-24px_rgba(11,60,58,.35)] min-h-[480px] h-[calc(100dvh-76px)] min-[860px]:h-[calc(100dvh-28px)] grid-cols-1 min-[860px]:grid-cols-[360px_1fr] min-[1400px]:grid-cols-[400px_1fr]">
        <div className={cx("relative border-r border-[#E3E8EA] flex-col min-h-0 bg-[#F3F7F5]", showList || !active ? "flex" : "hidden min-[860px]:flex")}>
          {/* The same doodle wallpaper as the conversation, a shade lighter behind the list. */}
          <div aria-hidden className="absolute inset-0 pointer-events-none opacity-70" style={{ backgroundImage: "url(/chat-wallpaper.svg)", backgroundSize: "320px 320px" }} />
          <div className={cx(headerBar, "pl-4 pr-2")}>
            <button className="bg-transparent border-0 p-0 mr-3 cursor-pointer rounded-full ring-2 ring-white/30" aria-label="My chat avatar" title="My chat avatar" onClick={() => setModal("avatar")}><Face name={d.me.name} photo={d.me.photo} avatar={avatar} size={38} /></button>
            <div className="min-w-0 mr-auto"><div className="font-semibold text-[19px] leading-tight tracking-[-.01em]">Chats</div><div className="text-[12px] text-white/75 flex items-center gap-1"><span className="size-1.5 rounded-full bg-[#5EEAD4]" />{online + 1} online</div></div>
            <SoundToggle light />
            <button type="button" className={iconBtnBar} title="Back up your chats to your Google Drive" aria-label="Chat backup" onClick={() => setModal("backup")}><Ic n="cloud" /></button>
            <button type="button" className="flex-none size-10 ml-0.5 rounded-full flex items-center justify-center bg-white text-[#0B5E5B] border-0 cursor-pointer hover:bg-[#E6F4F1] shadow-sm" title="New chat or group" aria-label="New chat" onClick={() => setModal("new")}><Ic n="plus" /></button>
          </div>
          <div className="relative px-3 py-2.5 bg-white/85 backdrop-blur-sm border-b border-[#E3E8EA]">
            <label className="flex items-center gap-2.5 bg-[#F0F2F5] rounded-full px-3.5 h-10 text-[#667781] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0B5E5B]/25">
              <Ic n="search" s={17} />
              <input className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[14px] text-[#111B21] placeholder:text-[#8696A0]" placeholder="Search chats" aria-label="Search chats" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
          </div>
          <div className="relative overflow-y-auto flex-1 pt-2 [scrollbar-width:thin]" role="list">
            <BackupPrompt b={d.backup} />
            {d.naina && (!q.trim() || "naina ai hr".includes(q.trim().toLowerCase())) ? <NainaRow info={d.naina} active={active === NAINA} onPick={() => pick(NAINA)} /> : null}
            {channels.length ? <div className="px-4 pt-2 pb-1.5 text-[11px] font-semibold tracking-[.08em] text-[#0B8A7A]">CHANNELS</div> : null}
            {channels.map(row)}
            {dms.length ? <div className="px-4 pt-4 pb-1.5 text-[11px] font-semibold tracking-[.08em] text-[#0B8A7A]">DIRECT MESSAGES</div> : null}
            {dms.map(row)}
            {!channels.length && !dms.length && !d.naina ? <Empty>{chats.length ? "No chats match." : "No chats yet. Press + to message a colleague."}</Empty> : null}
          </div>
        </div>

        <div className={cx("flex-col min-h-0 bg-[#EAEFEC] relative", !showList && active ? "flex" : "hidden min-[860px]:flex")}>
          {/* WhatsApp-style doodle wallpaper behind the messages. */}
          <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ backgroundImage: "url(/chat-wallpaper.svg)", backgroundSize: "320px 320px" }} />
          {active === NAINA && d.naina ? <NainaPanel info={d.naina} onBack={() => setShowList(true)} /> : chat ? (
            <>
              <div className={cx(headerBar, "pl-2 pr-2 min-[860px]:pl-4")}>
                <button className={cx(iconBtnBar, "min-[860px]:hidden")} aria-label="Back to chats" onClick={() => setShowList(true)}><Ic n="back" s={22} /></button>
                <button className="flex items-center gap-3 bg-transparent border-0 p-0 cursor-pointer text-left min-w-0 mr-auto" onClick={() => chat.kind === "group" && setModal("info")} aria-label={chat.kind === "group" ? "Group info" : chat.title}>
                  <Face name={chat.title} photo={chat.photo} avatar={chat.kind === "dm" ? chat.avatar : ""} size={42} status={chat.kind === "dm" ? (pres[chat.withId ?? ""] ?? "offline") : undefined} />
                  <span className="min-w-0"><span className="block font-semibold text-[16.5px] truncate leading-tight">{chat.title}</span><span className="block text-[12.5px] text-white/75 truncate">{typingNames.length ? <span className="text-[#A7F3E4] font-medium">{typingNames.join(", ")} typing…</span> : sub}</span></span>
                </button>
                <button className={iconBtnBar} onClick={() => void meet()} disabled={sending} aria-label="Start a video call" title={d.google ? "Start a Google Meet call" : "Connect Google Calendar first"}><Ic n="video" /></button>
                <button className={iconBtnBar} onClick={() => setModal("poll")} aria-label="Create a poll" title="Create a poll"><Ic n="poll" /></button>
                <button className={iconBtnBar} onClick={() => { setFindOpen((o) => !o); setFind(""); }} aria-label="Search in this chat" title="Search in this chat" aria-pressed={findOpen}><Ic n="search" /></button>
                {chat.kind === "group" ? <button className={iconBtnBar} onClick={() => setModal("info")} aria-label="Group info" title="Group info"><Ic n="info" /></button> : null}
              </div>
              {findOpen ? <div className="relative bg-[#F7F8F8] border-b border-[#E3E8EA] px-4 py-2"><label className="flex items-center gap-2.5 bg-white rounded-full px-3.5 h-9 text-[#667781] ring-1 ring-[#E3E8EA]"><Ic n="search" s={16} /><input className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[14px] text-[#111B21]" autoFocus placeholder="Search in this chat" aria-label="Search in this chat" value={find} onChange={(e) => setFind(e.target.value)} /></label></div> : null}
              <div ref={log} onScroll={(e) => { const el = e.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="relative flex-1 overflow-y-auto px-[4%] max-[560px]:px-2.5 py-3 flex flex-col [scrollbar-width:thin]" aria-live="polite">
                {shown.length ? shown.map((m, i) => {
                  const who = byId.get(m.senderId), prev = shown[i - 1];
                  const newDay = i === 0 || dayKey(prev.at) !== dayKey(m.at);
                  const cont = !newDay && prev.senderId === m.senderId && prev.kind !== "milestone" && m.kind !== "milestone" && Date.parse(m.at) - Date.parse(prev.at) < 10 * 60_000;
                  return (
                    <div key={m.id} className="flex flex-col">
                      {newDay ? <div className="sticky top-0 z-[1] self-center text-[12px] font-medium bg-white/95 text-[#54656F] rounded-lg px-3 py-1 my-2 shadow-[0_1px_.5px_rgba(11,20,26,.13)]">{dayLong(m.at)}</div> : null}
                      {m.kind === "milestone" ? <div className="my-2 flex justify-center"><MilestoneBanner m={m} reactions={d.reactions} onReact={(e) => void react(m.id, e)} /></div> : <Bubble m={m} mine={m.senderId === d.me.id} sender={who?.name ?? (m.by || "Colleague")} face={who ?? { photo: pulsePhoto(m.senderId) }} read={m.seq <= readUpTo} group={chat.kind === "group"} cont={cont} reactions={d.reactions}
                        onReact={(e) => void react(m.id, e)} onDelete={() => del(m.id)} onEdit={(b) => edit(m.id, b)} onVote={(o) => void vote(m.id, o)} onOpenImage={() => setViewer(m.id)} onCopy={() => copy(m.body)} />}
                    </div>
                  );
                }) : <div className="m-auto text-[13px] text-[#54656F] bg-white/90 rounded-lg px-4 py-2 shadow-[0_1px_.5px_rgba(11,20,26,.13)]">{find ? "No messages match your search." : "No messages yet. Say hello 👋"}</div>}
                {typingNames.length ? <div className="mt-2 self-start text-[12.5px] text-[#54656F] bg-white rounded-[10px] rounded-tl-[3px] px-3 py-1.5 shadow-[0_1px_.5px_rgba(11,20,26,.13)]">{typingNames.join(", ")} {typingNames.length > 1 ? "are" : "is"} typing…</div> : null}
              </div>
              <div className="relative bg-[#F0F2F5] px-2 min-[860px]:px-4 py-2.5 flex gap-1 items-end flex-none">
                <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Choose a picture" onChange={(e) => void sendPicture(e.target.files?.[0])} />
                <button className={iconBtn} onClick={() => file.current?.click()} disabled={sending} aria-label="Send a picture" title="Send a picture"><Ic n="camera" s={22} /></button>
                <input ref={doc} type="file" accept={DOC_ACCEPT} className="hidden" aria-label="Choose a document" onChange={(e) => void sendDocument(e.target.files?.[0])} />
                <button className={iconBtn} onClick={() => doc.current?.click()} disabled={sending} aria-label="Send a PDF or Word document" title="Send a PDF or Word document (10 MB at most). Text in the box goes with it as a caption."><Ic n="clip" s={21} /></button>
                <textarea className="flex-1 min-w-0 mx-1 resize-none max-h-[140px] min-h-[42px] bg-white rounded-[21px] border-0 outline-none px-4 py-[10px] text-[14.5px] leading-[22px] text-[#111B21] placeholder:text-[#8696A0] shadow-[0_1px_.5px_rgba(11,20,26,.08)] focus:ring-2 focus:ring-[#0B5E5B]/20" rows={1} placeholder="Type a message" aria-label="Message" value={draft} maxLength={4000}
                  onChange={(e) => onType(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} />
                <button className="flex-none size-[42px] rounded-full flex items-center justify-center bg-[#0B5E5B] text-white border-0 cursor-pointer hover:bg-[#094A48] disabled:bg-[#9DB8B5] disabled:cursor-default transition-colors" onClick={() => void send()} disabled={sending || !draft.trim()} aria-label="Send" title="Send"><Ic n="send" s={20} /></button>
              </div>
            </>
          ) : (
            <div className="relative m-auto text-center p-8 max-w-[380px]">
              <div className="mx-auto mb-4 size-20 rounded-full bg-white/90 shadow-sm flex items-center justify-center text-[#0B5E5B]"><Ic n="send" s={34} /></div>
              <div className="text-[22px] font-semibold text-[#111B21]">Medoro Team Chat</div>
              <p className="text-[13.5px] text-[#54656F] mt-1.5">Pick a chat on the left, or press <b>+</b> to message a colleague or start a group.</p>
            </div>
          )}
        </div>
      </div>

      {modal === "new" ? <NewChat people={d.people} pres={pres} onClose={() => setModal("")} onDm={startDm} onGroup={async (name, ids) => { const r = await chatCreateGroup(name, ids); if (!r.ok) { toast(r.error, "red"); return; } setModal(""); await poll(false, true); pick(r.data.chatId); }} /> : null}
      {modal === "backup" ? <BackupModal b={d.backup} onClose={() => setModal("")} /> : null}
      {modal === "info" && chat ? <GroupInfo chatId={chat.id} people={d.people} onClose={() => setModal("")} onLeft={() => { setModal(""); setActive(""); setShowList(true); void poll(false, true); }} onChanged={() => void poll(false, true)} /> : null}
      {modal === "poll" && chat ? <PollModal title={chat.title} onClose={() => setModal("")} onPost={async (qq, opts, multi) => { const r = await chatPoll(chat.id, qq, opts, multi); if (!r.ok) { toast(r.error, "red"); return; } setModal(""); afterSend(r.data); }} /> : null}
      {modal === "avatar" ? <AvatarModal avatars={d.avatars} me={d.me} current={avatar} onClose={() => setModal("")} onPick={async (e) => { const r = await chatSetAvatar(e); if (!r.ok) { toast(r.error, "red"); return; } setAvatar(r.data.avatar); }} /> : null}
      {viewer ? (
        <div role="dialog" aria-label="Picture" onClick={() => setViewer(null)} className="fixed inset-0 z-[96] bg-black/85 flex items-center justify-center p-8 cursor-zoom-out">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/staff/hrms/chat/img/${viewer}`} alt="Photo in chat" className="max-w-full max-h-full rounded-lg" />
          <a href={`/staff/hrms/chat/img/${viewer}`} download="medoro-chat-photo" onClick={(e) => e.stopPropagation()} className="fixed top-[18px] right-[70px] bg-white text-[#0B5E5B] rounded-lg px-3.5 py-2 text-[12.5px] font-bold no-underline">↓ Download</a>
          <button aria-label="Close" onClick={() => setViewer(null)} className="fixed top-[18px] right-5 bg-white/15 text-white border-0 rounded-lg size-9 text-[16px] cursor-pointer">✕</button>
        </div>
      ) : null}
    </div>
  );
}

function PickList({ people, pres, picked, onToggle, skip }: { people: Person[]; pres: Presence; picked?: Set<string>; onToggle: (id: string) => void; skip?: Set<string> }) {
  const [f, setF] = useState("");
  const rows = people.filter((p) => !skip?.has(p.id) && (p.name + p.empNo + p.dept).toLowerCase().includes(f.trim().toLowerCase()));
  return (
    <div className="flex flex-col gap-2">
      <input className={inputCls} placeholder="Search by name, ID or department" aria-label="Search people" value={f} onChange={(e) => setF(e.target.value)} />
      <div className="max-h-[300px] overflow-y-auto border border-[#E2E8F0] rounded-lg">
        {rows.length ? rows.map((p) => (
          <button key={p.id} type="button" onClick={() => onToggle(p.id)} className="w-full text-left flex gap-2.5 items-center px-3 py-2 bg-white border-0 border-b border-[#F1F5F9] cursor-pointer hover:bg-[#F8FAFC]">
            <Face name={p.name} photo={p.photo} avatar={p.avatar} size={30} status={pres[p.id] ?? "offline"} />
            <span className="flex-1 min-w-0"><span className="block text-[13px] font-semibold truncate">{p.name}</span><span className="block text-[11.5px] text-[#64748B] truncate">{p.empNo}{p.designation ? ` · ${p.designation}` : p.dept ? ` · ${p.dept}` : ""}</span></span>
            {picked ? <span aria-hidden>{picked.has(p.id) ? "☑" : "☐"}</span> : null}
          </button>
        )) : <Empty>No one found.</Empty>}
      </div>
    </div>
  );
}
function NewChat({ people, pres, onClose, onDm, onGroup }: { people: Person[]; pres: Presence; onClose: () => void; onDm: (id: string) => void; onGroup: (name: string, ids: string[]) => void }) {
  const [tab, setTab] = useState<"dm" | "group">("dm"), [name, setName] = useState(""), [picked, setPicked] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  return (
    <Modal title="New chat" onClose={onClose}>
      <Tabs value={tab} options={[["dm", "Message one person"], ["group", "New group"]]} onChange={setTab} />
      {tab === "dm" ? <PickList people={people} pres={pres} onToggle={onDm} /> : (
        <>
          <Field label="Group name"><input className={inputCls} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sales team" /></Field>
          <PickList people={people} pres={pres} picked={picked} onToggle={toggle} />
          <button className={primaryCls} disabled={!name.trim() || !picked.size} onClick={() => onGroup(name, [...picked])}>Create group ({picked.size})</button>
        </>
      )}
    </Modal>
  );
}

function PollModal({ title, onClose, onPost }: { title: string; onClose: () => void; onPost: (q: string, opts: string[], multi: boolean) => void }) {
  const [q, setQ] = useState(""), [opts, setOpts] = useState(["", ""]), [multi, setMulti] = useState(false);
  const set = (i: number, v: string) => setOpts((o) => o.map((x, j) => (j === i ? v : x)));
  return (
    <Modal title="📊 Create a poll" onClose={onClose}>
      <p className="text-[12px] text-[#334155] -mt-2">Posted to {title}</p>
      <Field label="Question"><input className={inputCls} value={q} maxLength={200} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Which day works for the team outing?" /></Field>
      <div className="text-[12px] font-semibold text-[#475569]">Options</div>
      <div className="flex flex-col gap-2">
        {opts.map((o, i) => (
          <div key={i} className="flex gap-2"><input className={inputCls} aria-label={`Option ${i + 1}`} value={o} maxLength={100} placeholder={`Option ${i + 1}`} onChange={(e) => set(i, e.target.value)} />
            {opts.length > 2 ? <button className={btnCls} aria-label={`Remove option ${i + 1}`} onClick={() => setOpts((x) => x.filter((_, j) => j !== i))}>✕</button> : null}</div>
        ))}
      </div>
      {opts.length < 8 ? <button className={cx(btnCls, "self-start")} onClick={() => setOpts((o) => [...o, ""])}>+ Add option</button> : null}
      <label className="flex gap-2 items-center text-[13px]"><input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} />Allow multiple answers</label>
      <div className="flex gap-2 justify-end"><button className={btnCls} onClick={onClose}>Cancel</button><button className={primaryCls} disabled={!q.trim() || opts.filter((o) => o.trim()).length < 2} onClick={() => onPost(q, opts, multi)}>Post poll</button></div>
    </Modal>
  );
}

function AvatarModal({ avatars, me, current, onClose, onPick }: { avatars: string[]; me: D["me"]; current: string; onClose: () => void; onPick: (e: string) => void }) {
  return (
    <Modal title="Chat avatar" onClose={onClose}>
      <div className="flex items-center gap-3"><Face name={me.name} photo={me.photo} avatar={current} size={56} /><div><div className="font-bold text-[15px]">Chat avatar</div><div className="text-[12px] text-[#334155]">Shown next to your messages</div></div></div>
      <div className="text-[12px] font-semibold text-[#475569]">Pick a character</div>
      <div className="grid grid-cols-8 gap-1.5">{avatars.map((a) => <button key={a} onClick={() => onPick(a)} aria-pressed={a === current} className={cx("text-[22px] rounded-lg border cursor-pointer py-1 bg-white", a === current ? "border-[#0B5E5B] bg-[#F0FDFA]" : "border-[#E2E8F0]")}>{a}</button>)}</div>
      <div className="flex gap-2 justify-end"><button className={btnCls} onClick={() => onPick("")}>Use my profile photo instead</button><button className={primaryCls} onClick={onClose}>Done</button></div>
    </Modal>
  );
}

function GroupInfo({ chatId, people, onClose, onLeft, onChanged }: { chatId: string; people: Person[]; onClose: () => void; onLeft: () => void; onChanged: () => void }) {
  const [info, setInfo] = useState<Info | null>(null), [edit, setEdit] = useState(false), [adding, setAdding] = useState(false), [picked, setPicked] = useState<Set<string>>(new Set());
  const [about, setAbout] = useState(""), [name, setName] = useState(""), [photo, setPhoto] = useState<string | null | undefined>(undefined), [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null), [deleting, setDeleting] = useState(false);
  const { toast } = useRun();
  const dp = useRef<HTMLInputElement>(null);
  const load = useCallback(() => { void chatGroupInfo(chatId).then((r) => { if (r.ok) setInfo(r.data as Info); }); }, [chatId]);
  useEffect(load, [load]);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const online = info?.members.filter((m) => m.presence !== "offline").length ?? 0;
  const shownPhoto = photo === undefined ? info?.photo ?? null : photo;
  const pickPhoto = async (f: File | undefined) => { if (!f) return; try { setPhoto(await toDataUrl(await shrink(f, 256, true))); } catch (e) { toast(e instanceof Error ? e.message : "Couldn’t read that picture.", "red"); } };
  const save = async () => {
    setSaving(true);
    const r = await chatUpdateGroup(chatId, { about, ...(info?.canRename ? { name } : {}), ...(photo !== undefined ? { photo } : {}) });
    setSaving(false);
    if (!r.ok) { toast(r.error, "red"); return; }
    setInfo(r.data as Info); setEdit(false); setPhoto(undefined); onChanged(); toast("Group updated.", "green");
  };
  if (!info) return <Modal title="Group info" onClose={onClose}><Empty>Loading…</Empty></Modal>;
  if (edit) {
    return (
      <Modal title="Group settings" onClose={() => { setEdit(false); setPhoto(undefined); }}>
        {info.canRename ? <Field label="Group name"><input className={inputCls} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field> : <p className="text-[12px] text-[#334155] -mt-2">{info.name}</p>}
        <input ref={dp} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Group photo" onChange={(e) => void pickPhoto(e.target.files?.[0])} />
        <div className="flex items-center gap-3"><Face name={info.name} photo={shownPhoto} size={64} square /><button className={btnCls} onClick={() => dp.current?.click()}>📷 Upload group photo</button>{shownPhoto ? <button className={btnCls} onClick={() => setPhoto(null)}>Remove</button> : null}</div>
        <Field label="About this group"><textarea className={inputCls} rows={3} maxLength={300} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="What is this group for?" /></Field>
        <div className="flex gap-2 justify-end"><button className={btnCls} onClick={() => { setEdit(false); setPhoto(undefined); }}>Cancel</button><button className={primaryCls} disabled={saving} onClick={() => void save()}>Save</button></div>
      </Modal>
    );
  }
  return (
    <Modal title="Group info" onClose={onClose}>
      <div className="rounded-xl bg-gradient-to-br from-[#0B5E5B] to-[#14B8A6] text-white p-5 flex flex-col items-center text-center gap-1">
        <Face name={info.name} photo={info.photo} size={72} square />
        <div className="text-[18px] font-extrabold mt-1">{info.name}</div>
        <div className="text-[12px] opacity-90">{info.members.length + info.more} members · {online} online{info.sys ? " · company channel" : ""}</div>
      </div>
      {info.about ? <div><div className="text-[11px] font-bold tracking-[.08em] text-[#64748B]">ABOUT</div><div className="text-[13.5px] whitespace-pre-wrap">{info.about}</div></div> : null}
      <div className="text-[11px] font-bold tracking-[.08em] text-[#64748B]">{info.members.length + info.more} MEMBERS{info.more ? ` · YOU SEE ${info.members.length}` : ""}</div>
      <ul className="flex flex-col max-h-[260px] overflow-y-auto">
        {info.members.map((m) => (
          <li key={m.id} className="flex items-center gap-2.5 py-1.5 border-b border-[#F1F5F9]">
            <Face name={m.name} photo={m.photo} avatar={m.avatar} size={30} status={m.presence} />
            <div className="flex-1 min-w-0"><div className="text-[13px] font-semibold truncate">{m.name}{m.you ? <span className="ml-1.5 text-[10px] bg-[#D6F3EF] text-[#0B5E5B] rounded-full px-1.5 py-0.5">You</span> : null}{m.id === info.owner ? <span className="ml-1.5 text-[10px] font-semibold bg-[#E7F2F0] text-[#0B5E5B] rounded-full px-1.5 py-0.5">Group admin</span> : null}</div><div className="text-[11.5px] text-[#64748B] truncate">{[m.empNo, m.designation].filter(Boolean).join(" · ")}</div></div>
            <span className="text-[11px] text-[#64748B]">{statusText(m.presence)}</span>
            {info.canRemove && !m.you && !m.bot && (m.id !== info.owner || info.superAdmin) ? <button className="text-[11.5px] font-semibold text-[#B3261E] bg-transparent border border-[#F3C5C0] rounded-lg px-2 py-0.5 cursor-pointer hover:bg-[#FDECEA]" aria-label={`Remove ${m.name}`} onClick={() => setRemoving({ id: m.id, name: m.name })}>Remove</button> : null}
          </li>
        ))}
      </ul>
      {info.more ? <p className="text-[12px] text-[#64748B] -mt-1">+ {info.more} more member{info.more === 1 ? "" : "s"} outside your team. You can see your own team and HR.</p> : null}
      {adding ? (
        <>
          <PickList people={people} pres={{}} picked={picked} onToggle={toggle} skip={new Set(info.members.map((p) => p.id))} />
          <button className={primaryCls} disabled={!picked.size} onClick={async () => { const r = await chatAddMembers(chatId, [...picked]); if (!r.ok) { toast(r.error, "red"); return; } setAdding(false); setPicked(new Set()); load(); onChanged(); }}>Add {picked.size || ""}</button>
        </>
      ) : null}
      <div className="flex gap-2 flex-wrap">
        {info.canEdit ? <button className={btnCls} onClick={() => { setAbout(info.about); setName(info.name); setPhoto(undefined); setEdit(true); }}>✎ Edit group</button> : null}
        {info.canAdd && !adding ? <button className={btnCls} onClick={() => setAdding(true)}>+ Add people</button> : null}
        {!info.sys ? <button className="text-[#B3261E] bg-transparent border-0 cursor-pointer text-[13px]" onClick={async () => { const r = await chatLeave(chatId); if (!r.ok) toast(r.error, "red"); else onLeft(); }}>Leave group</button> : null}
        {info.canDelete ? <button className="text-[#B3261E] bg-transparent border-0 cursor-pointer text-[13px] font-semibold" onClick={() => setDeleting(true)}>Delete group</button> : null}
        <button className={cx(btnCls, "ml-auto")} onClick={onClose}>Close</button>
      </div>
      {info.superAdmin && info.owner !== info.members.find((m) => m.you)?.id && info.canEdit ? <p className="text-[11.5px] text-[#64748B] -mt-1">You manage this group as the super admin. Changes you make are written to the audit log.</p> : null}
      {removing ? (
        <Modal title={`Remove ${removing.name}?`} onClose={() => setRemoving(null)}>
          <p className="text-[13.5px]">{removing.name} will leave “{info.name}” and won’t see new messages. You can add them back later.</p>
          <div className="flex gap-2 justify-end"><button className={btnCls} onClick={() => setRemoving(null)}>Cancel</button>
            <button className={dangerCls} onClick={async () => { const r = await chatRemoveMember(chatId, removing.id); if (!r.ok) { toast(r.error, "red"); return; } setInfo(r.data as Info); setRemoving(null); onChanged(); toast(`${removing.name} was removed.`, "green"); }}>Remove</button></div>
        </Modal>
      ) : null}
      {deleting ? (
        <Modal title={`Delete “${info.name}”?`} onClose={() => setDeleting(false)}>
          <p className="text-[13.5px]">The group and all its messages, pictures and polls are deleted for all {info.members.length} members. This can’t be undone.</p>
          <div className="flex gap-2 justify-end"><button className={btnCls} onClick={() => setDeleting(false)}>Cancel</button>
            <button className={dangerCls} onClick={async () => { const r = await chatDeleteGroup(chatId); if (!r.ok) { toast(r.error, "red"); return; } setDeleting(false); toast("Group deleted.", "green"); onLeft(); }}>Delete for everyone</button></div>
        </Modal>
      ) : null}
    </Modal>
  );
}

/** Super admin only: open a person's conversation. Every opening is written to the audit log. */
export function ChatReviewScreen({ d }: { d: Data<"chatreview"> }) {
  const router = useRouter();
  const { toast } = useRun();
  const [open, setOpen] = useState<{ title: string; msgs: ChatMsg[]; people: { id: string; name: string; empNo: string }[] } | null>(null);
  const who = new Map(d.people.map((p) => [p.id, p]));
  const show = async (c: ChatRow) => {
    const r = await chatReviewOpen(d.pick, c.id);
    if (!r.ok) { toast(r.error, "red"); return; }
    setOpen({ title: c.title, msgs: r.data.msgs, people: r.data.people });
  };
  return (
    <>
      <Card title="Review a conversation" sub="Pick a person, then one of their chats. This is logged in Audit Logs with who opened what and when." pad>
        <Field label="Person">
          <select className={inputCls} value={d.pick} onChange={(e) => router.push(`/staff/hrms/chatreview${e.target.value ? `?p=${e.target.value}` : ""}`)}>
            <option value="">Choose a person…</option>
            {d.people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.empNo})</option>)}
          </select>
        </Field>
        {d.pick ? (d.chats.length ? (
          <div className="mt-3 border border-[#E2E8F0] rounded-lg">
            {d.chats.map((c) => (
              <button key={c.id} onClick={() => void show(c)} className="w-full text-left flex gap-3 items-center px-3 py-2.5 bg-white border-0 border-b border-[#F1F5F9] cursor-pointer hover:bg-[#F8FAFC]">
                <span className="font-semibold text-[13.5px]">{c.kind === "group" ? "👥 " : ""}{c.kind === "dm" ? `${who.get(d.pick)?.name ?? "This person"} ↔ ${c.title}` : c.title}</span>
                <span className="ml-auto text-[11.5px] text-[#64748B]">{shortTime(c.lastAt)}</span>
              </button>
            ))}
          </div>
        ) : <Empty>This person has no conversations.</Empty>) : null}
      </Card>
      {open ? (
        <Modal title={`Review: ${open.title}`} wide onClose={() => setOpen(null)}>
          <p className="text-[12px] text-[#64748B]">In this conversation: {open.people.map((p) => `${p.name} (${p.empNo})`).join(", ")}. Opening it was recorded in the audit log.</p>
          <div className="max-h-[60vh] overflow-y-auto flex flex-col gap-2 bg-[#F8FAFC] rounded-lg p-3">
            {open.msgs.length ? open.msgs.map((m) => (
              <div key={m.id} className="text-[13px]">
                <span className="font-semibold">{open.people.find((p) => p.id === m.senderId)?.name ?? "Former colleague"}</span> <span className="text-[11px] text-[#64748B]">{dayLong(m.at)} {timeLabel(m.at)}</span>
                <div className="whitespace-pre-wrap break-words">
                  {m.deleted ? <i className="text-[#64748B]">deleted</i> : m.kind === "meet" ? <a href={m.body} target="_blank" rel="noopener noreferrer" className="underline">Video call link</a> : m.kind === "poll" ? <>📊 Poll: {m.body}</> : <Linked text={m.body} />}
                  {m.hasImage ? <a href={`/staff/hrms/chat/img/${m.id}`} target="_blank" rel="noopener noreferrer" className="block underline">📷 Photo</a> : null}
                  {m.file ? <a href={`/staff/hrms/chat/img/${m.id}`} download={m.file.name} className="block underline">📄 {m.file.name} ({sizeLabel(m.file.size)})</a> : null}
                </div>
              </div>
            )) : <Empty>No messages.</Empty>}
          </div>
        </Modal>
      ) : null}
    </>
  );
}

/** Each employee's own encrypted copy of their chats in their own Google Drive (a hidden app file only Medoro can open). */
function BackupModal({ b, onClose }: { b: Backup; onClose: () => void }) {
  const { run, busy } = useRun();
  const kb = (n: number) => (n < 1_000_000 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1_000_000).toFixed(1)} MB`);
  const when = b.lastAt ? new Date(b.lastAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
  return (
    <Modal title="☁ Chat backup" onClose={onClose}>
      {b.notice ? <p className="text-[13px] rounded-lg bg-[#F2F9F8] border border-[#CFE6E3] px-3 py-2 m-0">{b.notice}</p> : null}
      <p className="text-[13px] text-[#475569] m-0">Keeps a copy of your chats in <strong>your own Google Drive</strong>, like WhatsApp does. The file is hidden (you will not see it in Drive) and encrypted, so nobody who opens your Drive can read it; only Medoro can open it again. Photos are not included. It backs up by itself every day.</p>
      {!b.configured ? <p className="text-[13px] rounded-lg bg-[#FEF3C7] text-[#92400E] px-3 py-2 m-0">Google isn’t set up on this server yet. Ask the super admin.</p> : null}
      {b.connected ? (
        <>
          <div className="text-[13px]"><div>Google account: <strong>{b.email || "connected"}</strong></div>
            <div>{b.lastAt ? <>Last backup: <strong>{when}</strong> · {b.lastCount} message{b.lastCount === 1 ? "" : "s"} · {kb(b.lastBytes)}</> : "No backup yet."}</div></div>
          {b.error ? <p className="text-[13px] rounded-lg bg-[#FEF3C7] text-[#92400E] px-3 py-2 m-0">{b.error}</p> : null}
          <div className="flex gap-2 flex-wrap">
            <button className={primaryCls} disabled={busy} onClick={() => run(() => chatBackupNow(), (r) => `Backed up ${r.count} message${r.count === 1 ? "" : "s"} to your Google Drive.`)}>{busy ? "Working…" : "Back up now"}</button>
            <button className={btnCls} disabled={busy} onClick={() => run(() => chatBackupRestore(), (r) => (r.restored ? `Restored ${r.restored} missing message${r.restored === 1 ? "" : "s"}.` : "Nothing was missing: all your messages are already here."))}>Restore missing messages</button>
            <button className={dangerCls} disabled={busy} onClick={() => run(() => chatBackupDisconnect(), () => { onClose(); })}>Disconnect</button>
          </div>
        </>
      ) : b.configured ? (
        // A real browser navigation to a route that redirects to Google, so deliberately not next/link.
        // eslint-disable-next-line @next/next/no-html-link-for-pages
        <a className={primaryCls} href="/staff/hrms/google/start?for=backup">Connect Google Drive</a>
      ) : null}
      <div className="flex justify-end"><button className={btnCls} onClick={onClose}>Close</button></div>
    </Modal>
  );
}

const BACKUP_ASKED = "hrms.chat.backup.asked";
/** WhatsApp-style first-time offer: one tap to turn on the daily Google Drive backup. Google needs each person's own OK once; after that it runs by itself. */
function BackupPrompt({ b }: { b: Backup }) {
  const [asked, setAsked] = useLocalStorage(BACKUP_ASKED);
  const show = b.configured && !b.connected && !asked;
  if (!show) return null;
  return (
    <div role="region" aria-label="Chat backup" className="mx-3 mb-2 flex items-start gap-3 bg-white rounded-xl px-3.5 py-3 shadow-[0_1px_2px_rgba(11,20,26,.1)]">
      <span className="flex-none size-9 rounded-full bg-[#0B5E5B] text-white flex items-center justify-center" aria-hidden><Ic n="cloud" s={18} /></span>
      <span className="flex-1 min-w-0 text-[13px] text-[#111B21]"><strong className="font-semibold">Back up your chats</strong><span className="block text-[12px] text-[#54656F] mt-0.5">Saved, encrypted, to your own Google Drive every day.</span>
        <span className="flex gap-2 mt-2"><button className={btnCls} onClick={() => setAsked("1")}>Not now</button>
      {/* A real browser navigation to a route that redirects to Google, so deliberately not next/link. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className={primaryCls} href="/staff/hrms/google/start?for=backup">Turn on</a></span>
      </span>
    </div>
  );
}
