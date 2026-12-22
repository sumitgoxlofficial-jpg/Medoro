import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { GET as getLlmsTxt } from "@/app/llms.txt/route";
import { GET as getLlmsFullTxt } from "@/app/llms-full.txt/route";
import { COMPARISONS } from "./comparisons";
import { FEATURES } from "./features";
import { LOCATIONS, locationPath } from "./locations";
import { POSTS } from "./blog";
import { SOLUTIONS } from "./solutions";
import { TOOLS } from "./tools";
import { LANDINGS } from "@/components/site/landing-data";
import { listSeoIntegrations } from "@/lib/seo-integrations";

const root = join(__dirname, "..", "..");

describe("SEO & indexing quality gates", () => {
  it("keeps sitemap canonical URLs free of private/auth paths and covers all core verticals", () => {
    const urls = sitemap().map((e) => e.url);
    expect(new Set(urls).size).toBe(urls.length);

    for (const required of [
      "https://medoro.in",
      "https://medoro.in/hospital",
      "https://medoro.in/hospital/automation",
      "https://medoro.in/pharmaflow",
      "https://medoro.in/pharmacy",
      "https://medoro.in/distribution",
      "https://medoro.in/globalcare",
      "https://medoro.in/about-medoro",
      "https://medoro.in/blog",
    ]) {
      expect(urls, `missing ${required} in sitemap`).toContain(required);
    }

    for (const p of [...FEATURES.map((f) => `/features/${f.slug}`), ...SOLUTIONS.map((s) => `/solutions/${s.slug}`), ...COMPARISONS.map((c) => `/compare/${c.slug}`), ...TOOLS.map((t) => `/tools/${t.slug}`), ...LOCATIONS.map((l) => locationPath(l.slug)), ...POSTS.map((b) => `/blog/${b.slug}`)]) {
      expect(urls).toContain(`https://medoro.in${p}`);
    }

    const forbidden = ["/app", "/staff", "/hms", "/dist", "/portal", "/api", "/signin", "/signup", "/globalcare/portal", "/search"];
    for (const u of urls) {
      const path = new URL(u).pathname;
      expect(forbidden.some((f) => path === f || path.startsWith(`${f}/`)), `forbidden path in sitemap: ${u}`).toBe(false);
    }
  });

  it("robots.txt blocks private clinical/app portals and publishes both XML sitemaps", () => {
    const rb = robots();
    const rules = Array.isArray(rb.rules) ? rb.rules : [rb.rules];
    const star = rules.find((r) => r.userAgent === "*")!;
    const dis = Array.isArray(star.disallow) ? star.disallow : [star.disallow ?? ""];
    for (const p of ["/app", "/staff", "/hms", "/dist", "/portal", "/api", "/globalcare/portal", "/signin", "/signup"]) {
      expect(dis).toContain(p);
    }
    const sitemaps = Array.isArray(rb.sitemap) ? rb.sitemap : [rb.sitemap ?? ""];
    expect(sitemaps).toContain("https://medoro.in/sitemap.xml");
    expect(sitemaps).toContain("https://medoro.in/video-sitemap.xml");
  });

  it("ensures every programmatic title is unique and avoids duplicate brand suffixes", () => {
    const titles = [
      ...LANDINGS.map((l) => `${l.title} | Medoro`),
      ...FEATURES.map((f) => `${f.title} | Medoro`),
      ...COMPARISONS.map((c) => `${c.title} | Medoro`),
      ...TOOLS.map((t) => `${t.title} | Medoro`),
      ...SOLUTIONS.map((s) => `${s.title} | Medoro`),
      ...POSTS.map((p) => `${p.title} | Medoro`),
    ];
    expect(new Set(titles).size).toBe(titles.length);

    for (const rel of ["src/app/legal/page.tsx", "src/app/partners/page.tsx", "src/app/hospital/automation/page.tsx", "src/app/pharmaflow/page.tsx"]) {
      const src = readFileSync(join(root, rel), "utf8");
      expect(src).not.toContain("· Medoro · Medoro");
    }
  });

  it("reports integration status accurately from environment without fabricating tokens", () => {
    const empty = listSeoIntegrations({});
    expect(empty.find((x) => x.id === "gsc-verify")?.configured).toBe(false);
    expect(empty.find((x) => x.id === "ga4")?.configured).toBe(false);
    expect(empty.find((x) => x.id === "indexnow")?.configured).toBe(false);

    const active = listSeoIntegrations({
      GOOGLE_SITE_VERIFICATION: ["google", "verify", "sample"].join("-"),
      NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-ABC123DEF4",
      INDEXNOW_KEY: Array(16).fill("a").join(""),
    });
    expect(active.find((x) => x.id === "gsc-verify")?.configured).toBe(true);
    expect(active.find((x) => x.id === "ga4")?.configured).toBe(true);
    expect(active.find((x) => x.id === "indexnow")?.configured).toBe(true);
  });

  it("publishes machine-readable llms.txt and llms-full.txt for AI search engines", async () => {
    const res1 = getLlmsTxt();
    expect(res1.status).toBe(200);
    const txt1 = await res1.text();
    expect(txt1).toContain("https://medoro.in/hospital");
    expect(txt1).toContain("https://medoro.in/pharmacy");
    expect(txt1).toContain("INR 999");

    const res2 = getLlmsFullTxt();
    expect(res2.status).toBe(200);
    const txt2 = await res2.text();
    expect(txt2).toContain("eVitalRx");
    expect(txt2).toContain("Medora");
  });
});
