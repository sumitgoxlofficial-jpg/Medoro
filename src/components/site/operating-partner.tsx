import { ArrowRight, BadgeIndianRupee, CalendarCheck, ClipboardCheck, FileSignature, Handshake, LayoutDashboard, LogIn, MessageCircle, ShieldCheck, Target, Users } from "lucide-react";
import type { tFor } from "@/lib/tr";
import { Aurora, FloatingShapes, PartnerArt, WhiteDecor } from "./decor";
import { WA } from "./brand";

/**
 * Homepage "Become an operating partner": who it is for, what a partner gets, how it works, how to apply and where
 * existing partners sign in. Applications go to Medoro by WhatsApp or email; sign-in is /operating-partner/login.
 */
const APPLY = "/operating-partner/apply";
const WA_ASK = `${WA}?text=${encodeURIComponent("Hi Medoro, I have a question about becoming an operating partner.")}`;

const BENEFITS: [typeof Users, string, string][] = [
  [Users, "Your own team, run by you", "Medoro employees are assigned to your team. You manage them day to day while Medoro stays the employer."],
  [BadgeIndianRupee, "Incentive on net sales", "Earn an incentive on the net sales revenue your team brings in. Each month you get a clear statement, with GST, refunds and TDS shown."],
  [LayoutDashboard, "A portal built for you", "Your own sign-in with a dashboard, team, attendance, targets, reports and coaching, kept separate from Medoro staff."],
  [ClipboardCheck, "A scoped HR workspace", "Attendance, leave, tasks, appraisals and monitoring for the people you hire, and only for them."],
  [FileSignature, "Hire with offer letters", "Recommend candidates, write offer and joining letters, and send them for e-signature once Medoro approves."],
  [ShieldCheck, "Clear, written terms", "Targets, incentive, notice and payment timelines are all set out in your services agreement, so nothing is a surprise."],
];

const STEPS: [typeof Handshake, string, string][] = [
  [MessageCircle, "Apply online", "Fill in the short application form. Tell us about your organisation and the team you can run."],
  [FileSignature, "Sign the agreement", "Medoro and you agree the terms in a services agreement."],
  [LogIn, "Get your login", "Medoro creates your partner account. You sign in and set your own password."],
  [Target, "Run your team", "Hire, monitor and coach your people, hit targets, and receive your monthly incentive statement."],
];

type T = ReturnType<typeof tFor>;

