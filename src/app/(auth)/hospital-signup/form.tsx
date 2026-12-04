"use client";

import { PasswordInput } from "@/components/ui/password-input";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, Hospital, KeyRound } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Button } from "@/components/ui/button";
import { GSTIN_RE, MOBILE_RE, normPhone } from "@/domain/identity/contracts";
import { ORG_TYPES } from "@/domain/hms/org/contracts";
import { downloadRecoveryKit } from "@/components/recovery-kit";
import { useT } from "@/lib/i18n-client";
import { createHospitalAction } from "./actions";

const LABELS = ["Hospital", "Administrator", "Campus & units", "Recovery", "Done"];
const inp =
  "border border-input rounded-lg px-3 py-2.5 text-[14px] outline-none bg-white focus:border-teal focus:ring-2 focus:ring-teal/15 w-full";

const suggestCode = (name: string, city: string) => {
  const w =
    name
      .toUpperCase()
      .replace(/[^A-Z ]/g, "")
      .trim()
      .split(/\s+/)[0]
      ?.slice(0, 4) ?? "";
  const c =
    city
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, 6) ?? "";
  return w ? (c ? `${w}-${c}` : w) : "";
};

export function HospitalSignup({
  signup,
  google = null,
  verifiedEmail = "",
}: {
  signup: boolean;
  google?: { name: string; email: string } | null;
  verifiedEmail?: string;
}) {
  const router = useRouter();
  const t = useT();
  const [step, setStep] = useState(1);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  const [hosp, setHosp] = useState({
    name: "",
    code: "",
    orgType: "general",
    registrationNo: "",
    gstin: "",
    campusName: "Main Hospital Campus",
    campusCode: "MAIN",
    city: "",
    state: "",
    address: "",
    bedCapacity: "250",
  });
  const [codeTouched, setCodeTouched] = useState(false);
  const [owner, setOwner] = useState({
    name: google?.name ?? "",
    email: google?.email ?? verifiedEmail,
    phone: "",
    password: "",
    password2: "",
  });
  const [kit, setKit] = useState<{ key: string; fp: string } | null>(null);
  const [kitAck, setKitAck] = useState(false);
  const [agree, setAgree] = useState(false);
  const [done, setDone] = useState<{ code: string; hospitalCode: string; google: boolean } | null>(null);

  const setH = (k: keyof typeof hosp) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const v =
      k === "gstin" || k === "code" || k === "campusCode" ? e.target.value.toUpperCase() : e.target.value;
    setHosp((x) => {
      const n = { ...x, [k]: v };
      if (!codeTouched && (k === "name" || k === "city")) {
        n.code = suggestCode(n.name, n.city);
      }
      return n;
    });
    if (k === "code") setCodeTouched(true);
  };
  const setO = (k: keyof typeof owner) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setOwner((x) => ({ ...x, [k]: e.target.value }));

  const makeKit = async () => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const key = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const fp = Array.from(digest.slice(0, 4), (b) => b.toString(16).padStart(2, "0").toUpperCase()).join(":");
    downloadRecoveryKit({ pharmacy: hosp.name, code: hosp.code, key, fingerprint: fp });
    setKit({ key, fp });
  };

  const next = () => {
    setErr("");
    const e = (m: string) => setErr(m);
    if (step === 1) {
      if (hosp.name.trim().length < 2) return e("Hospital or clinic name is required.");
      if (hosp.registrationNo.trim().length < 3) return e("Hospital registration or licence number is required.");
      if (hosp.gstin.trim() && !GSTIN_RE.test(hosp.gstin.trim())) return e("GSTIN format looks wrong (e.g. 27AAKFS3192P1Z6).");
      if (!/^[A-Z0-9]{3,8}(-[A-Z0-9]{2,8})?$/.test(hosp.code)) return e("Organization code: letters and numbers, like BGH-MAIN.");
    }
    if (step === 2) {
      if (owner.name.trim().length < 2) return e("Enter your full name.");
      if (!/^\S+@\S+\.\S+$/.test(owner.email)) return e("Enter a valid email.");
      if (!MOBILE_RE.test(normPhone(owner.phone))) return e("Enter a valid 10-digit Indian mobile number.");
      if (!google && owner.password.length < 10) return e("Password must be at least 10 characters.");
      if (!google && owner.password !== owner.password2) return e("Passwords do not match.");
    }
    if (step === 3) {
      if (hosp.campusName.trim().length < 2) return e("Enter a primary campus or clinic unit name.");
      if (!/^[A-Z0-9_-]{2,16}$/.test(hosp.campusCode.trim())) return e("Campus code must be 2-16 letters/numbers (e.g. MAIN).");
    }
    if (step === 4) {
      if (!kit || !kitAck) return e("Download the recovery kit and confirm you stored it.");
      if (signup && !agree) return e("Accept the Terms and Privacy Policy to continue.");
      return start(async () => {
        const r = await createHospitalAction({
          hospital: {
            ...hosp,
            bedCapacity: Number(hosp.bedCapacity) || 0,
          },
          owner: {
            name: owner.name,
            email: owner.email,
            phone: owner.phone,
            password: owner.password,
          },
          backupKey: kit.key,
          kitAck: true,
          agree,
        });
        if (!r.ok) {
          const m = r.error.toLowerCase();
          if (/mobile|email|password|name/.test(m) && !/hospital|code|gstin|licen|registration/.test(m)) setStep(2);
          else if (/gstin|code|licen|registration|hospital/.test(m)) setStep(1);
          return setErr(r.error);
        }
        setDone(r.data);
        setStep(5);
      });
    }
    setStep(step + 1);
  };

  return (
    <div className="w-[min(860px,100%)] flex flex-col gap-[18px]">
      <div className="flex gap-1.5 flex-wrap">
        {LABELS.map((l, i) => (
          <div key={l} className="flex-1 min-w-[96px] flex flex-col gap-1.5">
            <div className="h-1 rounded-sm" style={{ background: i + 1 <= step ? "#0B5E5B" : "#DCE0E3" }} />
            <span
              className="text-[12.5px]"
              style={{ color: i + 1 === step ? "#1F2328" : "#6B737B", fontWeight: i + 1 === step ? 600 : 400 }}
            >
              {i + 1}. {t(l)}
            </span>
          </div>
        ))}
      </div>

      <div className="bg-white border border-[#E3E6E9] rounded-[14px] px-7 py-[26px] flex flex-col gap-4">
        {step === 1 ? (
          <>
            <div className="text-[19px] font-semibold">{t("Your hospital organization")}</div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-2.5">
              <input
                className={inp}
                value={hosp.name}
                onChange={setH("name")}
                placeholder={t("Hospital / organization name *")}
                aria-label={t("Hospital organization name")}
                autoFocus
              />
              <select
                className={inp}
                value={hosp.orgType}
                onChange={setH("orgType")}
                aria-label={t("Organization type")}
              >
                {ORG_TYPES.map((o) => (
                  <option key={o} value={o}>
                    {o.toUpperCase()}
                  </option>
                ))}
              </select>
              <input
                className={inp}
                value={hosp.registrationNo}
                onChange={setH("registrationNo")}
                placeholder={t("Hospital registration / CEA / Drug licence *")}
                aria-label={t("Hospital registration number")}
              />
              <input
                className={cn(inp, "font-mono")}
                value={hosp.gstin}
                onChange={setH("gstin")}
                placeholder={t("GSTIN (optional)")}
                aria-label="GSTIN"
                maxLength={15}
              />
              <input
                className={inp}
                value={hosp.city}
                onChange={setH("city")}
                placeholder={t("City")}
                aria-label={t("City")}
              />
              <input
                className={inp}
                value={hosp.state}
                onChange={setH("state")}
                placeholder={t("State")}
                aria-label={t("State")}
              />
              <input
                className={cn(inp, "col-span-full")}
                value={hosp.address}
                onChange={setH("address")}
                placeholder={t("Street address & PIN")}
                aria-label={t("Address")}
              />
            </div>
            <div className="flex gap-2.5 items-center text-[13.5px] flex-wrap">
              <span>{t("Organization & UHID prefix")}</span>
              <input
                className={cn(inp, "font-mono w-[180px]")}
                value={hosp.code}
                onChange={setH("code")}
                placeholder="BGH-BOKARO"
                aria-label={t("Organization code")}
              />
              <span className="text-[12.5px] text-faint">{t("Used as your UHID prefix and HMS login code.")}</span>
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <div className="text-[19px] font-semibold">{t("Hospital administrator account")}</div>
            <div className="text-[13.5px] text-muted -mt-2">
              {t("This administrator owns the HMS organization and assigns doctors, nurses, lab and billing staff.")}
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-2.5">
              <input
                className={inp}
                value={owner.name}
                onChange={setO("name")}
                placeholder={t("Full name *")}
                aria-label={t("Full name")}
                autoComplete="name"
                autoFocus
              />
              <input
                className={inp + (google || verifiedEmail ? " bg-page text-muted" : "")}
                value={owner.email}
                onChange={setO("email")}
                readOnly={!!google || !!verifiedEmail}
                placeholder={t("Email *")}
                aria-label={t("Email")}
                type="email"
                autoComplete="email"
              />
              <input
                className={inp}
                value={owner.phone}
                onChange={setO("phone")}
                placeholder={t("Mobile number *")}
                aria-label={t("Mobile number")}
                inputMode="tel"
                autoComplete="tel"
              />
              {google ? null : (
                <>
                  <div />
                  <PasswordInput
                    className={inp}
                    value={owner.password}
                    onChange={setO("password")}
                    placeholder={t("Password (10+ characters) *")}
                    aria-label={t("Password")}
                    autoComplete="new-password"
                  />
                  <PasswordInput
                    className={inp}
                    value={owner.password2}
                    onChange={setO("password2")}
                    placeholder={t("Confirm password *")}
                    aria-label={t("Confirm password")}
                    autoComplete="new-password"
                  />
                </>
              )}
            </div>
            <div className="text-[12.5px] text-faint">
              {google
                ? t("You’ll sign in with Google ({email}). No password needed. You can set one later from Profile.", {
                    email: google.email,
                  })
                : t(
                    "After setup you’ll scan a QR code with an authenticator app and save 10 recovery codes. Two-step verification is required for owners and managers. You can connect Google sign-in later from Profile; your password stays as the way back in.",
                  )}
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <div className="text-[19px] font-semibold">{t("Primary hospital campus & default units")}</div>
            <div className="text-[13.5px] text-muted -mt-2">
              {t("Creates your first hospital campus along with OPD, Emergency, ICU, Laboratory, Pharmacy and Admin departments.")}
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-2.5">
              <input
                className={inp}
                value={hosp.campusName}
                onChange={setH("campusName")}
                placeholder={t("Primary campus / unit name *")}
                aria-label={t("Primary campus name")}
              />
              <input
                className={cn(inp, "font-mono")}
                value={hosp.campusCode}
                onChange={setH("campusCode")}
                placeholder="MAIN"
                aria-label={t("Campus code")}
              />
              <input
                className={cn(inp, "font-mono")}
                type="number"
                min={0}
                value={hosp.bedCapacity}
                onChange={setH("bedCapacity")}
                placeholder={t("Sanctioned bed capacity")}
                aria-label={t("Bed capacity")}
              />
            </div>
            <div className="rounded-[10px] border border-line bg-teal-soft/50 p-3.5 flex items-start gap-3">
              <Hospital size={18} className="text-teal mt-0.5 flex-none" />
              <div className="text-[13px] text-ink-2">
                {t("6 core clinical departments are created automatically; you can add more hospitals, wings, wards and beds inside HMS Admin.")}
              </div>
            </div>
          </>
        ) : null}

        {step === 4 ? (
          <>
            <div className="text-[19px] font-semibold">{t("Backups & recovery kit")}</div>
            <div className="flex gap-3 items-center border border-line rounded-[10px] p-3.5 flex-wrap">
              <KeyRound size={20} className="text-teal" />
              <div className="flex flex-col flex-1 min-w-[200px]">
                <strong className="text-[14px]">{t("Encryption recovery kit")}</strong>
                <span className="text-[12.5px] text-muted">
                  {kit ? (
                    <>
                      {t("Downloaded · key fingerprint")} <span className="font-mono">{kit.fp}</span>
                    </>
                  ) : (
                    t(
                      "Contains your backup decryption key: the only way to open your backups elsewhere. Medoro keeps a sealed copy only to run your backups.",
                    )
                  )}
                </span>
              </div>
              <Button variant="primary" onClick={makeKit}>
                {kit ? "Download again" : "Download & print"}
              </Button>
            </div>
            <label className="flex gap-2 text-[13.5px] cursor-pointer">
              <input
                type="checkbox"
                className="accent-teal mt-0.5"
                checked={kitAck}
                onChange={(e) => setKitAck(e.target.checked)}
              />
              {t("I’ve stored the recovery kit offline. Without it, backups can’t be restored.")}
            </label>
            {signup ? (
              <label className="flex gap-2 text-[13.5px] cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-teal mt-0.5"
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                />
                <span>
                  {t("I agree to the")}{" "}
                  <a href="/legal#terms" target="_blank" className="text-teal underline">
                    {t("Terms")}
                  </a>
                  ,{" "}
                  <a href="/legal#privacy" target="_blank" className="text-teal underline">
                    {t("Privacy policy")}
                  </a>{" "}
                  {t("and")}{" "}
                  <a href="/legal#refund" target="_blank" className="text-teal underline">
                    {t("Cancellation & refund policy")}
                  </a>
                  .
                </span>
              </label>
            ) : null}
          </>
        ) : null}

        {step === 5 && done ? (
          <div className="flex flex-col items-center text-center gap-3 py-4">
            <CircleCheck size={44} className="text-ok" />
            <div className="text-[22px] font-semibold">{t("{name} HMS is ready", { name: hosp.name })}</div>
            <div className="text-[13.5px] text-muted max-w-[560px]">
              {t("Organization code")} <span className="font-mono text-ink">{done.code}</span> ·{" "}
              {t("Primary campus")} <span className="font-mono text-ink">{done.hospitalCode}</span> ·{" "}
              {t("Your HMS departments and portals are provisioned.")}
            </div>
            {done.google ? (
              <Button variant="primary" size="lg" onClick={() => router.replace("/hms")}>
                Open Medoro HMS
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={() => router.replace("/signin/mfa?next=/hms")}>
                Set up two-step verification
              </Button>
            )}
          </div>
        ) : null}

        {err ? (
          <div role="alert" className="text-[13px] text-bad">
            {t(err)}
          </div>
        ) : null}
        {step < 5 ? (
          <div className="flex justify-between gap-2.5 pt-1">
            <Button
              onClick={() => {
                setErr("");
                setStep(Math.max(1, step - 1));
              }}
              disabled={step === 1 || pending}
            >
              Back
            </Button>
            <Button variant="primary" onClick={next} disabled={pending}>
              {pending && step === 4 ? "Creating…" : step === 4 ? "Create hospital workspace" : "Continue"}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
