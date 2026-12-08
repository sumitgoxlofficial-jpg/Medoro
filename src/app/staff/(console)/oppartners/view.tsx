"use client";
import { useState } from "react";
import { Copy } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { rupees } from "@/staff/constants";
import { STATEMENT_STATUS } from "@/oppartner/calc";
import type { adminOverview } from "@/oppartner/service";
import { opAdjustStatement, opApproveStatement, opConvertApplication, opDecideApplication, opAssign, opAssignable, opCreatePartner, opDecideCandidate, opIssueStatement, opMarkPaid, opPrepareStatement, opRelease, opReplyNote, opResetPassword, opSetStatus, opSetTarget, opUpdatePartner } from "../../actions";
import { Empty, Kpi, Panel, Pill, Tabs, btn, btnPrimary, fieldCls, fmtDay, lbl, td, th, useRun } from "../ui";

type Data = Awaited<ReturnType<typeof adminOverview>>;
type P = Data["partners"][number];
type Tab = "applications" | "partners" | "statements" | "issues" | "candidates";
const blank = { orgName: "", repName: "", designation: "", email: "", phone: "", address: "", agreementRef: "", agreementDate: "", effectiveDate: "", endDate: "", noticeDays: 30, incentivePct: 5, tdsPct: 2 };
const monthLabel = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const prevMonth = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 2, 1)).toISOString().slice(0, 7);
const ST_TONE: Record<string, [string, string]> = { draft: ["#EEF0F2", "#3D454D"], issued: ["#FEF3DC", "#94570A"], disputed: ["#FDECEC", "#C0362C"], reviewed: ["#EAF0FC", "#2459C9"], approved: ["#EAF0FC", "#2459C9"], invoiced: ["#FEF3DC", "#94570A"], paid: ["#E7F6EE", "#18794E"] };

/** Super admin: operating partners (outside organisations managing Medoro sales employees under a services agreement). */
export function OpPartnersView({ data }: { data: Data }) {
  const newApps = data.applications.filter((a) => a.status === "new").length;
  const [tab, setTab] = useState<Tab>(newApps ? "applications" : "partners");
  const open = data.statements.filter((s) => ["issued", "reviewed", "disputed", "approved", "invoiced"].includes(s.status)).length;
  const issues = data.notes.filter((n) => n.kind === "escalation" && n.status === "open").length;
  const cands = data.candidates.filter((c) => c.status === "recommended").length;
  return (
    <div className="flex flex-col gap-4 p-5 max-[640px]:p-4">
      <div className="grid grid-cols-4 gap-3 max-[900px]:grid-cols-2">
        <Kpi l="Operating partners" v={String(data.partners.length)} d={`${data.partners.filter((p) => p.status === "active").length} active`} />
        <Kpi l="Employees managed" v={String(data.partners.reduce((a, p) => a + p.team.length, 0))} />
        <Kpi l="Statements in progress" v={String(open)} />
        <Kpi l="Waiting for you" v={String(issues + cands + newApps)} d={`${newApps} applications · ${issues} issues · ${cands} candidates`} />
      </div>
      <Tabs value={tab} onChange={setTab} options={[["applications", `Applications${newApps ? ` (${newApps})` : ""}`], ["partners", "Partners & teams"], ["statements", `Incentive statements${open ? ` (${open})` : ""}`], ["issues", `Issues & coaching${issues ? ` (${issues})` : ""}`], ["candidates", `Candidates${cands ? ` (${cands})` : ""}`]]} />
      {tab === "applications" && <Applications data={data} />}
      {tab === "partners" && <Partners data={data} />}
      {tab === "statements" && <Statements data={data} />}
      {tab === "issues" && <Issues data={data} />}
      {tab === "candidates" && <Candidates data={data} />}
    </div>
  );
}

