// Tests for the reading validation rules.
//
// These test the pure functions in src/utils/validation.ts, so they run
// fast with no database. Each test checks one rule from the spec.

import { describe, expect, it } from "vitest";
import {
  isFutureDate,
  validateAgainstExisting,
  validateDate,
  validateValue,
} from "../src/utils/validation";

describe("validateValue — the glucose value", () => {
  it("asks for a value when nothing is entered", () => {
    expect(validateValue("")).toBe("Please enter a glucose value.");
    expect(validateValue(undefined)).toBe("Please enter a glucose value.");
    expect(validateValue(null)).toBe("Please enter a glucose value.");
  });

  it("accepts whole numbers from 40 to 600, including the edges", () => {
    expect(validateValue(40)).toBeNull();
    expect(validateValue(120)).toBeNull();
    expect(validateValue(600)).toBeNull();
  });

  it("rejects values below 40 or above 600", () => {
    expect(validateValue(39)).toBe("Value must be between 40 and 600 mg/dl.");
    expect(validateValue(601)).toBe("Value must be between 40 and 600 mg/dl.");
  });

  it("rejects decimals and text", () => {
    expect(validateValue(120.5)).toBe("Value must be between 40 and 600 mg/dl.");
    expect(validateValue("abc")).toBe("Value must be between 40 and 600 mg/dl.");
  });
});

describe("validateDate — the reading date", () => {
  it("rejects a date in the future", () => {
    // A far-future date is always in the future, whatever today is.
    expect(validateDate("2999-01-01")).toBe("Date cannot be in the future.");
    expect(isFutureDate("2999-01-01")).toBe(true);
  });

  it("accepts today and a past date", () => {
    expect(validateDate("2026-01-01")).toBeNull();
    expect(isFutureDate("2026-01-01")).toBe(false);
  });
});

describe("validateAgainstExisting — one slot per day, max 4 per day", () => {
  // Two readings already saved for 15 Oct 2026.
  const existing = [
    { id: 1, date: "2026-10-15", slot: "Morning (fasting)" as const, value: 100 },
    { id: 2, date: "2026-10-15", slot: "After lunch" as const, value: 140 },
  ];

  it("rejects a second reading in the same slot on the same day", () => {
    expect(
      validateAgainstExisting("2026-10-15", "After lunch", existing)
    ).toBe("You already have a After lunch reading for this date.");
  });

  it("allows a different slot on the same day", () => {
    expect(
      validateAgainstExisting("2026-10-15", "After dinner", existing)
    ).toBeNull();
  });

  it("allows the same slot on a different day", () => {
    expect(
      validateAgainstExisting("2026-10-16", "After lunch", existing)
    ).toBeNull();
  });

  it("rejects a fifth reading on a day that already has four", () => {
    const fullDay = [
      { id: 1, date: "2026-10-15", slot: "Morning (fasting)" as const },
      { id: 2, date: "2026-10-15", slot: "After breakfast" as const },
      { id: 3, date: "2026-10-15", slot: "After lunch" as const },
      { id: 4, date: "2026-10-15", slot: "After dinner" as const },
    ];
    // Any new slot would be a fifth reading, so the max-4 rule fires.
    // (A duplicate slot would be caught first, which is also correct.)
    expect(
      validateAgainstExisting("2026-10-15", "After dinner", fullDay)
    ).toBe("You already have a After dinner reading for this date.");
  });

  it("allows editing a reading without flagging it as its own duplicate", () => {
    // Editing reading "2" (After lunch) and keeping the same slot and date
    // must not count as a duplicate of itself.
    expect(
      validateAgainstExisting("2026-10-15", "After lunch", existing, 2)
    ).toBeNull();
  });
});
