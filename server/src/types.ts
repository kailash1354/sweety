// Shared types for the Sweety API.
//
// Keeping the shapes in one small file makes it easy to see what a User,
// a Reading and a Report look like, and the client can mirror these shapes.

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

// A user account. The password is stored as a bcrypt hash, never plain text.
// The id is a number because the users table uses SERIAL (auto-increment).
// The role is "patient" by default; "doctor" accounts can look up a
// patient's readings and reports read-only (see routes/doctor.ts).
export type Role = "patient" | "doctor";

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

// One blood glucose reading, belonging to one user.
export interface Reading {
  id: number;
  // The date of the reading, as "YYYY-MM-DD".
  date: string;
  // Which of the four daily slots this reading belongs to.
  slot: TimeSlot;
  // Glucose value in mg/dl, a whole number between 40 and 600.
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
  // Highest reading, or null when there are no readings.
  highest: number | null;
  // Lowest reading, or null when there are no readings.
  lowest: number | null;
  // Average reading rounded to 1 decimal, or null when there are no readings.
  average: number | null;
  // How many readings were counted.
  count: number;
}

// One report: the date range it covers, its stats, and (daily only) the readings.
export interface Report {
  // First date in the report, as "YYYY-MM-DD".
  startDate: string;
  // Last date in the report, as "YYYY-MM-DD".
  endDate: string;
  // The summary numbers for the readings in this range.
  stats: ReportStats;
  // The readings themselves. Only filled in for the daily report.
  readings: Reading[];
}
