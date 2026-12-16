"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Building2,
  Calculator,
  Globe2,
  Handshake,
  LayoutDashboard,
  ShieldCheck,
  UserCheck,
} from "lucide-react";

const LINKS = [
  { href: "/globalcare", label: "Global Patient Portal", Icon: Globe2 },
  { href: "/globalcare#estimator", label: "AI Cost & Trip Estimator", Icon: Calculator },
  { href: "/globalcare#hospitals", label: "Verified Hospitals", Icon: Building2 },
  { href: "/globalcare/portal?view=patient", label: "Patient Dashboard", Icon: UserCheck },
  { href: "/globalcare/portal?view=operator", label: "Operator OS", Icon: LayoutDashboard },
  { href: "/globalcare/portal?view=hospital", label: "Hospital Portal", Icon: Activity },
  { href: "/globalcare/portal?view=agent", label: "Partner Connect", Icon: Handshake },
  { href: "/globalcare/portal?view=admin", label: "Super Admin", Icon: ShieldCheck },
];

export function GlobalCareSubNav() {
  const pathname = usePathname();
  return (
    <div className="border-b border-[#E2E4E1] bg-[#F8F7F4]">
      <div className="max-w-[1320px] mx-auto px-6 max-[640px]:px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B5E5B] text-white px-3 py-1 text-[11.5px] font-semibold tracking-wide">
            <Globe2 size={13} aria-hidden />
            MEDORO GlobalCare AI
          </span>
          <span className="hidden md:inline text-[12px] text-[#64748B]">
            International Medical Value Travel &amp; Multi-Tenant Care OS
          </span>
        </div>

        <nav aria-label="GlobalCare Modules" className="flex flex-wrap items-center gap-1.5">
          {LINKS.map((item) => {
            const Icon = item.Icon;
            const active =
              item.href === "/globalcare"
                ? pathname === "/globalcare"
                : pathname.startsWith("/globalcare/portal") && item.href.includes("portal");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium no-underline transition-colors ${
                  active && item.href === "/globalcare"
                    ? "bg-white text-[#0B5E5B] border border-[#C7CDD1] shadow-xs font-semibold"
                    : "text-[#3F4752] hover:bg-white hover:text-[#0B5E5B]"
                }`}
              >
                <Icon size={13} aria-hidden />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
