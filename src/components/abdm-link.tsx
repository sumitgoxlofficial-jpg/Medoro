"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { abhaNumber, addressRules } from "@/lib/abha";
import { Button } from "./ui/button";
import { Field, Input, Select } from "./ui/field";

const contactFields = ["mobile", "email", "address", "state", "district", "city"] as const;
type Profile = {
  name: string; number: string; address: string; gender: string; birth: string; image: string;
  contact: Record<typeof contactFields[number], string>;
};
type Comparison = { verifiedName: string; suffix: string; localInitial?: string; phoneSuffix?: string };

export function AbdmLink({ product, id }: { product: "hospital" | "pharmacy"; id: string }) {
  const [stage, setStage] = useState<"start" | "send" | "verify" | "linked" | "changed" | "address" | "pick">("start");
  const [review, setReview] = useState<Profile | null>(null);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [canEnrol, setCanEnrol] = useState(false);
  const [communication, setCommunication] = useState(false);
  const [method, setMethod] = useState("mobile");
  const [profiles, setProfiles] = useState<{ suffix: string; initial: string }[]>([]);
  const finding = method === "find";
  const [address, setAddress] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  const rules = addressRules(address);
  const [seconds, setSeconds] = useState(0);
  const [remaining, setRemaining] = useState(2);
  useEffect(() => {
    if (stage !== "verify" || seconds <= 0 || !remaining) return;
    const timer = setTimeout(() => setSeconds(s => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [stage, seconds, remaining]);
  const [challenge, setChallenge] = useState("");
  const [value, setValue] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fetchStatus, setFetchStatus] = useState("");
  const [hiu, setHiu] = useState("");
  const [canHiu, setCanHiu] = useState(false);
  const [care, setCare] = useState("");
  const [contextStatus, setContextStatus] = useState("");
  const [canCare, setCanCare] = useState(false);
  const [linkStatus, setLinkStatus] = useState("");
  const [canRequest, setCanRequest] = useState(false);
  const [year, setYear] = useState("");
  const [gender, setGender] = useState("");
  const linked = stage === "linked" || stage === "changed";

  const enrolling = method === "enrol";
  const aadhaar = (enrolling && !communication) || method.endsWith("-aadhaar");
  const byAddress = method.startsWith("abha-address");
  const otpLabel = aadhaar ? "Aadhaar OTP" : "mobile OTP";
  const invalidNumber = !abhaNumber.safeParse(value).success;
  const invalidAddress = byAddress && !/^[a-z0-9._-]{1,64}@sbx$/i.test(address.trim());
  const invalidOtp = !/^\d{6}$/.test(value);

  function resetInputs() {
    setReview(null);
    setComparison(null);
    setProfiles([]);
    setYear("");
    setGender("");
    setCanRequest(false);
    setLinkStatus("");
    setValue("");
    setAddress("");
    setConsent(false);
    setError("");
    setChallenge("");
  }

  async function run(cancel = false, task?: "status" | "generate-link" | "link-care" | "notify-context" | "init-consent" | "poll-consent" | "fetch-consent" | "resend" | "choose-address" | "skip-address", position?: number) {
    if (cancel && stage === "send") {
      resetInputs();
      setStage("start");
      return;
    }
    if (task === "notify-context" && !window.confirm("Notify the sandbox consent manager of a simulated prescription update? Only the linked references and record type will be sent with the test ABHA address.")) return;
    if (!task && linked && !window.confirm("Remove this local sandbox link? This leaves the ABHA account and any manually entered details unchanged.")) return;
    const request = task === "status" ? { action: "status" }
      : task === "poll-consent" || task === "fetch-consent" ? { action: task }
      : task === "notify-context" ? { action: task, consent: true }
      : task === "init-consent" || task === "link-care" ? { action: task, consent }
      : task === "generate-link" ? { action: task, yearOfBirth: Number(year), gender, consent }
      : task === "choose-address" ? { action: task, local: address, consent, challenge }
      : task === "skip-address" ? { action: task, challenge }
      : task === "resend" ? { action: task, challenge }
      : cancel ? { action: "cancel", challenge }
      : review ? { action: "confirm-mobile", challenge, consent, contact: review.contact }
      : finding && stage === "send" ? { action: "find-mobile", consent }
      : stage === "pick" ? { action: "pick-mobile", challenge, position }
      : finding && stage === "verify" ? { action: "verify-mobile", challenge, otp: value.trim() }
      : enrolling && stage === "send" ? { action: "enrol", consent }
      : enrolling && stage === "verify" ? { action: "enrol-confirm", challenge, otp: value.trim() }
      : linked ? { action: "unlink", confirmed: true }
      : stage === "send" ? { action: "send", number: value.trim(), consent, method, address: byAddress ? address : undefined }
      : stage === "verify" ? { action: "verify", challenge, otp: value.trim() } : { action: "status" };
    setBusy(true);
    if (stage === "address") {
      setError("");
      setConsent(false);
    } else if (task !== "resend") {
      setCommunication(false);
      resetInputs();
    } else {
      setValue("");
      setError("");
    }
    try {
      const response = await fetch("/api/abdm/identity", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product, id, ...request }), cache: "no-store" });
      const result = await response.json();
      if (!response.ok) {
        setStage("start");
        setError(request.action === "enrol-confirm" ? "Enrollment unconfirmed. Check whether an ABHA exists before retrying." : result.error || "Request failed. Start again.");
        return;
      }
      if (result.ambiguous) {
        setStage("send");
        setMethod("abha-number");
        setError("These masked accounts look alike. Verify with the test ABHA number or address instead.");
        return;
      }
      if (result.retryCode || result.review) {
        setChallenge(result.challenge);
        setStage("verify");
        if (result.retryCode) setError("Invalid OTP. Enter the correct code for the selected account.");
        else setReview(result.review);
        return;
      }
      if (result.duplicate) {
        setComparison(result.comparison);
        setStage("start");
        setError("This ABHA already has a local link at this facility. Check the existing record.");
        return;
      }
      if (result.profiles) {
        setProfiles(result.profiles);
        setChallenge(result.challenge || "");
        setStage(result.profiles.length ? "pick" : "send");
        if (!result.profiles.length) setError("No test ABHA found for this mobile. Check the saved number.");
        return;
      }
      if (result.taken) {
        setError("ABHA address already exists. Choose another or continue with your existing address.");
        return;
      }
      if (result.choices) {
        setChoices(result.choices);
        setChallenge(result.challenge);
        setValue(result.number);
        setStage("address");
        return;
      }
      if (result.stopped) {
        setRemaining(0);
        if (task !== "resend") {
          setStage("start");
          setError("Maximum OTP resend attempts reached. Please try again after 30 minutes.");
        }
        return;
      }
      if (result.retrySeconds) {
        setSeconds(result.retrySeconds);
        return;
      }
      if (result.challenge) {
        setSeconds(60);
        setRemaining(result.remaining ?? 2);
      }
      if (result.enrolled) {
        resetInputs();
        setChoices([]);
        setMethod(result.preferredAddress ? "abha-address" : "mobile");
        setAddress(result.preferredAddress || "");
        setValue(result.enrolled.number);
        setStage("send");
        setCanEnrol(false);
        setError(result.suggestionsUnavailable ? "Test ABHA created. Address suggestions unavailable. Verify the number separately." : (result.enrolled.isNew ? "Test ABHA created." : "Existing test ABHA found.") + " Verify separately to link it locally.");
        return;
      }
      if (request.action === "status" || result.cancelled) {
        setMethod("mobile");
        setCanEnrol(result.canEnrol === true);
      }
      setCommunication(result.step === "communication");
      if (result.requested) {
        setLinkStatus("pending");
        setStage("linked");
        return;
      }
      if (result.contextPending) {
        setContextStatus("pending");
        return;
      }
      if (result.fetchPending) {
        setFetchStatus("pending");
        return;
      }
      setFetchStatus(result.fetchStatus || "");
      if (result.hiuPending) {
        setHiu("PENDING");
        setStage("linked");
        return;
      }
      setCanHiu(result.canHiu === true);
      setHiu(result.hiuStatus || "");
      setContextStatus(result.canNotify ? result.contextStatus || "ready" : "");
      setCare(result.careStatus || "");
      setCanCare(result.canCare === true);
      setLinkStatus(result.linkStatus || "");
      setCanRequest(result.canRequest === true);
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
      {comparison && <div className="grid grid-cols-2 gap-3 rounded-lg border border-line p-3">
        <div><strong>Verified ABHA</strong><p>{comparison.verifiedName}</p><p>Ending {comparison.suffix}</p></div>
        <div><strong>Existing facility link</strong>
          <p>{comparison.localInitial ? comparison.localInitial + "…" : "Record restricted"}</p>
          {comparison.phoneSuffix && <p>Mobile ending {comparison.phoneSuffix}</p>}
        </div>
      </div>}
      {review && <>
        <h4 className="font-semibold">Review the verified test profile</h4>
        {review.image && <Image src={review.image} unoptimized alt="Test profile" width={72} height={72} />}
        <dl className="grid grid-cols-2 gap-2">
          <dt>Name</dt><dd>{review.name}</dd>
          <dt>Birth date or year</dt><dd>{review.birth || "Unavailable"}</dd>
          <dt>Gender</dt><dd>{review.gender || "Unavailable"}</dd>
          <dt>ABHA number</dt><dd>{review.number}</dd>
          <dt>ABHA address</dt><dd className="break-all">{review.address || "Unavailable"}</dd>
        </dl>
        <p>Contact edits are saved only with the encrypted sandbox link. The original record and ABHA profile stay unchanged.</p>
        {contactFields.map(field => <Field key={field} label={field[0].toUpperCase() + field.slice(1)}>
          <Input disabled={busy} autoComplete="off" maxLength={field === "address" ? 500 : field === "email" ? 254 : field === "mobile" ? 32 : 100}
            value={review.contact[field]} onChange={e => setReview({ ...review, contact: { ...review.contact, [field]: e.target.value } })} />
        </Field>)}
        <label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> I checked that this is the correct test participant and have permission to save this link.</label>
        <Button type="button" disabled={busy || !consent} onClick={() => run()}>Confirm and save link</Button>
      </>}
      {stage === "address" && <>
        <p>Test ABHA {value} created. Choose a preferred address or continue without changing it.</p>
        <div className="flex flex-wrap gap-2">{choices.map(choice =>
          <Button key={choice} type="button" variant="outline" disabled={busy} onClick={() => {
            setAddress(choice); setError(""); setConsent(false);
          }}>{choice}@sbx</Button>)}</div>
        <Field label="Custom address before @sbx"><Input disabled={busy} autoComplete="off" value={address}
          onChange={e => { setAddress(e.target.value); setConsent(false); setError(""); }} /></Field>
        <ul>{rules.map(r => <li key={r.label} className={r.ok ? "text-green-700" : "text-red-700"}>
          {r.ok ? "✓ " : "✗ "}{r.label}</li>)}</ul>
        <label><input type="checkbox" disabled={busy} checked={consent} onChange={e => setConsent(e.target.checked)} /> Set {address.toLowerCase()}@sbx as the preferred sandbox address.</label>
        <Button type="button" disabled={busy || !consent || rules.some(r => !r.ok)}
          onClick={() => run(false, "choose-address")}>Save preferred address</Button>
        <Button type="button" variant="outline" disabled={busy}
          onClick={() => run(false, "skip-address")}>Continue with existing ABHA details</Button>
      </>}
      {stage === "send" && <>
        <Field label="Verification method">
          <Select value={method} disabled={busy} onChange={e => { resetInputs(); setMethod(e.target.value); }}>
            {canEnrol && <option value="enrol">Create or recover a test ABHA</option>}
            <option value="find">Find ABHA using saved mobile</option>
            <option value="mobile">Saved mobile number</option>
            <option value="abha-number">ABHA number · Mobile OTP</option>
            <option value="abha-address">ABHA address · Mobile OTP</option>
            <option value="abha-number-aadhaar">ABHA number · Aadhaar OTP</option>
            <option value="abha-address-aadhaar">ABHA address · Aadhaar OTP</option>
          </Select>
        </Field>
        {aadhaar && <p>Use only an assigned test ABHA and its sandbox OTP. Do not enter an Aadhaar number.</p>}
        {finding ? <label><input type="checkbox" disabled={busy} checked={consent} onChange={e => setConsent(e.target.checked)} /> The test participant agrees to search using the saved mobile, select a masked account, verify by OTP and review before saving a removable local link.</label> : enrolling ? <label><input disabled={busy} type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> I have permission to use this assigned synthetic identity and test mobile for ABDM sandbox enrollment under consent version 1.4. No real Aadhaar or patient details may be used.</label> : <>
        {byAddress && <Field label="Sandbox ABHA address"><Input disabled={busy} autoComplete="off" placeholder="address@sbx" value={address} onChange={e => setAddress(e.target.value)} /></Field>}
        <Field label="Test ABHA number"><Input disabled={busy} autoComplete="off" value={value} onChange={e => setValue(e.target.value)} maxLength={17} /></Field>
        <label><input disabled={busy} type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> The participant agrees to {otpLabel} verification and saving a local sandbox link. They can remove the link later.</label>
        <p lang="hi">प्रतिभागी {aadhaar ? "आधार" : "मोबाइल"} ओटीपी से सत्यापन और सैंडबॉक्स में स्थानीय लिंक सहेजने के लिए सहमत हैं। वे बाद में यह लिंक हटा सकते हैं।</p>
        {value && invalidNumber && <p role="alert">Enter 14 digits, optionally formatted as XX-XXXX-XXXX-XXXX.</p>}
        {address && invalidAddress && <p role="alert">Use a test address ending in @sbx with 1–64 letters, digits, dots, underscores or hyphens before the suffix.</p>}
        </>}
      </>}
      {stage === "pick" && <>
        <p>Choose the test account to receive a mobile OTP. Cancel if you cannot tell the accounts apart.</p>
        {profiles.map((item, i) => <Button key={i} type="button" disabled={busy} variant="outline"
          onClick={() => run(false, undefined, i)}>Send OTP · {item.initial}… · ABHA ending {item.suffix}</Button>)}
      </>}
      {communication && <p>Test ABHA created. Verify the communication mobile. Cancelling will not delete the account.</p>}
      {!review && stage === "verify" && <Field label={"Six-digit " + otpLabel}><Input disabled={busy} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value} onChange={e => setValue(e.target.value.replace(/\D/g, ""))} /></Field>}
      <div role="status">{busy ? "Checking…" : stage === "changed" ? "Saved details changed. Remove the old link before verifying again." : linked ? "Verified in sandbox · Local link active" : error}</div>
      {stage === "linked" && <>
        <Button type="button" variant="outline" disabled={busy} onClick={() => run(false, "status")}>Refresh link and consent status</Button>
        <p role="status">{linkStatus === "pending" ? "Awaiting gateway callback. Refresh before retrying."
          : linkStatus === "ready" ? "Sandbox link token received. No records shared."
          : linkStatus === "failed" ? "Gateway declined the request. Check the test details."
          : linkStatus === "expired" ? "Request or token expired." : ""}</p>
        {care && <p role="status">{care === "linked" ? "Sandbox confirmed the synthetic prescription link."
          : care === "wallet" ? "Wallet linking is in progress. Finish in the sandbox wallet, then refresh."
          : care === "pending" ? "Waiting for care context confirmation. Refresh to check."
          : care === "failed" ? "Sandbox declined the care context." : "Care context unconfirmed. Check the gateway before retrying."}</p>}
        {contextStatus && care === "linked" && <>
          <p role="status">{contextStatus === "confirmed" ? "Consent manager acknowledged the test update."
            : contextStatus === "pending" ? "Waiting for the update callback. Refresh to check."
            : contextStatus === "failed" ? "Update declined. Check the provider mapping."
            : contextStatus === "unconfirmed" ? "No confirmation received. Check the gateway before retrying."
            : "Simulate a change to the linked test prescription. No record content will be sent."}</p>
          {["ready", "failed", "unconfirmed"].includes(contextStatus) && <Button type="button" disabled={busy}
            onClick={() => run(false, "notify-context")}>Notify sandbox of update</Button>}
        </>}
        {canHiu && <>
          <p role="status">M3 sandbox consent · {hiu || "No request"}. No records retrieved.
            {hiu === "PENDING" && " Waiting for a gateway callback. Refresh to check."}
            {hiu === "UNCONFIRMED" && " Check the gateway before making another request."}
            {hiu === "GRANTED" && " Notification received. The consent artefact still requires verification."}</p>
          {(!hiu || hiu === "FAILED") && <>
            <label><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} /> Send a sandbox request to view the linked synthetic prescription from the last 24 hours for care management. The request specifies erasure in 24 hours. The participant decides in their app.</label>
            <Button type="button" disabled={busy || !consent} onClick={() => run(false, "init-consent")}>Request test consent</Button>
          </>}
          {hiu === "GRANTED" && <>
            <p role="status">{fetchStatus === "pending" ? "Waiting for the consent document. Refresh to check."
              : fetchStatus === "unverified" ? "Document scope checked. Signature unverified. Clinical access blocked."
              : fetchStatus === "more" ? "Scope checked. Another consent document remains."
              : fetchStatus ? "Document unconfirmed. Check the gateway before retrying."
              : "Fetch only the sandbox consent document. No clinical records will be requested."}</p>
            {!["pending", "unverified"].includes(fetchStatus) && <Button type="button" disabled={busy}
              onClick={() => run(false, "fetch-consent")}>Fetch consent document</Button>}
          </>}
          {hiu === "REQUESTED" && <Button type="button" disabled={busy} onClick={() => run(false, "poll-consent")}>Check with consent manager</Button>}
        </>}
        {canCare && linkStatus === "ready" && !["pending", "wallet", "linked"].includes(care) && <>
          <label><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} /> I agree to link a synthetic prescription reference to the test ABHA in the ABDM sandbox. Removing the local link will not undo this.</label>
          <Button type="button" disabled={busy || !consent} onClick={() => run(false, "link-care")}>Link test prescription</Button>
        </>}
        {canRequest && !["pending", "ready"].includes(linkStatus) && <>
          <Field label="Test year of birth"><Input disabled={busy} inputMode="numeric" maxLength={4}
            value={year} onChange={e => setYear(e.target.value.replace(/[^0-9]/g, ""))} /></Field>
          <Field label="Gender code on test ABHA"><Select disabled={busy} value={gender} onChange={e => setGender(e.target.value)}>
            <option value="">Choose a code</option>
            {["M","F","O","D","T","U"].map(code => <option key={code}>{code}</option>)}
          </Select></Field>
          <label><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} /> The test participant agrees to send the test name, ABHA number and address, gender and birth year to the ABDM sandbox and store the encrypted link token.</label>
          <Button type="button" disabled={busy || !consent || !gender || Number(year) < 1900 || Number(year) > new Date().getUTCFullYear()}
            onClick={() => run(false, "generate-link")}>Request sandbox link token</Button>
        </>}
      </>}
      {!review && stage !== "address" && stage !== "pick" && <Button type="button" className="justify-self-start" disabled={busy || (stage === "send" && (!consent || (!enrolling && !finding && (invalidNumber || invalidAddress)))) || (stage === "verify" && invalidOtp)} onClick={() => run()}>
        {linked ? "Remove local link" : stage === "send" ? (finding ? "Find test accounts" : "Send " + otpLabel) : stage === "verify" ? (enrolling ? (communication ? "Verify mobile" : "Confirm test enrollment") : finding ? "Verify and review" : "Verify and link") : "Check ABHA link"}
      </Button>}
      {stage === "verify" && !finding && <>
        <Button type="button" variant="outline" disabled={busy || !remaining || seconds > 0}
          onClick={() => run(false, "resend")}>{remaining && seconds ? "Resend OTP in " + seconds + "s" : "Resend OTP"}</Button>
        <p role="status">{remaining ? remaining + " of 2 resends remaining. Use only the latest code."
          : "Maximum OTP resend attempts reached. Please try again after 30 minutes. You can still verify the latest code."}</p>
      </>}
      {(stage === "send" || stage === "verify" || stage === "pick") && <Button type="button" variant="outline" disabled={busy}
        onClick={() => run(true)}>Cancel verification</Button>}
    </section>
  );
}
