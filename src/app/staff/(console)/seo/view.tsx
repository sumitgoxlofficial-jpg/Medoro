"use client";

import { useState } from "react";
import type { IntegrationStatusItem } from "@/lib/seo-integrations";
import { Panel, td, th } from "../ui";

type LiveAuditResult = {
  url: string;
  status: number;
  title: string;
  titleLength: number;
  descriptionLength: number;
  canonical: string;
  h1Count: number;
  jsonLdBlocks: number;
  psi: {
    available: boolean;
    performanceScore?: number | null;
    seoScore?: number | null;
    lcp?: string | null;
    cls?: string | null;
    inp?: string | null;
    note?: string;
  };
};

const QUICK_PATHS = ["/", "/hospital", "/hospital/automation", "/pharmaflow", "/pharmacy", "/distribution", "/globalcare", "/about-medoro", "/blog"];

export function SeoOperationsPanel({ integrations }: { integrations: IntegrationStatusItem[] }) {
  const [targetPath, setTargetPath] = useState("/");
  const [auditing, setAuditing] = useState(false);
  const [audit, setAudit] = useState<LiveAuditResult | null>(null);
  const [auditErr, setAuditErr] = useState<string | null>(null);

  const [pinging, setPinging] = useState(false);
  const [pingResult, setPingResult] = useState<string | null>(null);

  const runAudit = async () => {
    setAuditing(true);
    setAuditErr(null);
    try {
      const res = await fetch("/api/seo/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: targetPath }),
      });
      const json = await res.json();
      if (!res.ok) setAuditErr(json.error || `HTTP ${res.status}`);
      else setAudit(json as LiveAuditResult);
    } catch (e) {
      setAuditErr(String(e));
    } finally {
      setAuditing(false);
    }
  };

  const triggerIndexNow = async () => {
    setPinging(true);
    setPingResult(null);
    try {
      const res = await fetch("/api/seo/indexnow", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const json = await res.json();
      setPingResult(json.message || `HTTP ${res.status}`);
    } catch (e) {
      setPingResult(String(e));
    } finally {
      setPinging(false);
    }
  };

  return (
    <div className="grid gap-4 grid-cols-1">
      <Panel title="Live URL Technical SEO & PageSpeed Insights Inspector">
        <div className="p-4 flex flex-col gap-3">
          <div className="flex flex-wrap gap-2 items-center">
            <select
              aria-label="Select public path"
              value={targetPath}
              onChange={(e) => setTargetPath(e.target.value)}
              className="h-9 rounded-md border border-[#D4D9DC] bg-white px-2.5 text-[13.5px]"
            >
              {QUICK_PATHS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={targetPath}
              onChange={(e) => setTargetPath(e.target.value)}
              placeholder="/hospital"
              className="h-9 rounded-md border border-[#D4D9DC] bg-white px-3 text-[13.5px] min-w-[220px]"
            />
            <button
              type="button"
              onClick={runAudit}
              disabled={auditing}
              className="h-9 px-4 rounded-md bg-teal text-white text-[13px] font-semibold cursor-pointer disabled:opacity-60"
            >
              {auditing ? "Auditing live URL..." : "Run Live SEO & PageSpeed Audit"}
            </button>
            <button
              type="button"
              onClick={triggerIndexNow}
              disabled={pinging}
              className="h-9 px-4 rounded-md border border-[#D4D9DC] bg-white text-ink text-[13px] font-semibold cursor-pointer disabled:opacity-60"
            >
              {pinging ? "Submitting..." : "Ping IndexNow (All Canonical URLs)"}
            </button>
          </div>
          {pingResult ? <p className="m-0 text-[13px] text-ink font-medium">{pingResult}</p> : null}
          {auditErr ? <p className="m-0 text-[13px] text-[#B3261E]">{auditErr}</p> : null}
          {audit ? (
            <div className="rounded-lg border border-[#E6E8EB] bg-[#FAFBFB] p-3.5 text-[13px] grid gap-2 grid-cols-1 min-[900px]:grid-cols-2">
              <div>
                <p className="m-0 font-semibold text-ink">{audit.url} · HTTP {audit.status}</p>
                <p className="m-0 mt-1 text-muted">Title ({audit.titleLength} chars): <span className="text-ink">{audit.title}</span></p>
                <p className="m-0 mt-1 text-muted">Description: {audit.descriptionLength} chars · H1: {audit.h1Count} · JSON-LD blocks: {audit.jsonLdBlocks}</p>
                <p className="m-0 mt-1 text-muted">Canonical: <span className="text-ink">{audit.canonical || "(missing)"}</span></p>
              </div>
              <div>
                <p className="m-0 font-semibold text-ink">Mobile PageSpeed Insights</p>
                {audit.psi.available ? (
                  <p className="m-0 mt-1 text-ink">
                    Performance: <b>{audit.psi.performanceScore ?? "—"}</b> · SEO: <b>{audit.psi.seoScore ?? "—"}</b> · LCP: <b>{audit.psi.lcp ?? "—"}</b> · CLS: <b>{audit.psi.cls ?? "—"}</b> · INP/TBT: <b>{audit.psi.inp ?? "—"}</b>
                  </p>
                ) : (
                  <p className="m-0 mt-1 text-muted">{audit.psi.note || "PageSpeed API did not return lab metrics."}</p>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </Panel>

      <Panel title="Search Engine & Analytics Integrations">
        <div className="overflow-auto">
          <table className="w-full border-collapse min-w-[720px] text-[13.5px]">
            <thead>
              <tr className="bg-[#FAFBFB] text-muted text-[12px]">
                <th className={th}>Platform</th>
                <th className={th}>Ecosystem</th>
                <th className={th}>Status</th>
                <th className={th}>Environment Variables / Setup</th>
              </tr>
            </thead>
            <tbody>
              {integrations.map((item) => (
                <tr key={item.id}>
                  <td className={td + " font-semibold"}>{item.name}</td>
                  <td className={td}>{item.ecosystem}</td>
                  <td className={td}>
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${item.configured ? "bg-[#E6F4F1] text-[#0B5E5B]" : "bg-[#F3F4F6] text-[#4B5563]"}`}>
                      {item.mode}
                    </span>
                  </td>
                  <td className={td + " text-muted"}>{item.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