function Secret({ title, secret, onClose }: { title: string; secret: { code?: string; password: string }; onClose: () => void }) {
  const toast = useToast();
  return (
    <Panel title={title} sub="Shown once. Send it to the partner safely; they must set their own password at first sign-in.">
      <div className="p-4 flex flex-col gap-2 text-[14px]">
        {secret.code && <div>Partner ID: <b className="font-mono">{secret.code}</b></div>}
        <div className="flex items-center gap-2">Temporary password: <b className="font-mono">{secret.password}</b><button className={btn} onClick={() => { navigator.clipboard?.writeText(secret.password); toast("Copied", "green"); }}><Copy size={13} />Copy</button></div>
        <div>Sign-in page: <b className="font-mono">/operating-partner/login</b></div>
        <button className={btn + " self-start"} onClick={onClose}>Done</button>
      </div>
    </Panel>
  );
}

function Partners({ data }: { data: Data }) {
  const { run, busy } = useRun();
  const [form, setForm] = useState<typeof blank | null>(null), [editId, setEditId] = useState<string | null>(null);
  const [secret, setSecret] = useState<{ title: string; code?: string; password: string } | null>(null);
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form!, [k]: ["noticeDays", "incentivePct", "tdsPct"].includes(k) ? Number(e.target.value) : e.target.value });
  const edit = (p: P) => { setEditId(p.id); setForm({ orgName: p.orgName, repName: p.repName, designation: p.designation, email: p.email, phone: p.phone, address: p.address, agreementRef: p.agreementRef, agreementDate: p.agreementDate, effectiveDate: p.effectiveDate, endDate: p.endDate, noticeDays: p.noticeDays, incentivePct: p.incentivePct, tdsPct: p.tdsPct }); };
  const f = (k: keyof typeof blank, label: string, type = "text") => <label className={lbl}>{label}<input className={fieldCls} type={type} value={form![k]} onChange={set(k)} /></label>;
  return (
    <>
      {secret && <Secret title={secret.title} secret={secret} onClose={() => setSecret(null)} />}
      {form ? (
        <Panel title={editId ? "Edit operating partner" : "New operating partner"} sub="Terms from the signed services agreement.">
          <form className="p-4 flex flex-col gap-3" onSubmit={(e) => {
            e.preventDefault();
            if (editId) run(() => opUpdatePartner(editId, form), () => { setForm(null); setEditId(null); });
            else run(() => opCreatePartner(form), (d) => { setForm(null); setSecret({ title: "Partner created", code: d.code, password: d.password }); });
          }}>
            <div className="grid grid-cols-3 gap-3 max-[900px]:grid-cols-1">
              {f("orgName", "Organisation name")}{f("repName", "Authorised representative")}{f("designation", "Designation")}
              {f("email", "Sign-in email", "email")}{f("phone", "Phone")}{f("address", "Business address")}
              {f("agreementRef", "Agreement reference")}{f("agreementDate", "Agreement date", "date")}{f("effectiveDate", "Effective date", "date")}
              {f("endDate", "Valid until", "date")}{f("noticeDays", "Notice period (days)", "number")}{f("incentivePct", "Incentive % of eligible net sales", "number")}{f("tdsPct", "TDS %", "number")}
            </div>
            <div className="flex gap-2"><button className={btnPrimary} disabled={busy}>{editId ? "Save" : "Create partner and login"}</button><button type="button" className={btn} onClick={() => { setForm(null); setEditId(null); }}>Cancel</button></div>
          </form>
        </Panel>
      ) : <button className={btnPrimary + " self-start"} onClick={() => { setEditId(null); setForm(blank); }}>New operating partner</button>}
      {data.partners.length === 0 && <Panel><Empty>No operating partner yet. Create one to give them a login.</Empty></Panel>}
      {data.partners.map((p) => (
        <Panel key={p.id} title={<>{p.orgName} <span className="text-muted font-normal">· {p.code}</span></>} sub={`${p.repName}${p.designation ? ", " + p.designation : ""} · ${p.email} · ${p.incentivePct}% incentive · ${p.noticeDays}-day notice${p.lastLoginAt ? " · last sign-in " + fmtDay(p.lastLoginAt) : " · never signed in"}`}
          right={<>
            <Pill bg={p.status === "active" ? "#E7F6EE" : "#FDECEC"} fg={p.status === "active" ? "#18794E" : "#C0362C"}>{p.status}</Pill>
            <button className={btn} onClick={() => edit(p)}>Edit</button>
            <button className={btn} disabled={busy} onClick={() => confirm("Reset the password? They are signed out everywhere.") && run(() => opResetPassword(p.id), (d) => { setSecret({ title: `New password for ${p.orgName}`, password: d.password }); })}>Reset password</button>
            <button className={btn} disabled={busy} onClick={() => run(() => opSetStatus(p.id, p.status === "active" ? "suspended" : "active"))}>{p.status === "active" ? "Suspend" : "Reactivate"}</button>
          </>}>
          <Team p={p} month={data.month} />
        </Panel>
      ))}
    </>
  );
}

