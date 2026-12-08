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
// Every report is built straight from the database, each time it is
// asked for.

import { Router } from "express";
import { AuthRequest, requireAuth } from "../middleware/auth";
import { buildReport } from "../utils/buildReport";
import { monthRange } from "../utils/reportStats";
import { toDateString } from "../utils/validation";

const router = Router();

// Every route in this file needs a logged-in user.
router.use(requireAuth);

// Read ?date= from the query, or fall back to today when it is missing.
function selectedDate(req: AuthRequest): string {
  const { date } = req.query;
  return typeof date === "string" && date ? date : toDateString(new Date());
}

// Daily report: only the selected date.
router.get("/daily", async (req: AuthRequest, res) => {
  const date = selectedDate(req);
  res.json(await buildReport(req.userId as number, date, date));
});

// Month-to-date: from the 1st of the month up to the selected date.
// Example: selected 15 Oct 2026 -> 1 Oct to 15 Oct 2026.
router.get("/month-to-date", async (req: AuthRequest, res) => {
  const date = selectedDate(req);
  const start = date.slice(0, 8) + "01"; // Keep "YYYY-MM-" and use day 01.
  res.json(await buildReport(req.userId as number, start, date));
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
  res.json(await buildReport(req.userId as number, range.start, range.end));
});

export default router;
