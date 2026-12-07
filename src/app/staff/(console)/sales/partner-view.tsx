"use client";
import { useEffect, useRef, useState } from "react";
import { Copy, MessageCircle, ShieldCheck } from "lucide-react";
import { CUSTOMER_STATUS, SALE_STATUS, product, rupees } from "@/staff/constants";
import { useToast } from "@/components/ui/toast";
import { savePartnerKyc, uploadPartnerAddressDoc } from "../../actions";
import { Empty, Kpi, Panel, Pill, btn, btnPrimary, fieldCls, fmtDay, lbl, td, th, useRun } from "../ui";
import { Leaderboard, type Boards } from "../leaderboard";

type PartnerIdentity = {
  configured: boolean;
  readiness: {
    partnerApproved: boolean;
    complianceConfirmed: boolean;
    readyForLiveActivation: boolean;
  };
  declaredAddress: string;
  aadhaarLast4: string;
  aadhaarVerified: boolean;
  aadhaarIssuerId: string;
  aadhaarSignatureValid: boolean;
  panMasked: string;
  panStatus: string;
  addressStatus: string;
  altProofUploaded: boolean;
  altProofVerified: boolean;
  overallStatus: string;
};

type Sale = { id: string; date: string; pharmacy: string; product: string; cycle: string; type: string; status: string; amount: number; commission: number; rate: number };
type Pharmacy = { id: string; name: string; joined: string; status: string; plan: string; renewsOn: string | null };
const SC: Record<string, [string, string]> = { pending: ["#FDF2E1", "#94570A"], verified: ["#EAF0FC", "#2459C9"], processing: ["#EAF0FC", "#2459C9"], paid: ["#E7F6EE", "#18794E"], rejected: ["#FDECEC", "#C0362C"] };
const PS: Record<string, [string, string]> = { trial: ["#FDF2E1", "#94570A"], active: ["#E7F6EE", "#18794E"], grace: ["#FDECEC", "#C0362C"], cancelled: ["#F2F4F5", "#6B737B"] };

