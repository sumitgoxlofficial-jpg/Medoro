import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

const PRIVATE_PATHS = [
  "/app",
  "/staff",
  "/hms",
  "/dist",
  "/portal",
  "/operating-partner",
  "/certificate",
  "/api",
  "/print",
  "/device",
  "/support",
  "/offline",
  "/trial",
  "/pay",
  "/setup",
  "/offer",
  "/signin",
  "/signup",
  "/hospital-signup",
  "/distributor-signup",
  "/globalcare/portal",
  "/pharmacy/dashboard",
  "/pharmacy/admin",
  "/pharmacy/counters",
  "/pharmacy/kiosk",
  "/pharmacy/orders",
  "/pharmacy/reports",
  "/pharmacy/book",
  "/pharmacy/display",
  "/pharmacy/track",
  "/pharmacy-software-in/",
];

/**
 * /robots.txt: public commercial pages, guides, free tools and product pages are crawlable by search and AI
 * answer-discovery bots; authenticated workspaces, APIs, checkout/setup and clinical portals are disallowed.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: PRIVATE_PATHS,
      },
      {
        userAgent: ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Google-Extended"],
        allow: "/",
        disallow: PRIVATE_PATHS,
      },
    ],
    sitemap: [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/video-sitemap.xml`],
    host: SITE_URL,
  };
}
