import "server-only";
import { db } from "@/server/db";
import { UserError } from "@/server/action";
import { mailEnabled } from "@/server/mail";
import { compose } from "@/server/mail-template";
import { sendEmailOtp, verifyEmailOtp } from "@/server/otp";
import { setVerifiedEmail } from "@/server/google-oidc";

// Sign-up with email: a 6-digit code proves the address before the pharmacy form opens, as Google does.
const MIN = 10;
export const normEmail = (e: string) => String(e ?? "").trim().toLowerCase();
const looksLikeEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200;

/** Pharmacy owners and reference partners are separate accounts, so each checks its own kind for an existing one. */
export type SignupKind = "pharmacy" | "partner";

export async function sendSignupCode(raw: string, kind: SignupKind = "pharmacy", product: "pharmacy" | "distribution" | "hospital" = "pharmacy") {
  const email = normEmail(raw);
  if (!looksLikeEmail(email)) throw new UserError("Enter a valid email.");
  if (!mailEnabled()) throw new UserError("Email isn’t set up on this server. Use “Continue with Google”.");
  const taken = kind === "partner"
    ? await db.staffUser.findUnique({ where: { email_kind: { email, kind: "partner" } }, select: { id: true } })
    : await db.user.findFirst({ where: { email }, select: { id: true } });
  if (taken) throw new UserError(kind === "partner" ? "You already have a partner profile with this email. Sign in instead." : "An account with this email already exists. Sign in instead.");
  const subject = "Your Medoro sign-up verification code";
  await sendEmailOtp(email, "signup", MIN, (code) => ({
    subject,
    ...compose({
      greeting: "Hello,",
      blocks: [
        { p: `Thank you for choosing Medoro. Please enter the code below to verify your email and create your ${kind === "partner" ? "reference partner" : product === "distribution" ? "distributor" : product === "hospital" ? "hospital" : "pharmacy"} account.` },
        { code, note: `Valid for ${MIN} minutes.` },
        { note: "If you did not ask for this code, you can safely ignore this email. No account will be created." },
      ],
    }, subject),
  }));
}

export async function verifySignupCode(raw: string, code: string) {
  const email = normEmail(raw);
  const r = await verifyEmailOtp(email, code, "signup");
  if (!r.ok) throw new UserError(r.left ? `That code didn’t match. ${r.left} attempt${r.left > 1 ? "s" : ""} left.` : "That code has expired. Send a new one.");
  await setVerifiedEmail(email);
}