/** Reference partner dashboard: share link, DigiLocker KYC, referred pharmacies and earnings. */
export function PartnerView({ name, code, link, sales, pharmacies, boards, bank, month, identity }: { name: string; code: string | null; link: string; sales: Sale[]; pharmacies: Pharmacy[]; boards: Boards; bank: string | null; month: string; identity: PartnerIdentity }) {
  const toast = useToast();
  const { run, busy } = useRun();
  const [declaredAddress, setDeclaredAddress] = useState(identity.declaredAddress);
  const [pan, setPan] = useState("");
  const [consent, setConsent] = useState(false);
  const [dlNotice, setDlNotice] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const addrFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const dl = q.get("digilocker");
    if (!dl) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDlNotice(
      dl === "verified"
        ? { tone: "ok", text: "Identity and current address verified via API Setu DigiLocker." }
        : dl === "needs_address_proof"
          ? { tone: "warn", text: q.get("why") || "Declared current address differs from Aadhaar. Upload alternative current-address proof below." }
          : dl === "denied"
            ? { tone: "warn", text: "DigiLocker consent was not granted." }
            : { tone: "warn", text: q.get("why") || "DigiLocker check needs review." },
    );
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  const live = sales.filter((x) => x.status !== "rejected");
  const thisMonth = live.filter((x) => x.date.startsWith(month)).reduce((a, x) => a + x.commission, 0);
  const total = live.reduce((a, x) => a + x.commission, 0);
  const ready = live.filter((x) => x.status === "verified").reduce((a, x) => a + x.commission, 0);
  const paying = pharmacies.filter((p) => p.status === "active").length;
  const share = `Try Medoro, the pharmacy billing and stock app. 7-day free trial, no card needed: ${link}`;
  const copy = (text: string, what: string) => { navigator.clipboard?.writeText(text); toast(`${what} copied`, "green"); };

  return (
    <>
      <div className="grid gap-3 grid-cols-2 min-[1100px]:grid-cols-4">
        <Kpi l="Earned this month" v={rupees(thisMonth)} d={new Date(month + "-01T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" })} c="#0B5E5B" />
        <Kpi l="Total earned" v={rupees(total)} d="Since you joined" />
        <Kpi l="Ready for payout" v={rupees(ready)} d={bank ? `Paid monthly to ${bank}` : "Add your bank account in Payouts"} c="#94570A" />
        <Kpi l="Pharmacies referred" v={String(pharmacies.length)} d={`${paying} paying`} />
      </div>

      <Panel title={`Your referral code, ${name.split(" ")[0]}`} sub="Pharmacies that sign up with your code or link are yours. You earn on their first payment and every renewal.">
        <div className="p-4 flex flex-col gap-3">
          <div className="flex gap-2 items-center flex-wrap">
            <span className="font-mono text-[22px] font-semibold tracking-[.06em] text-teal bg-teal-tint border border-teal-line rounded-lg px-3.5 py-1.5">{code ?? "—"}</span>
            {code ? <button className={btn} onClick={() => copy(code, "Code")}><Copy size={14} />Copy code</button> : null}
          </div>
          <div className="flex gap-2 items-center flex-wrap text-[13.5px]">
            <span className="font-mono text-[12.5px] bg-[#F7F8F9] border border-[#EEF0F2] rounded-md px-2.5 py-1.5 break-all">{link}</span>
            <button className={btn} onClick={() => copy(link, "Link")}><Copy size={14} />Copy link</button>
            <a className={btn + " no-underline"} href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer"><MessageCircle size={14} className="text-[#146C43]" />Share on WhatsApp</a>
          </div>
          <div className="text-[12.5px] text-muted">The link opens sign-up with your code already filled in. Pharmacies can also type the code when they create their account.</div>
        </div>
      </Panel>

      <Panel
        title="Identity & Current Address Verification (API Setu · DigiLocker)"
        sub="Exclusively for MEDORO reference partners. Consented OAuth + PKCE retrieves only authorised OpenID/profile/address/issued docs, revokes tokens immediately, and never uses an older Aadhaar address alone as current residence."
        right={
          <Pill bg={identity.overallStatus === "verified" ? "#E7F6EE" : identity.overallStatus === "needs_address_proof" ? "#FDECEC" : "#FDF2E1"} fg={identity.overallStatus === "verified" ? "#18794E" : identity.overallStatus === "needs_address_proof" ? "#C0362C" : "#94570A"}>
            {identity.overallStatus === "verified" ? "Verified" : identity.overallStatus === "needs_address_proof" ? "Address proof needed" : "Pending"}
          </Pill>
        }
      >
        <div className="p-4 flex flex-col gap-3 text-[13.5px]">
          {dlNotice ? (
            <div className={`rounded-lg px-3 py-2 text-[13px] ${dlNotice.tone === "ok" ? "bg-[#E7F6EE] text-[#18794E]" : "bg-[#FDF2E1] text-[#94570A]"}`}>
              {dlNotice.text}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2 items-center text-[12.5px] text-muted">
            <ShieldCheck size={15} className="text-teal" />
            <span>Aadhaar: {identity.aadhaarVerified ? `Verified (XXXX XXXX ${identity.aadhaarLast4})` : "Not verified"}</span>
            <span>· Address check: {identity.addressStatus}</span>
            <span>· PAN (optional): {identity.panMasked ? `${identity.panMasked} (${identity.panStatus})` : "Omitted (optional)"}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={lbl}>
              Declared current residential address
              <textarea className={fieldCls} rows={2} value={declaredAddress} onChange={(e) => setDeclaredAddress(e.target.value)} placeholder="House/Flat, Street, Locality, City, State, 6-digit PIN" />
            </label>
            <label className={lbl}>
              PAN (optional — leave blank if unavailable)
              <input className={fieldCls + " font-mono uppercase"} value={pan} onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} placeholder={identity.panMasked || "Optional"} />
            </label>
          </div>
          <label className="flex items-start gap-2 text-[12.5px] text-ink-2">
            <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>I consent to Medoro checking only authorised DigiLocker profile, address, and issued document records via API Setu.</span>
          </label>
          <div className="flex flex-wrap gap-2 items-center">
            <button
              type="button"
              disabled={busy}
              className={btn}
              onClick={() => run(() => savePartnerKyc({ declaredAddress, pan, consent }))}
            >
              Save address & consent
            </button>
            {identity.configured ? (
              <>
                {/* Server OAuth redirect route to DigiLocker; plain anchor intentional */}
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a
                  href={consent && identity.declaredAddress ? "/staff/digilocker/start?consent=1" : "#"}
                onClick={(e) => {
                  if (!consent || !identity.declaredAddress) {
                    e.preventDefault();
                    toast("Tick consent and click Save address first.", "red");
                  }
                }}
                className={btnPrimary + " no-underline"}
              >
                Verify with DigiLocker (API Setu)
              </a>
              </>
            ) : (
              <span className="text-[12px] text-muted">DigiLocker credentials / API Setu approval not active on this environment yet.</span>
            )}
          </div>
          {identity.addressStatus === "mismatch" || identity.altProofUploaded ? (
            <div className="border-t border-[#EEF0F2] pt-3 flex flex-wrap gap-2 items-end">
              <label className={lbl + " flex-1 min-w-[220px]"}>
                Alternative current-address proof (required when DigiLocker Aadhaar address differs)
                <input ref={addrFileRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="text-[12.5px]" />
              </label>
              <button
                type="button"
                disabled={busy}
                className={btn}
                onClick={() => {
                  const f = addrFileRef.current?.files?.[0];
                  if (!f) return toast("Choose an address proof PDF/JPG/PNG first.", "red");
                  const fd = new FormData();
                  fd.set("file", f);
                  run(() => uploadPartnerAddressDoc(fd), () => { if (addrFileRef.current) addrFileRef.current.value = ""; });
                }}
              >
                Upload current-address proof
              </button>
            </div>
          ) : null}
        </div>
      </Panel>

      <Leaderboard boards={boards} />

      <Panel title="Pharmacies you referred" sub="Trial means they haven’t paid yet; you earn once they do.">
        {pharmacies.length ? (
          <div className="overflow-auto tbl-scroll"><table className="w-full border-collapse min-w-[560px] text-[13.5px]">
            <thead><tr className="bg-[#FAFBFB] text-muted text-[12px]"><th className={th}>Pharmacy</th><th className={th}>Joined</th><th className={th}>Plan</th><th className={th}>Status</th></tr></thead>
            <tbody>{pharmacies.map((p) => (
              <tr key={p.id}>
                <td className={td + " font-semibold"}>{p.name}</td>
                <td className={td + " whitespace-nowrap"}>{fmtDay(p.joined)}</td>
                <td className={td}>{p.plan || "—"}{p.renewsOn ? <div className="text-[12px] text-muted">until {fmtDay(p.renewsOn)}</div> : null}</td>
                <td className={td}><Pill bg={(PS[p.status] ?? PS.trial)[0]} fg={(PS[p.status] ?? PS.trial)[1]}>{CUSTOMER_STATUS[p.status as keyof typeof CUSTOMER_STATUS] ?? p.status}</Pill></td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty>No pharmacies yet. Share your link with pharmacies you visit.</Empty>}
      </Panel>

      <Panel title="Your earnings" sub="Recorded automatically when a referred pharmacy pays online. Paid out monthly after 2% TDS.">
        {sales.length ? (
          <div className="overflow-auto tbl-scroll"><table className="w-full border-collapse min-w-[720px] text-[13.5px]">
            <thead><tr className="bg-[#FAFBFB] text-muted text-[12px]"><th className={th}>Date</th><th className={th}>Pharmacy</th><th className={th}>Plan</th><th className={th + " text-right"}>Paid (before GST)</th><th className={th + " text-right"}>Your earning</th><th className={th}>Status</th></tr></thead>
            <tbody>{sales.map((x) => {
              const p = product(x.product);
              return (
                <tr key={x.id}>
                  <td className={td + " whitespace-nowrap"}>{fmtDay(x.date)}</td>
                  <td className={td + " font-semibold"}>{x.pharmacy}</td>
                  <td className={td}>{p.name}{x.cycle === "y" ? " · yearly" : " · monthly"} · {x.type === "new" ? "First payment" : "Renewal"}</td>
                  <td className={td + " text-right tnum"}>{rupees(x.amount)}</td>
                  <td className={td + " text-right tnum font-semibold text-teal"}>{rupees(x.commission)}<div className="text-[11px] text-muted font-normal">{x.rate}%</div></td>
                  <td className={td}><Pill bg={SC[x.status][0]} fg={SC[x.status][1]}>{x.status === "verified" ? "Ready for payout" : SALE_STATUS[x.status as keyof typeof SALE_STATUS]}</Pill></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        ) : <Empty>No earnings yet. You earn as soon as a pharmacy you referred pays for a plan.</Empty>}
      </Panel>
    </>
  );
}
