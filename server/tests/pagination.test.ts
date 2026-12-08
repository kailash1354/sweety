// Tests for pagination.
//
// These test the pure function in src/utils/pagination.ts, so they run
// fast with no database. The HTTP shape (the { readings, page, limit,
// total, totalPages } object) is tested against the real database in
// tests/readingsApi.test.ts.

import { describe, expect, it } from "vitest";
import { parsePagination, totalPages } from "../src/utils/pagination";

describe("parsePagination", () => {
  it("defaults to page 1 and limit 20 when nothing is given", () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 20, offset: 0 });
  });

  it("reads page and limit from the query", () => {
    // Page 3 of 10: skip the first 20 rows.
    expect(parsePagination({ page: "3", limit: "10" })).toEqual({
      page: 3,
      limit: 10,
      offset: 20,
    });
  });

  it("clamps a limit above 100 down to 100", () => {
    expect(parsePagination({ limit: "500" }).limit).toBe(100);
    expect(parsePagination({ limit: "100" }).limit).toBe(100);
  });

  it("falls back to the defaults for bad values", () => {
    // "abc" is not a number, 0 and -2 are not real pages, "2.5" is not
    // a whole number — all of them mean "use the default".
    expect(parsePagination({ page: "abc" }).page).toBe(1);
    expect(parsePagination({ page: "0" }).page).toBe(1);
    expect(parsePagination({ page: "-2" }).page).toBe(1);
    expect(parsePagination({ page: "2.5" }).page).toBe(1);
    expect(parsePagination({ limit: "abc" }).limit).toBe(20);
    expect(parsePagination({ limit: "0" }).limit).toBe(20);
  });
});

describe("totalPages", () => {
  it("works out the page count from the total", () => {
    expect(totalPages(25, 10)).toBe(3);
    expect(totalPages(20, 10)).toBe(2);
    expect(totalPages(1, 20)).toBe(1);
    // No readings at all: no pages.
    expect(totalPages(0, 20)).toBe(0);
  });
});
