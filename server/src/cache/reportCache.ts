// Redis cache for report responses.
//
// Reports are read far more often than readings change, so we cache each
// report for 5 minutes, keyed by user + report type + date range. The
// cache is only ever a shortcut: every function here FAILS OPEN. When
// Redis is down, or REDIS_URL is not set at all, we log one short warning
// and carry on with the database, so the API never crashes or fails a
// request because Redis is unavailable.
//
// The client is created lazily (the first time it is needed), because
// server/.env is loaded after this file is first imported. A tiny
// in-memory stand-in can be injected with setCacheClient — the unit test
// (tests/reportCache.test.ts) uses that instead of a real Redis.
//
// Connection settings: `enableOfflineQueue: false` means a command fails
// straight away when Redis is down instead of queueing forever, and the
// retry strategy gives up after the first failure instead of retrying
// for minutes. Both keep a broken Redis from slowing the API down.

import Redis from "ioredis";
import { Report } from "../types";

// How long a cached report lives, in seconds (5 minutes).
export const REPORT_CACHE_TTL_SECONDS = 300;

// The smallest part of a Redis client we use. ioredis matches this shape,
// and the unit test passes a small in-memory fake with the same methods.
export interface CacheClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: string, seconds: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
  scan(cursor: string, ...args: (string | number)[]): Promise<[string, string[]]>;
}

// One shared client, created the first time it is needed.
let client: CacheClient | null = null;
// True once we have tried (and failed) to set a client up, so we only
// warn about a missing Redis once instead of on every request.
let warned = false;

function warnOnce(message: string): void {
  if (warned) return;
  warned = true;
  console.warn(`[cache] ${message}`);
}

// Use a stand-in client (the unit test does this). Pass null to go back
// to the real Redis client.
export function setCacheClient(next: CacheClient | null): void {
  client = next;
  warned = false;
}

// Build the real Redis client from REDIS_URL, or null when there is no
// URL to connect to. The client is created once and reused.
function getClient(): CacheClient | null {
  if (client) return client;
  const url = process.env.REDIS_URL;
  if (!url) {
    warnOnce("REDIS_URL is not set — reports will be read from the database.");
    return null;
  }
  try {
    const redis = new Redis(url, {
      // Do not queue commands while disconnected: fail fast instead.
      enableOfflineQueue: false,
      // One quick retry, then give up — a slow Redis must not slow the API.
      maxRetriesPerRequest: 1,
      retryStrategy: () => null,
    });
    // ioredis emits "error" when the connection drops. Without a listener
    // that event crashes the process, so we swallow it (the commands
    // themselves still fail, and we fall back to the database).
    redis.on("error", (error: Error) => {
      warnOnce(`Redis is unavailable (${error.message}) — reading reports from the database.`);
    });
    client = redis as unknown as CacheClient;
    return client;
  } catch (error) {
    warnOnce(`Could not connect to Redis (${(error as Error).message}) — reading reports from the database.`);
    return null;
  }
}

// The cache key for one report: user + report type + date range, so two
// users (or two dates) never share a cached report.
export function reportCacheKey(
  userId: number,
  kind: string,
  startDate: string,
  endDate: string
): string {
  return `report:${userId}:${kind}:${startDate}:${endDate}`;
}

// Read a cached report, or null on a miss or when Redis is unavailable.
export async function getCachedReport(key: string): Promise<Report | null> {
  const redis = getClient();
  if (!redis) return null;
  try {
    const raw = await redis.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as Report;
  } catch {
    // A broken value (or a broken Redis) is just a cache miss.
    return null;
  }
}

// Store a report in the cache for 5 minutes. Never throws: a failed
// write only means the next request reads from the database instead.
export async function setCachedReport(key: string, report: Report): Promise<void> {
  const redis = getClient();
  if (!redis) return;
  try {
    await redis.set(key, JSON.stringify(report), "EX", REPORT_CACHE_TTL_SECONDS);
  } catch {
    // Ignore: caching is a shortcut, not a requirement.
  }
}

// Forget every cached report for one user. Called whenever that user's
// readings change (add, edit or delete), so a report never shows stale
// numbers. Uses SCAN (not KEYS) so a big cache is not blocked, and
// never throws.
export async function invalidateUserReports(userId: number): Promise<void> {
  const redis = getClient();
  if (!redis) return;
  try {
    const pattern = `report:${userId}:*`;
    let cursor = "0";
    do {
      const [nextCursor, keys] = await redis.scan(cursor, "MATCH", pattern, "COUNT", 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } while (cursor !== "0");
  } catch {
    // Ignore: the cached reports expire after 5 minutes on their own.
  }
}

// Close the Redis connection. Used when the server shuts down (and by
// tests, so the test process can exit).
export async function closeCache(): Promise<void> {
  if (client && typeof (client as unknown as { quit?: () => Promise<unknown> }).quit === "function") {
    try {
      await (client as unknown as { quit: () => Promise<unknown> }).quit();
    } catch {
      // Ignore: we are shutting down anyway.
    }
  }
  client = null;
}