export function OperatingPartnerSection({ t, wrap, eyebrow, h2, lead }: { t: T; wrap: string; eyebrow: string; h2: string; lead: string }) {
  return (
    <section id="operating-partner" aria-labelledby="op-title" className="relative isolate bg-[var(--s-soft)] border-y border-[var(--s-line)] overflow-hidden">
      <WhiteDecor v={3} />
      <FloatingShapes />
      <div className={`relative ${wrap} py-[clamp(72px,10vw,128px)] flex flex-col gap-14`}>
        <div className="grid grid-cols-12 gap-x-6 gap-y-10 items-center">
          <div data-reveal className="col-span-12 min-[960px]:col-span-7 flex flex-col gap-5">
            <span className={eyebrow}>{t("Operating partners")}</span>
            <h1 id="op-title" className={h2}>{t("Run a Medoro team. Earn on the sales it brings in.")}</h1>
            <p className={lead}>{t("For organisations that manage Medoro employees under a services agreement. You hire, monitor and coach your own team, and earn an incentive on the net sales revenue it delivers.")}</p>
            <div className="flex flex-wrap gap-3 pt-1">
              <a href={APPLY} className="site-cta site-link-arrow inline-flex items-center gap-2 h-12 px-5 rounded-lg bg-[var(--s-brand)] text-white text-[15.5px] font-semibold hover:bg-[var(--s-brand-ink)] hover:text-white"><FileSignature size={18} aria-hidden />{t("Apply to become a partner")}<ArrowRight size={18} aria-hidden /></a>
              <a href="/operating-partner/login" className="inline-flex items-center gap-2 h-12 px-5 rounded-lg border border-[#C9D1CF] bg-white text-[var(--s-ink)] text-[15.5px] font-semibold hover:border-[var(--s-ink)] hover:text-[var(--s-ink)]"><LogIn size={18} aria-hidden />{t("Partner sign in")}</a>
            </div>
          </div>
          <div data-reveal style={{ ["--d" as string]: 1 }} className="col-span-12 min-[960px]:col-span-5"><PartnerArt className="w-full h-auto max-w-[460px] mx-auto" /></div>
        </div>

        <div className="flex flex-col gap-8">
          <h3 data-reveal className="m-0 text-[clamp(22px,2.6vw,30px)] font-semibold tracking-[-.01em] text-[var(--s-ink)]">{t("Benefits of becoming an operating partner")}</h3>
          <ul className="m-0 p-0 list-none grid gap-5 min-[720px]:grid-cols-2 min-[1100px]:grid-cols-3">
            {BENEFITS.map(([Icon, title, d], i) => (
              <li key={title} data-reveal style={{ ["--d" as string]: i % 3 }} className="site-lift rounded-2xl bg-white border border-[var(--s-line)] p-6 flex flex-col gap-3">
                <span className="size-11 rounded-xl bg-[var(--s-brand-tint)] flex items-center justify-center"><Icon size={22} aria-hidden className="site-breathe text-[var(--s-brand)]" /></span>
                <h4 className="m-0 text-[19px] font-semibold text-[var(--s-ink)]">{t(title)}</h4>
                <p className="m-0 text-[15.5px] leading-[1.6] text-[var(--s-ink-2)]">{t(d)}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-8">
          <h3 data-reveal className="m-0 text-[clamp(22px,2.6vw,30px)] font-semibold tracking-[-.01em] text-[var(--s-ink)]">{t("How it works")}</h3>
          <ol className="m-0 p-0 list-none grid gap-x-8 gap-y-8 min-[720px]:grid-cols-2 min-[1100px]:grid-cols-4">
            {STEPS.map(([Icon, title, d], i) => (
              <li key={title} data-reveal style={{ ["--d" as string]: i }} className="flex flex-col gap-3 border-t-2 border-[var(--s-brand)] pt-5">
                <span className="flex items-center justify-between">
                  <span className="size-10 rounded-lg bg-white border border-[var(--s-line)] flex items-center justify-center"><Icon size={20} aria-hidden className="text-[var(--s-brand)]" /></span>
                  <span className="site-num text-[14px] text-[var(--s-brand)]">{String(i + 1).padStart(2, "0")}</span>
                </span>
                <h4 className="m-0 text-[19px] font-semibold text-[var(--s-ink)]">{t(title)}</h4>
                <p className="m-0 text-[15.5px] leading-[1.6] text-[var(--s-ink-2)]">{t(d)}</p>
              </li>
            ))}
          </ol>
        </div>

        <div id="partner-login" data-reveal className="site-dark relative overflow-hidden rounded-2xl bg-[var(--s-dark)] text-white p-[clamp(24px,4vw,48px)] grid gap-8 min-[900px]:grid-cols-[1.3fr_1fr] items-center">
          <div aria-hidden className="absolute inset-0"><Aurora dark /></div>
          <div className="relative flex flex-col gap-3">
            <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/10 px-3 py-1 text-[13px] font-semibold text-[#8FD3C6]"><CalendarCheck size={15} aria-hidden />{t("Already a partner?")}</span>
            <h3 className="m-0 text-[clamp(26px,3.4vw,38px)] font-semibold tracking-[-.01em]">{t("Operating partner login")}</h3>
            <p className="m-0 text-[17px] text-[#D3E2DF] max-w-[560px]">{t("Use the partner ID and password Medoro gave you to open your portal and HR workspace.")}</p>
          </div>
          <div className="relative flex flex-col gap-3 rounded-xl bg-white/[.07] border border-white/15 p-6">
            <a href="/operating-partner/login" className="site-link-arrow inline-flex items-center justify-center gap-2 h-12 px-5 rounded-lg bg-white text-[var(--s-ink)] text-[15.5px] font-semibold hover:text-[var(--s-ink)]"><LogIn size={18} aria-hidden />{t("Partner sign in")}<ArrowRight size={18} aria-hidden /></a>
            <a href={APPLY} className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-lg border border-white/40 text-white text-[15.5px] font-semibold hover:border-white hover:text-white"><FileSignature size={18} aria-hidden />{t("Apply online")}</a>
            <a href={WA_ASK} className="text-center text-[14px] text-[#B5C7C3] hover:text-white">{t("Questions? Message us on WhatsApp")}</a>
          </div>
        </div>
      </div>
    </section>
  );
}
