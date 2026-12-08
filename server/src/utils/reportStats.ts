// Report maths: turn a list of readings into high / low / average / count.
//
// This is a small "pure" function — it takes numbers in and returns numbers
// out, with no database involved — so it is easy to test.

import { ReportStats } from "../types";

/**
 * Work out the summary numbers for a list of readings.
 *
 * - highest: the biggest value, or null when there are no readings.
 * - lowest: the smallest value, or null when there are no readings.
 * - average: the mean, rounded to 1 decimal place, or null when empty.
 * - count: how many readings there were.
 *
 * We return null (not 0) for an empty list, so the UI can show a friendly
 * "no readings yet" message instead of a misleading 0.
 */
export function calculateReportStats(values: number[]): ReportStats {
  // No readings: there is nothing to average, so say so with nulls.
  if (values.length === 0) {
    return { highest: null, lowest: null, average: null, count: 0 };
  }

  // Math.max(...values) would break on a very long list, so loop instead.
  let highest = values[0];
  let lowest = values[0];
  let total = 0;

  for (const value of values) {
    if (value > highest) highest = value;
    if (value < lowest) lowest = value;
    total += value;
  }

  // Round to 1 decimal place: multiply by 10, round, then divide by 10.
  const average = Math.round((total / values.length) * 10) / 10;

  return { highest, lowest, average, count: values.length };
}

/**
 * First and last dates of the month that contains `date`.
 * Example: "2026-10-15" gives "2026-10-01" to "2026-10-31".
 */
export function monthRange(date: string): { start: string; end: string } {
  const [year, month] = date.split("-").map(Number);
  // new Date(year, month, 0) is the last day of the previous month, and
  // because `month` here is 1-based, that is the last day of this month.
  const lastDay = new Date(year, month, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    start: `${year}-${pad(month)}-01`,
    end: `${year}-${pad(month)}-${pad(lastDay)}`,
  };
}