function Team({ p, month }: { p: P; month: string }) {
  const { run, busy } = useRun();
  const [pool, setPool] = useState<{ id: string; name: string; empNo: string }[] | null>(null), [pick, setPick] = useState("");
  const [t, setT] = useState<Record<string, string>>({}), [m, setM] = useState(month);
  return (
    <div className="p-4 flex flex-col gap-3">
      <div className="flex gap-2 items-end flex-wrap">
        <label className={lbl}>Target month<input className={fieldCls} type="month" value={m} onChange={(e) => setM(e.target.value)} /></label>
        {pool === null ? <button className={btn} onClick={() => run(() => opAssignable(), (d) => { setPool(d); })}>Add an employee…</button> : (
          <>
            <label className={lbl}>Employee<select className={fieldCls} value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Choose…</option>{pool.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.empNo})</option>)}</select></label>
            <button className={btnPrimary} disabled={busy || !pick} onClick={() => run(() => opAssign(p.id, pick), () => { setPool(null); setPick(""); })}>Assign</button>
          </>
        )}
      </div>
      {p.team.length === 0 ? <Empty>No employees assigned yet.</Empty> : (
        <table className="w-full text-[13.5px]"><thead><tr className="text-muted text-[12px]"><th className={th}>Employee</th><th className={th}>Target for the month (₹, before GST)</th><th className={th}></th></tr></thead>
          <tbody>{p.team.map((e) => (
            <tr key={e.id}><td className={td}><b>{e.name}</b> <span className="text-muted">{e.empNo}</span></td>
              <td className={td}><div className="flex gap-2 items-center"><input className={fieldCls + " !w-[140px]"} inputMode="numeric" placeholder="e.g. 100000" value={t[e.id] ?? ""} onChange={(ev) => setT({ ...t, [e.id]: ev.target.value })} />
                <button className={btn} disabled={busy || !t[e.id]} onClick={() => run(() => opSetTarget(p.id, e.id, m, Number(t[e.id])), () => { setT({ ...t, [e.id]: "" }); })}>Set</button>
                {m === month && e.targetPaise !== null && <span className="text-muted text-[12.5px]">now {rupees(e.targetPaise)}</span>}</div></td>
              <td className={td + " text-right"}><button className={btn} disabled={busy} onClick={() => confirm(`Release ${e.name} from ${p.orgName}?`) && run(() => opRelease(p.id, e.id))}>Release</button></td></tr>))}</tbody></table>
      )}
    </div>
  );
}

