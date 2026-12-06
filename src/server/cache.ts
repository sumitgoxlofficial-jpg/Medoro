import { log } from "./log";

type MemoryEntry = { value: string; expiresAt: number };

const memoryCache = new Map<string, MemoryEntry>();
const MAX_MEMORY_ENTRIES = 1000;

function upstashConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

function pruneMemory() {
  if (memoryCache.size <= MAX_MEMORY_ENTRIES) return;
  const now = Date.now();
  for (const [k, v] of memoryCache.entries()) {
    if (v.expiresAt <= now) memoryCache.delete(k);
  }
  while (memoryCache.size > MAX_MEMORY_ENTRIES) {
    const first = memoryCache.keys().next().value;
    if (!first) break;
    memoryCache.delete(first);
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const upstash = upstashConfig();
  if (upstash) {
    try {
      const res = await fetch(`${upstash.url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${upstash.token}` },
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        const body = (await res.json()) as { result: string | null };
        if (typeof body.result === "string") {
          return JSON.parse(body.result) as T;
        }
        return null;
      }
    } catch (e) {
      log.warn("Redis cacheGet failed; falling back to local LRU.", { key, err: e });
    }
  }

  const hit = memoryCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return JSON.parse(hit.value) as T;
}

export async function cacheSet<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
  const serialized = JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
  const ttl = Math.max(1, Math.min(ttlSeconds, 86_400));

  const upstash = upstashConfig();
  if (upstash) {
    try {
      await fetch(`${upstash.url}/set/${encodeURIComponent(key)}/${encodeURIComponent(serialized)}?EX=${ttl}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${upstash.token}` },
        signal: AbortSignal.timeout(1500),
      });
    } catch (e) {
      log.warn("Redis cacheSet failed; writing local LRU fallback.", { key, err: e });
    }
  }

  pruneMemory();
  memoryCache.set(key, { value: serialized, expiresAt: Date.now() + ttl * 1000 });
}

export async function cacheDel(prefixOrKey: string): Promise<void> {
  const upstash = upstashConfig();
  if (upstash) {
    try {
      await fetch(`${upstash.url}/del/${encodeURIComponent(prefixOrKey)}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${upstash.token}` },
        signal: AbortSignal.timeout(1500),
      });
    } catch {
      // ignore remote eviction failure
    }
  }
  for (const key of memoryCache.keys()) {
    if (key === prefixOrKey || key.startsWith(prefixOrKey)) {
      memoryCache.delete(key);
    }
  }
}

export async function cached<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
  const existing = await cacheGet<T>(key);
  if (existing !== null) return existing;
  const fresh = await loader();
  await cacheSet(key, fresh, ttlSeconds);
  return fresh;
}
