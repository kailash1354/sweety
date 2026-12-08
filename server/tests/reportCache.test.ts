// Tests for the report cache.
//
// These test src/cache/reportCache.ts with a small in-memory fake
// instead of a real Redis, so they run fast with no services. The fake
// has the same four methods the cache uses (get, set, del, scan). The
// real Redis path is checked end to end against the running server.

import { afterEach, describe, expect, it } from "vitest";
import {
  getCachedReport,
  invalidateUserReports,
  reportCacheKey,
  setCacheClient,
  setCachedReport,
} from "../src/cache/reportCache";
import { CacheClient } from "../src/cache/reportCache";
import { Report } from "../src/types";

// A tiny in-memory stand-in for Redis: a Map, plus the scan pattern
// matching the cache uses (a prefix followed by "*").
class FakeCache implements CacheClient {
  private store = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<unknown> {
    this.store.set(key, value);
    return "OK";
  }

  async del(...keys: string[]): Promise<number> {
    let removed = 0;
    for (const key of keys) {
      if (this.store.delete(key)) removed += 1;
    }
    return removed;
  }

  async scan(
    _cursor: string,
    ...args: (string | number)[]
  ): Promise<[string, string[]]> {
    // The cache calls scan(cursor, "MATCH", pattern, "COUNT", 100).
    const pattern = String(args[1]);
    const prefix = pattern.replace("*", "");
    const keys = [...this.store.keys()].filter((key) => key.startsWith(prefix));
    return ["0", keys];
  }
}

const sampleReport: Report = {
  startDate: "2026-10-15",
  endDate: "2026-10-15",
  stats: { highest: 140, lowest: 100, average: 120, count: 3 },
  readings: [
    { id: 1, date: "2026-10-15", slot: "Morning (fasting)", value: 100 },
  ],
};

afterEach(() => {
  // Put the real Redis client back after every test.
  setCacheClient(null);
});

describe("reportCacheKey", () => {
  it("keeps different users, kinds and ranges apart", () => {
    const key = reportCacheKey(7, "daily", "2026-10-15", "2026-10-15");
    expect(key).toBe("report:7:daily:2026-10-15:2026-10-15");
    expect(reportCacheKey(8, "daily", "2026-10-15", "2026-10-15")).not.toBe(key);
    expect(reportCacheKey(7, "monthly", "2026-10-15", "2026-10-15")).not.toBe(key);
  });
});

describe("getCachedReport / setCachedReport", () => {
  it("stores a report and reads it back", async () => {
    setCacheClient(new FakeCache());
    const key = reportCacheKey(7, "daily", "2026-10-15", "2026-10-15");
    expect(await getCachedReport(key)).toBeNull();
    await setCachedReport(key, sampleReport);
    expect(await getCachedReport(key)).toEqual(sampleReport);
  });

  it("returns null when Redis is unavailable, instead of throwing", async () => {
    // A client that always fails: every cache call must still answer.
    const broken: CacheClient = {
      get: async () => {
        throw new Error("Redis is down");
      },
      set: async () => {
        throw new Error("Redis is down");
      },
      del: async () => {
        throw new Error("Redis is down");
      },
      scan: async () => {
        throw new Error("Redis is down");
      },
    };
    setCacheClient(broken);
    const key = reportCacheKey(7, "daily", "2026-10-15", "2026-10-15");
    await expect(getCachedReport(key)).resolves.toBeNull();
    await expect(setCachedReport(key, sampleReport)).resolves.toBeUndefined();
    await expect(invalidateUserReports(7)).resolves.toBeUndefined();
  });
});

describe("invalidateUserReports", () => {
  it("forgets one user's reports and keeps another user's", async () => {
    const fake = new FakeCache();
    setCacheClient(fake);
    await setCachedReport(reportCacheKey(7, "daily", "2026-10-15", "2026-10-15"), sampleReport);
    await setCachedReport(reportCacheKey(7, "monthly", "2026-09-01", "2026-09-30"), sampleReport);
    await setCachedReport(reportCacheKey(8, "daily", "2026-10-15", "2026-10-15"), sampleReport);

    await invalidateUserReports(7);

    expect(await getCachedReport(reportCacheKey(7, "daily", "2026-10-15", "2026-10-15"))).toBeNull();
    expect(await getCachedReport(reportCacheKey(7, "monthly", "2026-09-01", "2026-09-30"))).toBeNull();
    // User 8's report is untouched.
    expect(await getCachedReport(reportCacheKey(8, "daily", "2026-10-15", "2026-10-15"))).toEqual(sampleReport);
  });
});