function Statements({ data }: { data: Data }) {
  const { run, busy } = useRun();
  const [pid, setPid] = useState(data.partners[0]?.id ?? ""), [month, setMonth] = useState(prevMonth(data.month));
  const [adj, setAdj] = useState<Record<string, { r: string; n: string }>>({}), [ref, setRef] = useState<Record<string, string>>({});
  return (
    <>
      <Panel title="Prepare a monthly statement" sub="Built from the month’s verified conversions (GST taken out of what customers paid). Enter refunds, chargebacks and unpaid amounts per employee, then issue it. Due within 7 working days after month-end.">
        <div className="p-4 flex gap-2 items-end flex-wrap">
          <label className={lbl}>Partner<select className={fieldCls} value={pid} onChange={(e) => setPid(e.target.value)}>{data.partners.map((p) => <option key={p.id} value={p.id}>{p.orgName}</option>)}</select></label>
          <label className={lbl}>Month<input className={fieldCls} type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></label>
          <button className={btnPrimary} disabled={busy || !pid} onClick={() => run(() => opPrepareStatement(pid, month))}>Prepare / refresh draft</button>
        </div>
      </Panel>
      {data.statements.length === 0 && <Panel><Empty>No statements yet.</Empty></Panel>}
      {data.statements.map((s) => {
        const editable = s.status === "draft" || s.status === "disputed";
        return (
          <Panel key={s.id} title={<>{s.org} · {monthLabel(s.month)}</>} sub={`Eligible ${rupees(s.eligiblePaise)} → incentive ${rupees(s.grossPaise)} @ ${s.ratePct}% − TDS ${rupees(s.tdsPaise)} = net ${rupees(s.netPaise)}`}
            right={<Pill bg={ST_TONE[s.status][0]} fg={ST_TONE[s.status][1]}>{STATEMENT_STATUS[s.status]}</Pill>}>
            <table className="w-full text-[13px]"><thead><tr className="text-muted text-[12px]"><th className={th}>Employee</th><th className={th + " text-right"}>Target</th><th className={th + " text-right"}>Collected</th><th className={th + " text-right"}>Sales ex GST</th><th className={th + " text-right"}>Refunds / adj.</th><th className={th + " text-right"}>Eligible</th></tr></thead>
              <tbody>{s.lines.map((l) => {
                const a = adj[s.id + l.staffId];
                return (
                  <tr key={l.staffId}><td className={td}><b>{l.name}</b></td><td className={td + " text-right"}>{rupees(l.targetPaise)}</td><td className={td + " text-right"}>{rupees(l.collectedPaise)}</td><td className={td + " text-right"}>{rupees(l.salesPaise)}</td>
                    <td className={td + " text-right"}>{editable ? (
                      <div className="flex gap-1.5 justify-end items-center">
                        <input className={fieldCls + " !w-[90px] text-right"} inputMode="decimal" placeholder={String(l.refundPaise / 100)} value={a?.r ?? ""} onChange={(e) => setAdj({ ...adj, [s.id + l.staffId]: { r: e.target.value, n: a?.n ?? l.note } })} />
                        <input className={fieldCls + " !w-[140px]"} placeholder="note" value={a?.n ?? l.note} onChange={(e) => setAdj({ ...adj, [s.id + l.staffId]: { r: a?.r ?? "", n: e.target.value } })} />
                        <button className={btn} disabled={busy || !a} onClick={() => run(() => opAdjustStatement(s.id, l.staffId, Number(a.r === "" ? l.refundPaise / 100 : a.r), a.n))}>Save</button>
                      </div>) : rupees(l.refundPaise)}</td>
                    <td className={td + " text-right"}><b>{rupees(l.eligiblePaise)}</b></td></tr>
                );
              })}</tbody></table>
            <div className="p-4 flex gap-2 items-center flex-wrap">
              {s.disputeNote && <div className="basis-full text-[13px] bg-[#FDECEC] text-[#C0362C] rounded-lg px-3 py-2"><b>Partner’s discrepancy:</b> {s.disputeNote}. Fix the figures, refresh the draft, then issue again.</div>}
              {editable && <button className={btnPrimary} disabled={busy} onClick={() => run(() => opIssueStatement(s.id))}>Issue to partner</button>}
              {(s.status === "reviewed" || s.status === "issued") && <button className={btnPrimary} disabled={busy} onClick={() => run(() => opApproveStatement(s.id))}>Verify against payment records</button>}
              {s.status === "invoiced" && <><span className="text-[13px]">Invoice <b>{s.invoiceNo}</b> · pay by <b>{s.dueDate}</b></span><input className={fieldCls + " !w-[200px]"} placeholder="Payment reference / UTR" value={ref[s.id] ?? ""} onChange={(e) => setRef({ ...ref, [s.id]: e.target.value })} /><button className={btnPrimary} disabled={busy} onClick={() => run(() => opMarkPaid(s.id, ref[s.id] ?? ""))}>Mark paid</button></>}
              {s.status === "paid" && <span className="text-[13px] text-[#18794E]">Paid · ref {s.paymentRef}</span>}
            </div>
          </Panel>
        );
      })}
    </>
  );
}

