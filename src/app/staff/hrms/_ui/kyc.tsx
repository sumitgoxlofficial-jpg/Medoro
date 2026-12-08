"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { kycStatus, saveKyc, skipKyc, uploadDoc } from "../actions";
import { Card, Field, Pill, btnCls, inputCls, primaryCls, useRun } from "./kit";

type Status = NonNullable<Awaited<ReturnType<typeof kycStatus>> extends infer R ? (R extends { ok: true; data: infer D } ? D : never) : never>;

const Tick = ({ done }: { done: boolean }) => (
  <span className={`inline-flex size-5 rounded-full items-center justify-center flex-none ${done ? "bg-[#0B5E5B] text-white" : "bg-[#E2E8F0] text-[#94A3B8]"}`}>
    {done ? <Check size={12} /> : null}
  </span>
);

/**
 * Employee identity & current-address verification via MEDORO's registered API Setu / DigiLocker AuthPartner flow.
 * - Aadhaar: verified with DigiLocker OAuth + PKCE or HR card check
 * - Current address: compared against consented DigiLocker address; mismatch requires alternative current-address proof
 * - PAN: OPTIONAL (verified automatically via DigiLocker / PAN check only if supplied; absent PAN does not block KYC)
 */
export function KycStep() {
  const { run, busy, toast } = useRun();
  const router = useRouter();
  const [st, setSt] = useState<Status | null>(null);
  const [aadhaar, setAadhaar] = useState("");
  const [pan, setPan] = useState("");
  const [declaredAddress, setDeclaredAddress] = useState("");
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const aFile = useRef<HTMLInputElement>(null);
  const pFile = useRef<HTMLInputElement>(null);
  const addrFile = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await kycStatus();
    if (r.ok) {
      setSt(r.data);
      if (r.data.address.declared) setDeclaredAddress((prev) => prev || r.data.address.declared);
    }
  }, []);

  useEffect(() => {
    void (async () => { await load(); })();
  }, [load]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const r = q.get("digilocker");
    if (!r) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNotice(
      r === "verified"
        ? { tone: "ok", text: "Identity and current address verified through API Setu DigiLocker." }
        : r === "needs_address_proof"
          ? { tone: "warn", text: q.get("why") || "Your declared current address differs from your DigiLocker Aadhaar address. Upload alternative current-address proof below." }
          : r === "review"
            ? { tone: "warn", text: (q.get("why") || "We could not match your DigiLocker record.") + " Check your details or upload proof below for HR review." }
            : r === "denied"
              ? { tone: "warn", text: "You did not grant DigiLocker consent. You can try again, or upload proof documents for HR." }
              : { tone: "warn", text: q.get("why") || "DigiLocker verification could not complete. Try again or upload proof documents." },
    );
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const submitAll = () => {
    const af = aFile.current?.files?.[0];
    const pf = pFile.current?.files?.[0];
    const adf = addrFile.current?.files?.[0];
    const addrChanged = !!declaredAddress.trim() && declaredAddress.trim() !== (st?.address.declared ?? "");
    if (!aadhaar && !pan && !addrChanged && !af && !pf && !adf) {
      return toast("Enter your Aadhaar number / current address or attach proof first, or tap Skip for now.", "red");
    }
    run(
      async () => {
        if (aadhaar || pan || addrChanged) {
          const r = await saveKyc({
            aadhaar,
            pan,
            declaredAddress: addrChanged ? declaredAddress : undefined,
            consent,
          });
          if (!r.ok) return r;
        }
        for (const [kind, f] of [["Aadhaar card", af], ["PAN card", pf], ["Address proof", adf]] as const) {
          if (!f) continue;
          const fd = new FormData();
          fd.set("kind", kind);
          fd.set("file", f);
          const r = await uploadDoc(fd);
          if (!r.ok) return r;
        }
        return { ok: true as const, data: null, message: "Saved." };
      },
      () => {
        setAadhaar("");
        setPan("");
        if (aFile.current) aFile.current.value = "";
        if (pFile.current) pFile.current.value = "";
        if (addrFile.current) addrFile.current.value = "";
        void load().then(() => router.refresh());
      },
    );
  };

  if (!st) return <Card title="Identity & address verification" pad><div className="text-[13px] text-[#64748B]">Loading…</div></Card>;
  const aadhaarProof = st.aadhaar.digilocker || st.aadhaar.doc !== "none";
  const addressReady = st.address.status === "matched" || st.address.status === "alt_proof_verified" || st.address.doc !== "none";

  return (
    <Card
      title="Verify your identity"
      sub="Medoro uses registered API Setu / DigiLocker consent for employees. Aadhaar is required; PAN is optional; current address is verified separately from Aadhaar."
      pad
    >
      <div className="flex flex-col gap-4">
        {st.note ? <div role="alert" className="text-[13px] rounded-lg px-3 py-2 bg-[#FDECEA] text-[#B3261E]"><strong>HR sent this back.</strong> {st.note} Fix it below and carry on.</div> : null}
        {notice ? <div role="status" className={`text-[13px] rounded-lg px-3 py-2 ${notice.tone === "ok" ? "bg-[#D6F3EF] text-[#0B5E5B]" : "bg-[#FEF3C7] text-[#92400E]"}`}>{notice.text}</div> : null}

        <section className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2"><Tick done={st.aadhaar.entered && !!st.address.declared} /><strong className="text-[14px]">1. Identity details & declared current address</strong></div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Field label="Aadhaar number (required)" hint={st.aadhaar.entered ? `Saved: ${st.aadhaar.masked}. Type a new one only to change it.` : "12 digits — stored encrypted"}>
              <input className={inputCls} inputMode="numeric" autoComplete="off" placeholder={st.aadhaar.entered ? st.aadhaar.masked : "1234 5678 9012"} value={aadhaar} onChange={(e) => setAadhaar(e.target.value.replace(/[^\d ]/g, "").slice(0, 14))} />
            </Field>
            <Field label="PAN (optional)" hint={st.pan.entered ? `Saved: ${st.pan.masked}. Leave blank if you do not have PAN.` : "Optional — e.g. ABCDE1234F"}>
              <input className={inputCls} autoComplete="off" placeholder={st.pan.entered ? st.pan.masked : "Optional"} value={pan} onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} />
            </Field>
          </div>
          <Field label="Declared current residential address" hint="Compared deterministically against your DigiLocker address; an older Aadhaar address alone never counts as current residence.">
            <textarea className={inputCls} rows={2} placeholder="House/Flat, Street, Locality, City, State, 6-digit PIN" value={declaredAddress} onChange={(e) => setDeclaredAddress(e.target.value)} />
          </Field>
          <label className="flex items-start gap-2 text-[12.5px] text-[#475569]">
            <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>I consent to Medoro verifying only authorised identity, profile, address, and issued document attributes via API Setu / DigiLocker. Access tokens are revoked immediately after verification.</span>
          </label>
        </section>

        <section className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Tick done={aadhaarProof} />
            <strong className="text-[14px]">2. API Setu DigiLocker / Aadhaar proof</strong>
            {st.aadhaar.digilocker ? <Pill tone="green">Verified with DigiLocker</Pill> : st.aadhaar.doc === "verified" ? <Pill tone="green">Verified by HR</Pill> : st.aadhaar.doc === "uploaded" ? <Pill tone="amber">Waiting for HR</Pill> : null}
          </div>
          {!st.aadhaar.digilocker ? (
            <>
              {st.digilocker ? (
                <div className="flex items-center gap-3 flex-wrap">
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                  <a className={primaryCls + (st.aadhaar.entered ? "" : " pointer-events-none opacity-50")} href="/staff/hrms/digilocker/start" aria-disabled={!st.aadhaar.entered}>Verify with DigiLocker (API Setu)</a>
                  <span className="text-[12.5px] text-[#64748B]">Consented OAuth + PKCE sign-in on DigiLocker. Scopes limited to OpenID, profile, address, and issued documents.{!st.aadhaar.entered ? " Save your Aadhaar number first." : ""}</span>
                </div>
              ) : null}
              <Field label={st.digilocker ? "Or upload Aadhaar card PDF/photo for HR check" : "Choose your Aadhaar card photo or PDF"}>
                <input ref={aFile} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="text-[12.5px]" aria-label="Aadhaar card file" />
              </Field>
            </>
          ) : (
            <p className="text-[12.5px] text-[#64748B]">Verified via API Setu DigiLocker ({st.aadhaar.issuerId || "UIDAI"}). No raw Aadhaar file retained.</p>
          )}
        </section>

        <section className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Tick done={addressReady} />
            <strong className="text-[14px]">3. Current-address verification</strong>
            {st.address.status === "matched" ? <Pill tone="green">Matches DigiLocker address</Pill> : st.address.status === "alt_proof_verified" ? <Pill tone="green">Alternative proof verified</Pill> : st.address.needsAlternativeProof ? <Pill tone="red">Address differs — proof required</Pill> : st.address.doc === "uploaded" ? <Pill tone="amber">Waiting for HR</Pill> : null}
          </div>
          {(st.address.needsAlternativeProof || !addressReady) ? (
            <Field label={st.address.needsAlternativeProof ? "Upload alternative current-address proof (utility bill, rent agreement, bank statement)" : "Optional current-address proof (if different from Aadhaar)"}>
              <input ref={addrFile} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="text-[12.5px]" aria-label="Address proof file" />
            </Field>
          ) : null}
        </section>

        <section className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Tick done={!st.pan.entered || st.pan.verified || st.pan.doc !== "none"} />
            <strong className="text-[14px]">4. PAN (optional)</strong>
            {!st.pan.entered && st.pan.doc === "none" ? <Pill tone="gray">Optional — omitted</Pill> : st.pan.verified ? <Pill tone="green">Verified</Pill> : st.pan.doc === "uploaded" ? <Pill tone="amber">Waiting for HR</Pill> : null}
          </div>
          {st.pan.entered ? (
            <Field label="PAN card photo or PDF (optional if already verified via DigiLocker)">
              <input ref={pFile} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="text-[12.5px]" aria-label="PAN card file" />
            </Field>
          ) : (
            <p className="text-[12px] text-[#64748B]">PAN is optional. If you enter PAN above, we verify it via DigiLocker Issued Documents or card check.</p>
          )}
        </section>

        <div className="border-t border-[#E2E8F0] pt-3 flex items-center gap-3 flex-wrap">
          <button type="button" className={primaryCls} disabled={busy} onClick={submitAll}>Save and continue</button>
          <button type="button" className={btnCls} disabled={busy} onClick={() => run(() => skipKyc(), () => router.refresh())}>Skip for now</button>
          <span className="text-[12px] text-[#64748B]">Don’t have your documents handy? Skip and add them later.</span>
        </div>
      </div>
    </Card>
  );
}
