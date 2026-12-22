import type { Metadata } from "next";
import { SiteFooter, SiteHeader, SiteMotion, WhatsAppFab } from "@/components/site/chrome";
import { OperatingPartnerSection } from "@/components/site/operating-partner";
import { getLang } from "@/server/lang";
import { tFor } from "@/lib/tr";

const TITLE = "Operating Partners — Lead a Medoro Sales Team";
const DESC = "Operating partners hire, train and manage a Medoro sales team under a services agreement and earn incentives on net sales revenue. View benefits and apply.";

export async function generateMetadata(): Promise<Metadata> {
  const t = tFor(await getLang());
  const title = t(TITLE);
  const description = t(DESC);
  return {
    title: { absolute: `${title} | Medoro` },
    description,
    alternates: { canonical: "/partner-with-medoro" },
    robots: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  };
}
export const dynamic = "force-dynamic";

const wrap = "max-w-[1200px] mx-auto px-6 max-[640px]:px-4";
const eyebrow = "text-[14px] font-semibold text-[var(--s-brand)]";
const h2 = "site-display m-0 text-[clamp(34px,4.4vw,56px)] text-[var(--s-ink)]";
const lead = "m-0 text-[18px] leading-[1.6] text-[var(--s-ink-2)] max-w-[620px]";

/** Public page for organisations that want to become operating partners: what it is, the benefits, how it works, how to apply and sign in. */
export default async function Page() {
  const t = tFor(await getLang());
  return (
    <div className="site-root bg-white min-h-dvh">
      <SiteHeader />
      <SiteMotion />
      <div aria-hidden className="site-progress" />
      <main>
        <OperatingPartnerSection t={t} wrap={wrap} eyebrow={eyebrow} h2={h2} lead={lead} />
      </main>
      <SiteFooter />
      <WhatsAppFab />
    </div>
  );
}
