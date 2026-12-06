import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CalendarCheck2 } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { todayISO } from "@/lib/dates";
import { listPublicHospitalsForPreReg } from "@/domain/hms/preregistration/service";
import { CitizenPreRegistrationView } from "./view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Online OPD Pre-Registration · Medoro HMS",
  description:
    "Pre-register online for hospital OPD visits, pick your department and preferred slot, and download a printable QR slip for express counter check-in.",
};

export default async function HospitalPreRegistrationPage() {
  const dir = await listPublicHospitalsForPreReg();

  return (
    <div className="site-root bg-white min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-[1040px] w-full mx-auto px-6 max-[640px]:px-4 py-10 flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Link
            href="/hospital"
            className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--s-brand)] no-underline hover:underline"
          >
            <ArrowLeft size={16} /> Back to Medoro HMS
          </Link>
          <Link
            href="/signin?next=/hms"
            className="text-[14px] font-semibold text-[var(--s-ink-2)] no-underline hover:text-[var(--s-ink)]"
          >
            Hospital Staff Sign In →
          </Link>
        </div>

        <div className="flex flex-col gap-2">
          <div className="inline-flex self-start items-center gap-2 rounded-full bg-[var(--s-soft)] border border-[var(--s-line)] px-3.5 py-1 text-[13px] font-semibold text-[var(--s-brand)]">
            <CalendarCheck2 size={15} /> Citizen Self-Service OPD Counter
          </div>
          <h1 className="site-display m-0 text-[clamp(28px,3.6vw,42px)] text-[var(--s-ink)]">
            Online OPD Pre-Registration &amp; QR Slip
          </h1>
          <p className="m-0 text-[16px] text-[var(--s-ink-2)] max-w-[680px]">
            Submit your OPD visit details ahead of arrival to generate a scannable pre-registration slip for express UHID registration and queue token issuance at the hospital reception.
          </p>
        </div>

        <CitizenPreRegistrationView
          hospitals={dir.hospitals}
          departments={dir.departments}
          doctors={dir.doctors}
          todayIso={todayISO()}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
