import { collectSeoInventory, fetchGscPerformance } from "@/domain/seo/dashboard";
import { requireStaff } from "@/staff/auth";
import { Kpi, Panel, th, td } from "../ui";
import { SeoOperationsPanel } from "./view";

export const dynamic = "force-dynamic";

export default async function StaffSeoPage() {
  await requireStaff(["super_admin"]);
  const inventory = collectSeoInventory();
  const gsc = await fetchGscPerformance(28);
  const connectedCount = inventory.integrations.filter((i) => i.configured).length;

  return (
    <>
      <div className="grid gap-3 grid-cols-2 min-[1100px]:grid-cols-4">
        <Kpi l="Canonical Sitemap URLs" v={String(inventory.totalSitemapUrls)} d={`${inventory.videoSitemapUrls} video watch URLs in /video-sitemap.xml`} />
        <Kpi l="Programmatic Compliance" v={inventory.metadataCompliance.warnings.length === 0 ? "100% Pass" : `${inventory.metadataCompliance.warnings.length} Warnings`} d={`${inventory.metadataCompliance.checked} dataset pages checked`} />
        <Kpi l="Connected Platforms" v={`${connectedCount} / ${inventory.integrations.length}`} d="Environment-backed search & analytics" />
        <Kpi l="GSC Search Data" v={gsc.connected ? `${gsc.rows.length} queries` : "Not Connected"} d={gsc.connected ? "28-day live API window" : "Zero fabricated metrics"} />
      </div>

      <SeoOperationsPanel integrations={inventory.integrations} />

      <div className="grid gap-4 grid-cols-1 min-[1000px]:grid-cols-2">
        <Panel title="Indexable URL Architecture Breakdown">
          <div className="overflow-auto">
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="bg-[#FAFBFB] text-muted text-[12px]">
                  <th className={th}>Page Cluster</th>
                  <th className={th + " text-right"}>URLs</th>
                </tr>
              </thead>
              <tbody>
                {inventory.breakdown.map((b) => (
                  <tr key={b.label}>
                    <td className={td}>{b.label}</td>
                    <td className={td + " text-right tnum font-semibold"}>{b.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Google Search Console Queries (28 Days)">
          {gsc.connected && gsc.rows.length ? (
            <div className="overflow-auto">
              <table className="w-full border-collapse text-[13.5px]">
                <thead>
                  <tr className="bg-[#FAFBFB] text-muted text-[12px]">
                    <th className={th}>Query</th>
                    <th className={th + " text-right"}>Clicks</th>
                    <th className={th + " text-right"}>Impr.</th>
                    <th className={th + " text-right"}>CTR %</th>
                    <th className={th + " text-right"}>Avg Pos</th>
                  </tr>
                </thead>
                <tbody>
                  {gsc.rows.map((r) => (
                    <tr key={r.key}>
                      <td className={td + " font-medium"}>{r.key}</td>
                      <td className={td + " text-right tnum"}>{r.clicks}</td>
                      <td className={td + " text-right tnum"}>{r.impressions}</td>
                      <td className={td + " text-right tnum"}>{r.ctr}%</td>
                      <td className={td + " text-right tnum font-semibold"}>{r.position}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-4 text-[13.5px] text-muted space-y-2">
              <p className="m-0 font-semibold text-ink">{gsc.source}: Data Unavailable</p>
              <p className="m-0">{gsc.message}</p>
              <p className="m-0 text-[12px]">No simulated or placeholder traffic numbers are displayed.</p>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