function Issues({ data }: { data: Data }) {
  const { run, busy } = useRun();
  const [r, setR] = useState<Record<string, string>>({});
  return (
    <Panel title="Issues, coaching and training records" sub="Escalations need your reply. Termination, salary changes and disciplinary action stay with Medoro HR.">
      {data.notes.length === 0 ? <Empty>Nothing from partners yet.</Empty> : data.notes.map((n) => (
        <div key={n.id} className="px-4 py-3 border-t border-[#F1F3F4] first:border-t-0">
          <div className="flex gap-2 items-center flex-wrap"><Pill bg={n.kind === "escalation" ? "#FDECEC" : "#EAF0FC"} fg={n.kind === "escalation" ? "#C0362C" : "#2459C9"}>{n.kind.replace("_", " ")}</Pill><b>{n.title}</b><span className="text-muted text-[12.5px]">{n.org}{n.who ? " · " + n.who : ""} · {fmtDay(n.at)}</span></div>
          {n.body && <p className="text-[13.5px] mt-1.5 whitespace-pre-wrap">{n.body}</p>}
          {n.kind === "escalation" && (n.status === "closed" ? <p className="text-[13px] text-[#18794E] mt-1.5">Replied: {n.reply}</p> : (
            <div className="flex gap-2 mt-2"><input className={fieldCls} placeholder="Your reply to the partner" value={r[n.id] ?? n.reply} onChange={(e) => setR({ ...r, [n.id]: e.target.value })} />
              <button className={btnPrimary} disabled={busy || !(r[n.id] ?? n.reply)} onClick={() => run(() => opReplyNote(n.id, r[n.id] ?? n.reply, true))}>Reply &amp; close</button></div>))}
        </div>
      ))}
    </Panel>
  );
}

