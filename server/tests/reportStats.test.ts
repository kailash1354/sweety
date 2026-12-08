// Tests for the report maths.
//
// These test the pure function in src/utils/reportStats.ts, so they run
// fast with no database.

import { describe, expect, it } from "vitest";
import { calculateReportStats, monthRange } from "../src/utils/reportStats";

describe("calculateReportStats", () => {
  it("finds the highest, lowest, average and count", () => {
    // Values: 100, 140, 120. Average is 120.0.
    const stats = calculateReportStats([100, 140, 120]);
    expect(stats.highest).toBe(140);
    expect(stats.lowest).toBe(100);
    expect(stats.average).toBe(120);
    expect(stats.count).toBe(3);
  });

  it("rounds the average to 1 decimal place", () => {
    // (100 + 101) / 2 = 100.5, and (100 + 101 + 102) / 3 = 101 exactly.
    expect(calculateReportStats([100, 101]).average).toBe(100.5);
    // (100 + 101 + 103) / 3 = 101.333..., rounded to 101.3.
    expect(calculateReportStats([100, 101, 103]).average).toBe(101.3);
  });

  it("works with a single reading", () => {
    const stats = calculateReportStats([98]);
    expect(stats).toEqual({ highest: 98, lowest: 98, average: 98, count: 1 });
  });

  it("returns nulls and a count of 0 when there are no readings", () => {
    // The UI uses these nulls to show a friendly empty state, not zeros.
    const stats = calculateReportStats([]);
    expect(stats).toEqual({ highest: null, lowest: null, average: null, count: 0 });
  });
});

describe("monthRange", () => {
  it("gives the first and last day of the month", () => {
    expect(monthRange("2026-10-15")).toEqual({
      start: "2026-10-01",
      end: "2026-10-31",
    });
    // February 2026 has 28 days (2026 is not a leap year).
    expect(monthRange("2026-02-10")).toEqual({
      start: "2026-02-01",
      end: "2026-02-28",
    });
  });
});
