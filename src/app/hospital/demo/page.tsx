import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Building2, FlaskConical, HeartPulse, Pill, ReceiptIndianRupee, Stethoscope, UserRoundPlus } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { getLang } from "@/server/lang";
import { tFor } from "@/lib/tr";
import { DEMO_LOGINS, demoEnabled } from "@/domain/hms/demo/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Try the Medoro HMS live demo",
  description: "Sign in to a fictional demo hospital as an administrator, doctor, nurse, receptionist, lab, pharmacy or billing user. Read-only, no sign-up.",
  robots: { index: true, follow: true },
};

const ICONS = { admin: Building2, doctor: Stethoscope, nurse: HeartPulse, reception: UserRoundPlus, lab: FlaskConical, pharmacy: Pill, billing: ReceiptIndianRupee } as const;

const NOTICE: Record<string, string> = {
  off: "The live demo is not available on this server.",
  busy: "Too many demo sign-ins from your network. Try again in an hour.",
  error: "The live demo could not start. Try again in a minute.",
};

export default async function HmsDemoPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const t = tFor(await getLang());
  const notice = NOTICE[(await searchParams).demo ?? ""] ?? (demoEnabled() ? null : NOTICE.off);

  return (
    <div className="site-root bg-white min-h-screen flex flex-col">
      <SiteHeader />
      <main id="main" className="flex-1 max-w-[1100px] w-full mx-auto px-6 max-[640px]:px-4 py-10 flex flex-col gap-8">
        <Link href="/hospital" className="inline-flex items-center gap-1.5 self-start text-[14px] font-semibold text-[var(--s-brand)] no-underline hover:underline">
          <ArrowLeft size={16} aria-hidden /> {t("Back to Medoro HMS")}
        </Link>
        <div className="flex flex-col gap-3 max-w-[760px]">
          <h1 className="site-display m-0 text-[clamp(30px,3.8vw,46px)] text-[var(--s-ink)]">{t("Try Medoro HMS as any hospital role")}</h1>
          <p className="m-0 text-[17px] leading-[1.6] text-[var(--s-ink-2)]">
            {t("Pick a login to enter Medoro Demo Hospital. Each role sees only its own screens, exactly as hospital staff do. Every patient is fictional, nothing can be changed, and the hospital is rebuilt every day.")}
          </p>
        </div>
        {notice ? <p role="status" className="m-0 rounded-lg bg-[#FEF3C7] text-[#92400E] px-4 py-3 text-[15px] font-medium">{t(notice)}</p> : null}
        <ul className="m-0 p-0 list-none grid gap-4 min-[700px]:grid-cols-2 min-[1000px]:grid-cols-3">
          {DEMO_LOGINS.map((l) => {
            const Icon = ICONS[l.key];
            return (
              <li key={l.key}>
                <form action="/hospital/demo/start" method="post" className="h-full">
                  <input type="hidden" name="as" value={l.key} />
                  <button
                    type="submit"
                    disabled={!demoEnabled()}
                    className="site-lift group w-full h-full text-left rounded-2xl border border-[var(--s-line)] bg-white p-5 flex flex-col gap-3 cursor-pointer hover:border-[var(--s-brand)] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span className="size-11 rounded-xl bg-[var(--s-brand-tint)] flex items-center justify-center">
                      <Icon size={22} aria-hidden className="text-[var(--s-brand)]" />
                    </span>
                    <span className="text-[18px] font-semibold text-[var(--s-ink)]">{t(l.label)}</span>
                    <span className="text-[14.5px] leading-[1.5] text-[var(--s-ink-2)]">{t(l.blurb)}</span>
                    <span className="mt-auto inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-[var(--s-brand)]">
                      {t("Sign in as this role")} <ArrowRight size={15} aria-hidden className="transition-transform group-hover:translate-x-1" />
                    </span>
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
        <p className="m-0 text-[14px] text-[var(--s-muted)]">
          {t("The demo session lasts one hour. To switch roles, come back to this page and pick another login.")}
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
