import { getIndexNowKey } from "@/lib/seo-integrations";

export const dynamic = "force-dynamic";

/**
 * Serves the IndexNow domain ownership key at https://medoro.in/indexnow-key.txt when INDEXNOW_KEY is configured.
 * Passed via `keyLocation` when submitting URLs to https://api.indexnow.org/indexnow.
 */
export async function GET() {
  const key = getIndexNowKey();
  if (!key) {
    return new Response("IndexNow key not configured.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  return new Response(key, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
