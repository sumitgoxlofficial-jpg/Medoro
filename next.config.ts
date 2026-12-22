import type { NextConfig } from "next";

/**
 * Changes on every build. The service worker is registered as /sw.js?v=<this> and names its build-file cache after it,
 * because Turbopack can keep a chunk's file name when its content changes: a cache-first copy would otherwise keep
 * serving the old code (e.g. a counter worker without the screens a new release added).
 */
const BUILD_ID = process.env.RENDER_GIT_COMMIT?.slice(0, 12) || process.env.SOURCE_COMMIT?.slice(0, 12) || Date.now().toString(36);

// The Docker image (NEXT_OUTPUT=standalone) is also built on small free-tier builders (Render) that report dozens of CPUs but
// have little memory: Next then starts one prerender worker per CPU and the build is killed (OOM) at "Collecting page data".
const dockerBuild = process.env.NEXT_OUTPUT === "standalone";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  serverExternalPackages: ["@node-rs/argon2", "pg", "baileys"],
  poweredByHeader: false,
  // Path-based hospital deployment (e.g. www.examplehospital.in/hmis): build with NEXT_BASE_PATH=/hmis.
  // Unset for sub-domain deployments (hmis.examplehospital.in). See docs/hmis/MEDORO_DOMAIN_AND_SSL_SETUP.md.
  basePath: process.env.NEXT_BASE_PATH && /^\/[a-z0-9-]+$/.test(process.env.NEXT_BASE_PATH) ? process.env.NEXT_BASE_PATH : undefined,
  // Builds type-check app code only (tsconfig.build.json): the Docker image has no tests/, and `pnpm typecheck` covers the rest.
  typescript: { tsconfigPath: "tsconfig.build.json" },
  enablePrerenderSourceMaps: dockerBuild ? false : undefined,
  experimental: {
    ...(dockerBuild ? { cpus: 2 } : {}),
    serverActions: { bodySizeLimit: "11mb", allowedOrigins: process.env.ALLOWED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean) },
  },
  outputFileTracingIncludes: { "/api/ready": ["./prisma/migrations/**/*"] },
  // Tour videos, thumbnails and captions are static files the CDN serves; never bundle them into server functions
  // (the tracer otherwise copies ~175 MB into every function and Vercel splits the app past its function limit).
  outputFileTracingExcludes: { "*": ["./public/videos/**/*"] },
  // Short addresses for the team sign-in pages. They are not linked from the public site: staff use these directly.
  async redirects() {
    return [
      { source: "/hrms", destination: "/staff/employee", permanent: false },
      // Clean canonical aliases so standard SaaS and search paths land on canonical product pages without duplicate content.
      { source: "/about", destination: "/about-medoro", permanent: true },
      { source: "/pricing", destination: "/pharmacy", permanent: true },
      { source: "/demo", destination: "/start", permanent: true },
      { source: "/resources", destination: "/blog", permanent: true },
      { source: "/guides", destination: "/blog", permanent: true },
      { source: "/automation", destination: "/hospital/automation", permanent: true },
      { source: "/hospital-management-software", destination: "/hospital", permanent: true },
      { source: "/hospital-erp-software", destination: "/hospital", permanent: true },
      { source: "/clinic-management-software", destination: "/solutions/clinics", permanent: true },
      { source: "/medical-store-billing-software", destination: "/pharmacy-billing-software", permanent: true },
      // Local SEO pages live at /pharmacy-software-in-<place> (rewritten below); the route's own address points there.
      { source: "/pharmacy-software-in/:location", destination: "/pharmacy-software-in-:location", permanent: true },
    ];
  },
  // The App Router can't put a parameter inside a segment ("pharmacy-software-in-[location]"), so the public address
  // is rewritten to src/app/pharmacy-software-in/[location]. Real routes (e.g. /pharmacy-software-in-india) win first.
  async rewrites() {
    return [
      { source: "/pharmacy-software-in-:location", destination: "/pharmacy-software-in/:location" },
      // The logo address published in the site's structured data (Organization.logo): the square brand logo.
      { source: "/logo.png", destination: "/medoro-logo.png" },
    ];
  },
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] }, { source: "/_next/static/:path*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }] }];
  },
};

export default nextConfig;