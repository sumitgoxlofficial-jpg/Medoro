import Link from "next/link";
import { HeartPulse } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/badge";
import { Card, CardHead } from "@/components/ui/card";
import { PageHead } from "@/components/page-head";
import type { DashTone, RoleDashboard } from "@/domain/hms/command/role-dashboard";

const VALUE_TONE: Record<DashTone, string> = { normal: "text-ink-strong", warn: "text-amber-700", critical: "text-red-700" };
const badgeTone = (b?: string): Tone => (/critical|urgent|stat/i.test(b ?? "") ? "red" : /pending|waiting|verify|quarantine|partial/i.test(b ?? "") ? "amber" : "gray");

/** Role-specific landing dashboard. Server component: all values arrive pre-computed from the database. */
export function RoleDashboardView({ dash }: { dash: RoleDashboard }) {
  return (
    <div className="flex flex-col gap-5 max-w-[1400px]" data-testid="role-dashboard" data-role={dash.role}>
      <PageHead icon={HeartPulse} title={dash.title} sub={dash.subtitle} />

      {dash.notice ? (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-900">
          {dash.notice}
        </div>
      ) : null}

      <div className="flex gap-2 flex-wrap" aria-label="Quick actions">
        {dash.actions.map((a) => (
          <Link key={a.href + a.label} href={a.href} className="inline-flex items-center h-9 px-3.5 rounded-lg bg-teal text-white text-[13px] font-semibold no-underline hover:brightness-110">
            {a.label}
          </Link>
        ))}
      </div>

      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(190px,1fr))]">
        {dash.tiles.map((t) => {
          const body = (
            <Card className="workspace-stat p-3.5 h-full">
              <div className="text-[12px] text-muted">{t.label}</div>
              <div className={`mt-1 text-[26px] font-semibold leading-tight ${VALUE_TONE[t.tone ?? "normal"]}`}>{t.value}</div>
              {t.hint ? <div className="text-[11.5px] text-faint mt-0.5">{t.hint}</div> : null}
            </Card>
          );
          return t.href ? (
            <Link key={t.label} href={t.href} className="no-underline text-inherit" data-testid="dash-tile">{body}</Link>
          ) : (
            <div key={t.label} data-testid="dash-tile">{body}</div>
          );
        })}
      </div>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        {dash.lists.map((l) => (
          <Card key={l.title} className="p-4">
            <CardHead title={l.title} className="px-0 pt-0" right={l.href ? <Link href={l.href} className="text-[12.5px] text-teal no-underline">Open →</Link> : undefined} />
            {l.rows.length === 0 ? (
              <div className="text-[13px] text-muted py-3">{l.empty}</div>
            ) : (
              <ul className="m-0 p-0 list-none flex flex-col divide-y divide-line">
                {l.rows.map((r, i) => (
                  <li key={i} className="py-2 flex items-center gap-2 justify-between">
                    <div className="min-w-0">
                      {r.href ? <Link href={r.href} className="text-[13.5px] font-medium text-ink no-underline hover:text-teal">{r.primary}</Link> : <div className="text-[13.5px] font-medium">{r.primary}</div>}
                      {r.secondary ? <div className="text-[12px] text-muted truncate">{r.secondary}</div> : null}
                    </div>
                    {r.badge ? <Badge tone={badgeTone(r.badge)}>{r.badge}</Badge> : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