function Applications({ data }: { data: Data }) {
  const { run, busy } = useRun();
  const [note, setNote] = useState<Record<string, string>>({});
  const [secret, setSecret] = useState<{ title: string; code?: string; password: string } | null>(null);
  const tone: Record<string, [string, string]> = { new: ["#FEF3DC", "#94570A"], contacted: ["#EAF0FC", "#2459C9"], converted: ["#E8F6EF", "#18794E"], rejected: ["#EEF0F2", "#3D454D"] };
  return (
    <div className="flex flex-col gap-4">
      {secret && <Secret title={secret.title} secret={secret} onClose={() => setSecret(null)} />}
      <Panel title="Applications from the website" sub="People who applied at /operating-partner/apply. Approving creates the partner account (agree the services agreement first, then fill in its terms under Partners & teams).">
        {data.applications.length === 0 ? <Empty>No applications yet.</Empty> : data.applications.map((a) => (
          <div key={a.id} className="px-4 py-3 border-t border-[#F1F3F4] first:border-t-0 flex flex-col gap-1.5">
            <div className="flex gap-2 items-center flex-wrap"><b>{a.orgName}</b><span className="text-muted text-[12.5px]">{a.orgType} · team of {a.teamSize}{a.city || a.state ? ` · ${[a.city, a.state].filter(Boolean).join(", ")}` : ""} · {fmtDay(a.at)}</span><Pill bg={(tone[a.status] ?? tone.new)[0]} fg={(tone[a.status] ?? tone.new)[1]}>{a.status}</Pill></div>
            <p className="text-[13px] m-0">{a.repName}{a.designation ? `, ${a.designation}` : ""} · <a className="underline" href={`tel:${a.phone}`}>{a.phone}</a> · <a className="underline" href={`mailto:${a.email}`}>{a.email}</a></p>
            {a.experience && <p className="text-[13px] m-0"><b>Experience:</b> {a.experience}</p>}
            {a.message && <p className="text-[13px] m-0"><b>Message:</b> {a.message}</p>}
            {a.status === "converted" ? <p className="text-[13px] text-muted m-0">Partner account created{a.decidedBy ? ` by ${a.decidedBy}` : ""}.</p> : (
              <div className="flex gap-2 flex-wrap">
                <input className={fieldCls} placeholder="Note (optional)" value={note[a.id] ?? a.note} onChange={(e) => setNote({ ...note, [a.id]: e.target.value })} />
                <button className={btnPrimary} disabled={busy} onClick={() => run(() => opConvertApplication(a.id), (r) => setSecret({ title: `Partner created for ${a.orgName}`, code: (r as { code: string }).code, password: (r as { password: string }).password }))}>Approve & create account</button>
                {a.status === "new" && <button className={btn} disabled={busy} onClick={() => run(() => opDecideApplication(a.id, "contacted", note[a.id] ?? ""))}>Mark contacted</button>}
                {a.status !== "rejected" && <button className={btn} disabled={busy} onClick={() => run(() => opDecideApplication(a.id, "rejected", note[a.id] ?? ""))}>Not selected</button>}
              </div>
            )}
          </div>
        ))}
      </Panel>
    </div>
  );
}

function Candidates({ data }: { data: Data }) {
  const { run, busy } = useRun();
  const [note, setNote] = useState<Record<string, string>>({});
  return (
    <Panel title="Candidates recommended by partners" sub="Approving puts the candidate in HRMS Recruitment at the interview stage; HR still issues the offer and appointment letter.">
      {data.candidates.length === 0 ? <Empty>No recommendations yet.</Empty> : data.candidates.map((c) => (
        <div key={c.id} className="px-4 py-3 border-t border-[#F1F3F4] first:border-t-0 flex flex-col gap-1.5">
          <div className="flex gap-2 items-center flex-wrap"><b>{c.name}</b><span className="text-muted text-[12.5px]">{c.role} · {c.phone} {c.email} · from {c.org} · scores {c.scores.join("/")} of 5</span><Pill bg={c.status === "recommended" ? "#FEF3DC" : c.status === "rejected" ? "#FDECEC" : "#E7F6EE"} fg={c.status === "recommended" ? "#94570A" : c.status === "rejected" ? "#C0362C" : "#18794E"}>{c.status}</Pill></div>
          {(c.mockCall || c.evaluation) && <p className="text-[13px] m-0">{c.mockCall && <>Mock call: {c.mockCall}. </>}{c.evaluation}</p>}
          {c.status === "recommended" ? (
            <div className="flex gap-2"><input className={fieldCls} placeholder="Note to the partner (optional)" value={note[c.id] ?? ""} onChange={(e) => setNote({ ...note, [c.id]: e.target.value })} />
              <button className={btnPrimary} disabled={busy} onClick={() => run(() => opDecideCandidate(c.id, true, note[c.id] ?? ""))}>Approve</button>
              <button className={btn} disabled={busy} onClick={() => run(() => opDecideCandidate(c.id, false, note[c.id] ?? ""))}>Not selected</button></div>
          ) : c.decisionNote && <p className="text-[13px] text-muted m-0">{c.decisionNote}</p>}
        </div>
      ))}
    </Panel>
  );
}
