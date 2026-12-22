import { ALL_VIDEOS, partUrl, thumbUrl } from "@/data/tour-videos";
import { youtubeId } from "@/data/tour-youtube";
import { absoluteUrl } from "@/lib/seo";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * /video-sitemap.xml — Google & Bing video sitemap for all Medoro Pharmacy & Distribution product tour videos.
 */
export async function GET() {
  const items = ALL_VIDEOS.map((v) => {
    const loc = absoluteUrl(`/videos/${v.slug}`);
    const thumb = absoluteUrl(thumbUrl(v));
    const yt = v.kind === "part" ? youtubeId(v.slug) : undefined;
    const playerTag = yt ? `<video:player_loc>${esc(`https://www.youtube.com/embed/${yt}`)}</video:player_loc>` : "";
    const contentTag = v.kind === "part" ? `<video:content_loc>${esc(absoluteUrl(partUrl(v.slug)))}</video:content_loc>` : "";
    return [
      "<url>",
      `  <loc>${esc(loc)}</loc>`,
      "  <video:video>",
      `    <video:thumbnail_loc>${esc(thumb)}</video:thumbnail_loc>`,
      `    <video:title>${esc(v.title)}</video:title>`,
      `    <video:description>${esc(v.description)}</video:description>`,
      `    ${contentTag || playerTag}`,
      contentTag && playerTag ? `    ${playerTag}` : "",
      `    <video:duration>${Math.max(1, Math.round(v.seconds))}</video:duration>`,
      "    <video:publication_date>2026-11-26T00:00:00+05:30</video:publication_date>",
      "    <video:family_friendly>yes</video:family_friendly>",
      "  </video:video>",
      "</url>",
    ]
      .filter(Boolean)
      .join("\n");
  }).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n${items}\n</urlset>\n`;

  return new Response(xml, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
