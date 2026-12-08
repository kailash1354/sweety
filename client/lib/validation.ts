// Client-side validation for readings.
//
// These are the exact rules from the assessment spec, with the exact error
// messages the spec asks for. They mirror the server checks
// (server/src/utils/validation.ts) so a mistake is caught straight away in
// the form, before the request is even sent. The server still checks again,
// so the rules hold even if someone calls the API directly.

import { Reading, TimeSlot } from "./types";

// The lowest and highest glucose values we accept, in mg/dl.
export const MIN_VALUE = 40;
export const MAX_VALUE = 600;
// The most readings one user can add for a single day (one per slot).
export const MAX_READINGS_PER_DAY = 4;

// Turn a Date into a local "YYYY-MM-DD" string.
// We build it from the local year/month/day (not toISOString, which uses
// UTC and can shift the date by one day depending on timezone).
export function toDateString(date: Date): string {
  const year = date.getFullYear();
  // Months are 0-based in JavaScript, so add 1.
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Is this date string in the future? (A future date is not allowed.)
export function isFutureDate(date: string): boolean {
  // Comparing "YYYY-MM-DD" strings works like comparing dates, because
  // the year comes first, then month, then day.
  return date > toDateString(new Date());
}

// Check the value of a new or edited reading.
// Returns the exact spec error message, or null when the value is fine.
export function validateValue(rawValue: string): string | null {
  // No value at all (empty input).
  if (rawValue.trim() === "") {
    return "Please enter a glucose value.";
  }

  // The value must be a whole number. Number("abc") is NaN, and
  // Number.isInteger rejects decimals like 120.5.
  const value = Number(rawValue);
  if (!Number.isInteger(value) || value < MIN_VALUE || value > MAX_VALUE) {
    return "Value must be between 40 and 600 mg/dl.";
  }

  return null;
}

// Check the date of a new or edited reading.
export function validateDate(date: string): string | null {
  if (!date) {
    return "Please choose a date.";
  }
  if (isFutureDate(date)) {
    return "Date cannot be in the future.";
  }
  return null;
}

// Check a reading against the ones already saved for that day:
// only one reading per slot per day, and at most 4 readings per day.
// `excludeId` is used when editing: the reading being edited should not
// count as a duplicate of itself.
export function validateAgainstExisting(
  date: string,
  slot: TimeSlot,
  existing: Reading[],
  excludeId?: number
): string | null {
  // Only the readings on the same date matter for these two rules.
  const sameDay = existing.filter((reading) => reading.date === date);

  // One reading per slot per day.
  const duplicateSlot = sameDay.some(
    (reading) => reading.slot === slot && reading.id !== excludeId
  );
  if (duplicateSlot) {
    return `You already have a ${slot} reading for this date.`;
  }

  // At most 4 readings per day. When editing, the reading being edited is
  // already in the list, so it does not add a fifth one.
  const isEditingExisting = sameDay.some((reading) => reading.id === excludeId);
  const countAfterSave = isEditingExisting ? sameDay.length : sameDay.length + 1;
  if (countAfterSave > MAX_READINGS_PER_DAY) {
    return "You can add only 4 readings per day.";
  }

  return null;
}

// Show a date like "2026-10-15" in a friendlier way: "15 Oct 2026".
export function formatDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${day} ${months[month - 1]} ${year}`;
}
