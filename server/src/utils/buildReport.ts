// Build one report for a date range.
//
// This is the shared report logic used by both the report routes
// (src/routes/reports.ts) and the cache-warming job (src/jobs/worker.ts),
// so the two can never drift apart: a warmed report is exactly the
// report the API would have built itself.
//
// Loads only this user's readings in the range, then summarises them
// with calculateReportStats (see utils/reportStats.ts).

import { query } from "../db";
import { Report, TIME_SLOTS } from "../types";
import { calculateReportStats } from "../utils/reportStats";

/**
 * Build one report for a user and a date range.
 * BETWEEN includes both end dates, so a one-day report is start = end.
 */
export async function buildReport(
  userId: number,
  startDate: string,
  endDate: string
): Promise<Report> {
  const result = await query(
    "SELECT id, reading_date, slot, value FROM readings WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3 ORDER BY reading_date",
    [userId, startDate, endDate]
  );

  // Order the readings by slot within each day: morning first, dinner last.
  const readings = result.rows
    .map((row) => ({
      id: row.id as number,
      date: row.reading_date as string,
      slot: row.slot as Report["readings"][number]["slot"],
      value: row.value as number,
    }))
    .sort((a, b) =>
      a.date === b.date
        ? TIME_SLOTS.indexOf(a.slot) - TIME_SLOTS.indexOf(b.slot)
        : a.date.localeCompare(b.date)
    );

  const stats = calculateReportStats(readings.map((r) => r.value));
  return { startDate, endDate, stats, readings };
}
