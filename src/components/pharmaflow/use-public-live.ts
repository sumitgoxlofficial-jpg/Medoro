"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Keeps a public screen (tracking page, TV board) current: SSE change events trigger a refetch, a slow poll covers
 * reconnects and hosts that drop long requests, and the tab catches up when it becomes visible again.
 */
export function usePublicLive<T>(fetchUrl: string, eventsUrl: string | null, pollMs = 15_000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<"connecting" | "live" | "polling">("connecting");
  const [updatedAt, setUpdatedAt] = useState<number>(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let stop = false;
    const load = async () => {
      try {
        const r = await fetch(fetchUrl, { cache: "no-store" });
        const j = (await r.json().catch(() => ({}))) as { data?: T; error?: string };
        if (stop) return;
        if (!r.ok) { setError(j.error ?? `Request failed (${r.status})`); return; }
        setError(null); setData(j.data ?? null); setUpdatedAt(Date.now());
      } catch { if (!stop) setError("You appear to be offline. Retrying…"); }
    };
    const schedule = (ms: number) => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(load, ms); };
    void load();
    const poll = setInterval(load, pollMs);
    let es: EventSource | null = null;
    if (eventsUrl && typeof EventSource !== "undefined") {
      es = new EventSource(eventsUrl);
      es.addEventListener("ready", () => setLive("live"));
      es.addEventListener("change", () => schedule(600));
      es.onerror = () => setLive("polling");
    } else {
      const t = setTimeout(() => setLive("polling"), 0);
      timer.current = t;
    }
    const vis = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", vis);
    return () => { stop = true; clearInterval(poll); es?.close(); if (timer.current) clearTimeout(timer.current); document.removeEventListener("visibilitychange", vis); };
  }, [fetchUrl, eventsUrl, pollMs]);
  return { data, error, live, updatedAt, setData };
}
