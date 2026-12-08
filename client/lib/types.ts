// Shared types for the client. These mirror the shapes the API sends
// (see server/src/types.ts).

// The four time slots for a reading. These exact strings are used everywhere.
export type TimeSlot =
  | "Morning (fasting)"
  | "After breakfast"
  | "After lunch"
  | "After dinner";

// The four allowed slots, in the order they happen during a day.
export const TIME_SLOTS: TimeSlot[] = [
  "Morning (fasting)",
  "After breakfast",
  "After lunch",
  "After dinner",
];

// A logged-in user, as the API returns them.
export interface User {
  id: number;
  name: string;
  email: string;
  // "patient" by default; "doctor" accounts can look up a patient's
  // readings and reports read-only on the /doctor page.
  role: "patient" | "doctor";
}

// One blood glucose reading.
export interface Reading {
  id: number;
  // The date of the reading, as "YYYY-MM-DD".
  date: string;
  slot: TimeSlot;
  // Glucose value in mg/dl.
  value: number;
}

// One page of readings, as GET /api/readings returns it.
export interface PaginatedReadings {
  readings: Reading[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// Summary numbers for a set of readings.
export interface ReportStats {
  highest: number | null;
  lowest: number | null;
  average: number | null;
  count: number;
}

// One report: the date range it covers, its stats, and its readings.
export interface Report {
  startDate: string;
  endDate: string;
  stats: ReportStats;
  readings: Reading[];
}
