// Seed script: creates the demo account with sample readings.
//
// Run with:  npm run seed
// Demo login: demo@sweety.app / demo1234
//
// The script is safe to run more than once: it deletes the demo user's old
// readings first, so you never end up with duplicate readings.
// Dates are worked out from today, so the demo always looks fresh no
// matter when you run it.

import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { endPool, ensureSchema, query } from "./db";
import { TimeSlot } from "./types";
import { toDateString } from "./utils/validation";

// Load server/.env so DATABASE_URL is available.
dotenv.config();

const DEMO_EMAIL = "demo@sweety.app";
const DEMO_PASSWORD = "demo1234";

// The demo doctor, for trying the doctor's read-only patient view.
// A real product would need a proper patient-consent/invite flow;
// here a doctor looks a patient up by email (see the README Notes).
const DOCTOR_EMAIL = "doctor@sweety.app";
const DOCTOR_PASSWORD = "demo1234";

// A sample reading: how many days ago, which slot, and what value.
interface SampleReading {
  daysAgo: number;
  slot: TimeSlot;
  value: number;
}

// Sample data, spread over several days. Today has all four slots, and
// there are readings in the previous month too, so the monthly report
// is not empty when you pick a date in the current month.
const SAMPLE_READINGS: SampleReading[] = [
  // A full day: all four slots.
  { daysAgo: 0, slot: "Morning (fasting)", value: 98 },
  { daysAgo: 0, slot: "After breakfast", value: 142 },
  { daysAgo: 0, slot: "After lunch", value: 128 },
  { daysAgo: 0, slot: "After dinner", value: 115 },
  // A couple of other recent days.
  { daysAgo: 1, slot: "Morning (fasting)", value: 105 },
  { daysAgo: 1, slot: "After lunch", value: 151 },
  { daysAgo: 2, slot: "Morning (fasting)", value: 92 },
  { daysAgo: 2, slot: "After dinner", value: 121 },
  { daysAgo: 3, slot: "After breakfast", value: 138 },
];

// Work out a "YYYY-MM-DD" date a given number of days in the past.
function daysAgoDate(daysAgo: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return toDateString(date);
}

// Work out a "YYYY-MM-DD" date in the previous month (a given day of it).
function lastMonthDate(day: number): string {
  const now = new Date();
  // Month - 1: JS months are 0-based, so this is last month.
  const date = new Date(now.getFullYear(), now.getMonth() - 1, day);
  return toDateString(date);
}

// Create (or reset) the demo user and their sample readings.
async function seed(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set. Copy .env.example to .env first.");
    process.exit(1);
  }

  await ensureSchema();

  // The recent readings and last month's readings, as full rows.
  const recent = SAMPLE_READINGS.map((r) => ({
    date: daysAgoDate(r.daysAgo),
    slot: r.slot,
    value: r.value,
  }));
  const lastMonth = [
    { date: lastMonthDate(20), slot: "Morning (fasting)" as TimeSlot, value: 101 },
    { date: lastMonthDate(20), slot: "After lunch" as TimeSlot, value: 145 },
    { date: lastMonthDate(15), slot: "Morning (fasting)" as TimeSlot, value: 96 },
    { date: lastMonthDate(15), slot: "After dinner" as TimeSlot, value: 118 },
  ];
  const allReadings = [
    ...recent,
    ...lastMonth,
  ];

  // Remove the demo user if they already exist. ON DELETE CASCADE removes
  // their old readings too, so re-running the seed is clean.
  await query("DELETE FROM users WHERE email = $1", [DEMO_EMAIL]);
  // Same for the demo doctor (who has no readings of their own).
  await query("DELETE FROM users WHERE email = $1", [DOCTOR_EMAIL]);

  // Hash the demo password exactly like sign up does — never store it plain.
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const result = await query(
    "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id",
    ["Demo User", DEMO_EMAIL, passwordHash, "patient"]
  );
  const userId = result.rows[0].id as number;

  // The demo doctor: same password, role "doctor", no sample readings.
  const doctorHash = await bcrypt.hash(DOCTOR_PASSWORD, 10);
  await query(
    "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)",
    ["Demo Doctor", DOCTOR_EMAIL, doctorHash, "doctor"]
  );

  // Add the fresh sample set.
  for (const reading of allReadings) {
    await query(
      "INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)",
      [userId, reading.date, reading.slot, reading.value]
    );
  }

  console.log(`Seeded demo user ${DEMO_EMAIL} with ${allReadings.length} readings.`);
  console.log("Demo login: demo@sweety.app / demo1234");
  console.log(`Seeded demo doctor ${DOCTOR_EMAIL} (role: doctor, no readings).`);
  console.log("Demo doctor login: doctor@sweety.app / demo1234");
  await endPool();
}

// Run the seed and report any error clearly.
seed().catch((error) => {
  console.error("Seeding failed:", error);
  process.exit(1);
});
