"use client";

import { useState } from "react";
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

  async function run() {
    if (linked && !window.confirm("Remove this local sandbox link? This leaves the ABHA account and any manually entered details unchanged.")) return;
    const request = linked ? { action: "unlink", confirmed: true }
      : stage === "send" ? { action: "send", number: value.trim(), consent, method, address: method === "abha-address" ? address : undefined }
      : stage === "verify" ? { action: "verify", challenge, otp: value.trim() } : { action: "status" };
    setBusy(true);
    setError("");
    setValue("");
    setConsent(false);
    setAddress("");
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
      setStage(result.changed ? "changed" : result.linked ? "linked" : result.challenge ? "verify" : "send");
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
          <Select value={method} onChange={e => setMethod(e.target.value)}>
            <option value="mobile">Saved mobile number</option>
            <option value="abha-number">ABHA number</option>
            <option value="abha-address">ABHA address</option>
          </Select>
        </Field>
        {method === "abha-address" && <Field label="Sandbox ABHA address"><Input autoComplete="off" placeholder="address@sbx" value={address} onChange={e => setAddress(e.target.value)} /></Field>}
        <Field label="Test ABHA number"><Input autoComplete="off" value={value} onChange={e => setValue(e.target.value)} maxLength={17} /></Field>
        <label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> The participant agrees to mobile verification and storing a local sandbox link.</label>
      </>}
      {stage === "verify" && <Field label="Six-digit mobile OTP"><Input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value} onChange={e => setValue(e.target.value)} /></Field>}
      <div role="status">{busy ? "Checking…" : stage === "changed" ? "Saved details changed. Remove the old link before verifying again." : linked ? "Verified in sandbox · Local link active" : error}</div>
      <Button className="justify-self-start" disabled={busy || (stage === "send" && (!consent || !value || (method === "abha-address" && !address))) || (stage === "verify" && value.length !== 6)} onClick={run}>
        {linked ? "Remove local link" : stage === "send" ? "Send mobile OTP" : stage === "verify" ? "Verify and link" : "Check ABHA link"}
      </Button>
    </section>
  );
}
