import { OP_BASE, getOpPartner } from "@/oppartner/auth";
import { redirect } from "next/navigation";
import { opSignOutAction } from "../actions";
import { OpNav } from "./nav";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await getOpPartner();
  if (!me) redirect(`${OP_BASE}/login`);
  return (
    <div className="min-h-screen flex max-[900px]:flex-col bg-[#F8FAFC]" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <aside data-workspace="" className="w-[240px] shrink-0 bg-[#0B5E5B] text-white flex flex-col max-[900px]:w-full">
        <div className="px-5 pt-5 pb-4 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/medoro-mark.png" alt="" className="size-9 rounded-[9px] bg-white p-[2px]" />
          <div><div className="text-[18px] font-bold leading-none">Medoro</div><div className="text-[10px] tracking-[.1em] uppercase text-white/55 mt-1">Operating partner</div></div>
        </div>
        <OpNav locked={me.mustChangePassword} />
        <div className="mt-auto px-5 py-4 border-t border-white/15 text-[12.5px] max-[900px]:mt-0">
          <div className="font-semibold">{me.orgName}</div>
          <div className="text-white/60">{me.code} · {me.repName}</div>
          <form action={opSignOutAction}><button className="mt-2 text-white/80 underline bg-transparent border-0 cursor-pointer p-0 text-[12.5px]">Sign out</button></form>
        </div>
      </aside>
      <main data-workspace="" className="flex-1 min-w-0 p-6 max-[600px]:p-4">{children}</main>
    </div>
  );
}
