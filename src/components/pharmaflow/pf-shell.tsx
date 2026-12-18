"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Activity, BarChart3, LayoutDashboard, Menu, Monitor, Pill, Settings2, Store, Tablet, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { ToastProvider } from "@/components/ui/toast";
import { useLive } from "@/components/shell/use-live";

export type PfNav = { href: string; label: string; icon: "dashboard" | "counter" | "kiosk" | "display" | "admin" | "reports" | "hms"; sub?: string };
const ICONS = { dashboard: LayoutDashboard, counter: Store, kiosk: Tablet, display: Monitor, admin: Settings2, reports: BarChart3, hms: Pill } as const;

export function PfShell({ nav, pharmacyName, hospitalName, userName, role, renderedAt, children }: { nav: PfNav[]; pharmacyName: string | null; hospitalName: string | null; userName: string; role: string; renderedAt: number; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const live = useLive(renderedAt);
  return (
    <ToastProvider>
      <div className="min-h-dvh bg-page flex">
        <aside data-workspace="" className={cn("fixed md:sticky top-0 z-40 h-dvh w-[248px] shrink-0 bg-white border-r border-line flex flex-col transition-transform md:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
          <div className="px-4 pt-4 pb-3 border-b border-line flex items-center gap-2.5">
            <span className="size-9 rounded-lg bg-teal text-white flex items-center justify-center"><Pill size={18} /></span>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold tracking-tight text-ink-strong leading-tight">MEDORO PharmaFlow</div>
              <div className="text-[11.5px] text-faint truncate">{pharmacyName ?? "Hospital pharmacy"}{hospitalName ? ` · ${hospitalName}` : ""}</div>
            </div>
            <button className="md:hidden ml-auto size-8 rounded-md hover:bg-chip flex items-center justify-center" onClick={() => setOpen(false)} aria-label="Close menu"><X size={16} /></button>
          </div>
          <nav className="flex-1 overflow-y-auto px-2 py-3 flex flex-col gap-0.5">
            {nav.map((n) => { const Icon = ICONS[n.icon]; const active = path === n.href || (n.href !== "/pharmacy/dashboard" && path.startsWith(n.href)); return (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className={cn("flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px]", active ? "bg-teal-tint text-teal font-semibold" : "text-ink-2 hover:bg-chip")}>
                <Icon size={17} className="mt-0.5 shrink-0" />
                <span className="flex flex-col"><span>{n.label}</span>{n.sub ? <span className="text-[11.5px] text-faint font-normal">{n.sub}</span> : null}</span>
              </Link>
            ); })}
          </nav>
          <div className="px-4 py-3 border-t border-line text-[12px] text-faint flex items-center gap-2">
            <Activity size={14} className={live === "live" ? "text-ok" : live === "offline" ? "text-bad" : "text-amber"} />
            <span>{live === "live" ? "Live updates on" : live === "offline" ? "Offline" : "Connecting…"}</span>
          </div>
          <div className="px-4 pb-4 text-[12.5px]"><div className="font-medium text-ink truncate">{userName}</div><div className="text-faint">{role}</div></div>
        </aside>
        {open ? <div className="fixed inset-0 z-30 bg-black/30 md:hidden" onClick={() => setOpen(false)} /> : null}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="md:hidden sticky top-0 z-20 bg-white border-b border-line h-12 flex items-center px-3 gap-2">
            <button className="size-9 rounded-md hover:bg-chip flex items-center justify-center" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={18} /></button>
            <span className="font-semibold text-[14px]">PharmaFlow</span>
          </header>
          <main data-workspace="" className="app-motion flex-1 p-4 md:p-6 max-w-[1500px] w-full">{children}</main>
        </div>
      </div>
    </ToastProvider>
  );
}
