// Report routes: daily, month-to-date and monthly summaries.
//
// All three reports are derived from one date the user picks (?date=).
//   GET /api/reports/daily?date=2026-10-15         that one day
//   GET /api/reports/month-to-date?date=2026-10-15 1 Oct to 15 Oct 2026
//   GET /api/reports/monthly?date=2026-10-15       the whole previous month
//
// Each report returns { startDate, endDate, stats, readings } where stats
// is { highest, lowest, average, count }. The daily report lists its
// readings with their slots; the other two list readings too, so the UI
// can show them if it wants. When there are no readings, the stats are
// null (not 0) and readings is an empty list.
//
// Reports are cached in Redis for 5 minutes (see cache/reportCache.ts).
// The cache is only a shortcut: when Redis is down the reports are built
// from the database exactly as before, so a request never fails because
// of the cache.

import { Router } from "express";
import {
  getCachedReport,
  reportCacheKey,
  setCachedReport,
} from "../cache/reportCache";
import { AuthRequest, requireAuth } from "../middleware/auth";
import { Report } from "../types";
import { buildReport } from "../utils/buildReport";
import { monthRange } from "../utils/reportStats";
import { toDateString } from "../utils/validation";

const router = Router();

// Every route in this file needs a logged-in user.
router.use(requireAuth);

/**
 * Build one report, from the cache when possible and from the database
 * otherwise. A cache miss builds the report and stores it for next time.
 * The cache never changes what a report contains — only how fast it comes.
 */
async function cachedReport(
  userId: number,
  kind: string,
  startDate: string,
  endDate: string
): Promise<Report> {
  const key = reportCacheKey(userId, kind, startDate, endDate);
  const cached = await getCachedReport(key);
  if (cached) return cached;
  const report = await buildReport(userId, startDate, endDate);
  // Store it for next time. We do not wait on the write finishing
  // before answering — the report is already built.
  void setCachedReport(key, report);
  return report;
}

// Read ?date= from the query, or fall back to today when it is missing.
function selectedDate(req: AuthRequest): string {
  const { date } = req.query;
  return typeof date === "string" && date ? date : toDateString(new Date());
}

// Daily report: only the selected date.
router.get("/daily", async (req: AuthRequest, res) => {
  const date = selectedDate(req);
  res.json(await cachedReport(req.userId as number, "daily", date, date));
});

// Month-to-date: from the 1st of the month up to the selected date.
// Example: selected 15 Oct 2026 -> 1 Oct to 15 Oct 2026.
router.get("/month-to-date", async (req: AuthRequest, res) => {
  const date = selectedDate(req);
  const start = date.slice(0, 8) + "01"; // Keep "YYYY-MM-" and use day 01.
  res.json(await cachedReport(req.userId as number, "month-to-date", start, date));
});

// Monthly: the whole previous month.
// Example: selected 15 Oct 2026 -> 1 Sep to 30 Sep 2026.
router.get("/monthly", async (req: AuthRequest, res) => {
  const date = selectedDate(req);
  // Step one month back from the selected date, then take that whole month.
  const [year, month] = date.split("-").map(Number);
  const previousMonth = new Date(year, month - 2, 1); // month - 2: JS months are 0-based.
  const range = monthRange(
    `${previousMonth.getFullYear()}-${String(previousMonth.getMonth() + 1).padStart(2, "0")}-01`
  );
  res.json(await cachedReport(req.userId as number, "monthly", range.start, range.end));
});

export default router;
