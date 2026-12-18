"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X, ArrowUpRight } from "lucide-react";
import { Wordmark } from "@/components/site/brand";

const sections = [
  ["", "Overview"],
  ["specialties", "Treatments"],
  ["estimator", "Cost estimator"],
  ["hospitals", "Hospitals"],
  ["submit-case", "Submit a case"],
];
const portals = [
  ["patient", "Patient Dashboard"],
  ["operator", "Operator OS"],
  ["hospital", "Hospital Portal"],
  ["agent", "Partner Connect"],
  ["admin", "Super Admin"],
];

export function GlobalCareSubNav({ view }: { view?: string }) {
  const [active, setActive] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (view) return;
    const targets = sections.slice(1).map(([id]) => document.getElementById(id));
    function update() {
      const current = targets.filter(el => el && el.getBoundingClientRect().top <= 130).at(-1);
      setActive(current?.id ?? "");
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [view]);

  return (
    <header className="sticky top-0 z-40 border-b border-[#d9ebe7] bg-white/95 backdrop-blur-md text-[#193d36]"
      onKeyDown={event => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          document.getElementById("gc-menu-toggle")?.focus();
        }
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
      <div className="mx-auto flex min-h-17 max-w-[1360px] items-center gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Medoro home"><Wordmark size={20} /></Link>
        <Link href="/globalcare" onClick={() => setOpen(false)}
          className="mr-auto border-l border-[#cce1dc] pl-3 text-[17px] font-bold tracking-tight text-[#007b68] no-underline">
          GlobalCare
        </Link>
        <nav id="gc-menu" aria-label="GlobalCare Modules"
          className={`${open ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col gap-1 bg-white p-4 shadow-lg min-[1120px]:static min-[1120px]:flex min-[1120px]:flex-row min-[1120px]:bg-transparent min-[1120px]:p-0 min-[1120px]:shadow-none`}>
          {(view ? portals : sections).map(([id, label]) => (
            <Link key={id} href={view ? `/globalcare/portal?view=${id}` : id ? `#${id}` : "#main"}
              onClick={() => setOpen(false)}
              aria-current={(view ?? active) === id ? (view ? "page" : "location") : undefined}
              className="rounded-lg px-3 py-2 text-[14px] font-medium no-underline transition-colors hover:bg-[#f0faf7] aria-[current]:bg-[#e0f6ef] aria-[current]:text-[#006a59]">
              {label}
            </Link>
          ))}
          <Link className="p-3 text-sm font-semibold text-[#007762] min-[480px]:hidden"
            onClick={() => setOpen(false)} href={view ? "/globalcare" : "/globalcare/portal?view=patient"}>
            {view ? "Plan care" : "Patient portal"}
          </Link>
        </nav>
        <Link href={view ? "/globalcare" : "/globalcare/portal?view=patient"}
          className="hidden items-center gap-2 rounded-lg bg-[#007b68] px-4 py-2.5 text-sm font-semibold text-white no-underline hover:bg-[#006253] min-[480px]:flex">
          {view ? "Plan care" : "Patient portal"} <ArrowUpRight size={16} />
        </Link>
        <button id="gc-menu-toggle" type="button" aria-expanded={open} aria-controls="gc-menu"
          aria-label="GlobalCare menu" onClick={() => setOpen(!open)}
          className="rounded-lg border border-[#cee4de] p-2 min-[1120px]:hidden">
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
    </header>
  );
}
