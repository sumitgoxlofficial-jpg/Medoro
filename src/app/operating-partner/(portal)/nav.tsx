"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS: [string, string][] = [
  ["/operating-partner", "Dashboard"], ["/staff/hrms", "HR workspace ↗"], ["/operating-partner/team", "My team"], ["/operating-partner/attendance", "Attendance"], ["/operating-partner/targets", "Sales targets"],
  ["/operating-partner/reports", "Reports"], ["/operating-partner/recruitment", "Recruitment"], ["/operating-partner/coaching", "Coaching & issues"],
  ["/operating-partner/statements", "Incentive statements"], ["/operating-partner/agreement", "Agreement"], ["/operating-partner/account", "Account"],
];

export function OpNav({ locked }: { locked: boolean }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-0.5 px-3 max-[900px]:flex-row max-[900px]:flex-wrap">
      {ITEMS.map(([href, label]) => {
        const on = href === "/operating-partner" ? path === href : path.startsWith(href);
        const off = locked && !href.endsWith("/account");
        if (href.startsWith("/staff")) return <a key={href} href={href} aria-disabled={off} tabIndex={off ? -1 : undefined} className={`rounded-lg px-3 py-2 text-[13.5px] font-semibold no-underline bg-white/10 text-white hover:bg-white/20 ${off ? "opacity-40 pointer-events-none" : ""}`}>{label}</a>; // the scoped HRMS
        return <Link key={href} href={href} aria-disabled={off} tabIndex={off ? -1 : undefined} className={`rounded-lg px-3 py-2 text-[13.5px] font-medium no-underline ${on ? "bg-white/18 text-white" : "text-white/75 hover:bg-white/10"} ${off ? "opacity-40 pointer-events-none" : ""}`}>{label}</Link>;
      })}
    </nav>
  );
}
