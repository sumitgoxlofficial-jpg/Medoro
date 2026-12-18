"use client";

import { useState } from "react";
import { abhaNumber } from "@/lib/abha";
import { Button } from "./ui/button";
import { Field, Input, Select } from "./ui/field";

export function AbdmLink({ product, id }: { product: "hospital" | "pharmacy"; id: string }) {
  const [stage, setStage] = useState<"start" | "send" | "verify" | "linked" | "changed">("start");
  const [method, setMethod] = useState("mobile");
  const [address, setAddress] = useState("");
  const [challenge, setChallenge] = useState("");
  const [value, setValue] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const linked = stage === "linked" || stage === "changed";

  const invalidNumber = !abhaNumber.safeParse(value).success;
  const invalidAddress = method === "abha-address" && !/^[a-z0-9._-]{1,64}@sbx$/i.test(address.trim());
  const invalidOtp = !/^\d{6}$/.test(value);

  function resetInputs() {
    setValue("");
    setAddress("");
    setConsent(false);
    setError("");
    setChallenge("");
  }

  async function run(cancel = false) {
    if (cancel && stage === "send") {
      resetInputs();
      setStage("start");
      return;
    }
    if (linked && !window.confirm("Remove this local sandbox link? This leaves the ABHA account and any manually entered details unchanged.")) return;
    const request = cancel ? { action: "cancel", challenge }
      : linked ? { action: "unlink", confirmed: true }
      : stage === "send" ? { action: "send", number: value.trim(), consent, method, address: method === "abha-address" ? address : undefined }
      : stage === "verify" ? { action: "verify", challenge, otp: value.trim() } : { action: "status" };
    setBusy(true);
    resetInputs();
    try {
      const response = await fetch("/api/abdm/identity", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product, id, ...request }), cache: "no-store" });
      const result = await response.json();
      if (!response.ok) {
        setStage("start");
        setError(result.error || "Request failed. Start again.");
        return;
      }
      setChallenge(result.challenge || "");
      setStage(result.cancelled ? "start" : result.changed ? "changed" : result.linked ? "linked" : result.challenge ? "verify" : "send");
    } catch {
      setStage("start");
      setError("Connect to the internet and check the link status before retrying.");
    } finally { setBusy(false); }
  }

  return (
    <section className="grid gap-2 rounded-xl border border-line p-4 bg-white text-[13px]">
      <h3 className="font-semibold">ABHA · Sandbox only</h3>
      <p className="text-muted">Optional. Use synthetic test records only. The name must match the saved record. Mobile login uses the saved phone. No clinical records are shared.</p>
      {stage === "send" && <>
        <Field label="Mobile OTP lookup">
          <Select value={method} disabled={busy} onChange={e => { resetInputs(); setMethod(e.target.value); }}>
            <option value="mobile">Saved mobile number</option>
            <option value="abha-number">ABHA number</option>
            <option value="abha-address">ABHA address</option>
          </Select>
        </Field>
        {method === "abha-address" && <Field label="Sandbox ABHA address"><Input disabled={busy} autoComplete="off" placeholder="address@sbx" value={address} onChange={e => setAddress(e.target.value)} /></Field>}
        <Field label="Test ABHA number"><Input disabled={busy} autoComplete="off" value={value} onChange={e => setValue(e.target.value)} maxLength={17} /></Field>
        <label><input disabled={busy} type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> The participant agrees to mobile OTP verification and saving a local sandbox link. They can remove the link later.</label>
        <p lang="hi">प्रतिभागी मोबाइल ओटीपी से सत्यापन और सैंडबॉक्स में स्थानीय लिंक सहेजने के लिए सहमत हैं। वे बाद में यह लिंक हटा सकते हैं।</p>
        {value && invalidNumber && <p role="alert">Enter 14 digits, optionally formatted as XX-XXXX-XXXX-XXXX.</p>}
        {address && invalidAddress && <p role="alert">Use a test address ending in @sbx with 1–64 letters, digits, dots, underscores or hyphens before the suffix.</p>}
      </>}
      {stage === "verify" && <Field label="Six-digit mobile OTP"><Input disabled={busy} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value} onChange={e => setValue(e.target.value.replace(/\D/g, ""))} /></Field>}
      <div role="status">{busy ? "Checking…" : stage === "changed" ? "Saved details changed. Remove the old link before verifying again." : linked ? "Verified in sandbox · Local link active" : error}</div>
      <Button type="button" className="justify-self-start" disabled={busy || (stage === "send" && (!consent || invalidNumber || invalidAddress)) || (stage === "verify" && invalidOtp)} onClick={() => run()}>
        {linked ? "Remove local link" : stage === "send" ? "Send mobile OTP" : stage === "verify" ? "Verify and link" : "Check ABHA link"}
      </Button>
      {(stage === "send" || stage === "verify") && <Button type="button" variant="outline" disabled={busy}
        onClick={() => run(true)}>Cancel verification</Button>}
    </section>
  );
}
