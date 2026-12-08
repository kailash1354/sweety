// Doctor routes: read-only access to a patient's data.
//
// A doctor looks a patient up by email, then views that patient's
// readings and daily report. Everything here is READ-ONLY: there are
// no routes for adding, editing or deleting a patient's readings, and
// the write routes under /api/doctor deliberately answer 403, so a
// doctor can never change a patient's data — not through the UI, and
// not by calling the API directly either.
//
//   GET    /api/doctor/patients?email=...       find a patient by email
//   GET    /api/doctor/patients/:id/readings    the patient's readings (paged)
//   GET    /api/doctor/patients/:id/reports/daily?date=...  the patient's daily report
//   POST   /api/doctor/patients/:id/readings    403 — doctors cannot add readings
//   PUT    /api/doctor/patients/:id/readings/:readingId  403 — doctors cannot edit readings
//   DELETE /api/doctor/patients/:id/readings/:readingId  403 — doctors cannot delete readings
//
// All routes need a logged-in doctor (see middleware/auth.ts,
// requireDoctor). A patient who calls these routes gets 403.

import { Router } from "express";
import { query } from "../db";
import { AuthRequest, requireAuth, requireDoctor } from "../middleware/auth";
import { PaginatedReadings, Reading, TIME_SLOTS, TimeSlot } from "../types";
import { buildReport } from "../utils/buildReport";
import { parsePagination, totalPages } from "../utils/pagination";
import { toDateString } from "../utils/validation";

const router = Router();

// Every route in this file needs a logged-in user who is a doctor.
router.use(requireAuth, requireDoctor);

// One row from the users table, as the doctor lookup returns it.
interface PatientRow {
  id: number;
  name: string;
  email: string;
  role: string;
}

// One row from the readings table, as pg returns it.
interface ReadingRow {
  id: number;
  reading_date: string;
  slot: TimeSlot;
  value: number;
}

// Turn a database row into the plain shape the client expects.
function toReadingJson(row: ReadingRow): Reading {
  return { id: row.id, date: row.reading_date, slot: row.slot, value: row.value };
}

// Load a patient by id. Returns null when the id is not a patient
// (unknown id, or the account is a doctor, not a patient).
async function findPatient(id: string): Promise<PatientRow | null> {
  const result = await query(
    "SELECT id, name, email, role FROM users WHERE id = $1",
    [id]
  );
  const row = result.rows[0] as PatientRow | undefined;
  if (!row || row.role !== "patient") return null;
  return row;
}

// Find a patient by email. Doctors look patients up by email because
// there is no invite flow yet (see the README Notes) — the email is the
// identifier the doctor already has.
router.get("/patients", async (req: AuthRequest, res) => {
  const { email } = req.query;
  if (typeof email !== "string" || !email.trim()) {
    res.status(400).json({ message: "Please enter the patient's email address." });
    return;
  }
  const result = await query(
    "SELECT id, name, email, role FROM users WHERE email = $1",
    [email.trim().toLowerCase()]
  );
  const row = result.rows[0] as PatientRow | undefined;
  // Only patients can be looked up here — a doctor's own account (or an
  // unknown email) is simply "not found".
  if (!row || row.role !== "patient") {
    res.status(404).json({ message: "No patient with that email address." });
    return;
  }
  res.json({ id: row.id, name: row.name, email: row.email });
});

// List a patient's readings, one page at a time (same paging as the
// patient's own list: ?page=, ?limit=, default 20, max 100).
router.get("/patients/:id/readings", async (req: AuthRequest, res) => {
  const patient = await findPatient(req.params.id);
  if (!patient) {
    res.status(404).json({ message: "Patient not found." });
    return;
  }
  const { page, limit, offset } = parsePagination(req.query);
  const { date } = req.query;
  const hasDate = typeof date === "string" && date;
  const where = hasDate
    ? "WHERE user_id = $1 AND reading_date = $2"
    : "WHERE user_id = $1";
  const whereParams: unknown[] = hasDate ? [patient.id, date] : [patient.id];

  const counted = await query(
    `SELECT COUNT(*) AS total FROM readings ${where}`,
    whereParams
  );
  const total = Number(counted.rows[0].total);
  const result = await query(
    `SELECT id, reading_date, slot, value FROM readings ${where} ORDER BY reading_date LIMIT ${limit} OFFSET ${offset}`,
    whereParams
  );
  const readings = (result.rows as ReadingRow[])
    .map(toReadingJson)
    .sort((a, b) =>
      a.date === b.date
        ? TIME_SLOTS.indexOf(a.slot) - TIME_SLOTS.indexOf(b.slot)
        : a.date.localeCompare(b.date)
    );
  const body: PaginatedReadings = {
    readings,
    page,
    limit,
    total,
    totalPages: totalPages(total, limit),
  };
  res.json(body);
});

// A patient's daily report, for one date (?date=, default today).
router.get("/patients/:id/reports/daily", async (req: AuthRequest, res) => {
  const patient = await findPatient(req.params.id);
  if (!patient) {
    res.status(404).json({ message: "Patient not found." });
    return;
  }
  const { date } = req.query;
  const selected = typeof date === "string" && date ? date : toDateString(new Date());
  // Built straight from the database (not the cache): a doctor's view
  // is rare, and it must never show another patient's cached report.
  res.json(await buildReport(patient.id, selected, selected));
});

// --- Write attempts: always refused. ---
//
// These routes exist only so a doctor who tries to write to a patient's
// record gets a clear 403 instead of a confusing 404. The patient's own
// /api/readings routes are also safe: they only ever touch the logged-in
// user's own readings, so a doctor using them would only change their
// own (empty) record, never a patient's.
const READ_ONLY_MESSAGE = "Doctors have read-only access to patient readings.";

router.post("/patients/:id/readings", (_req: AuthRequest, res) => {
  res.status(403).json({ message: READ_ONLY_MESSAGE });
});

router.put("/patients/:id/readings/:readingId", (_req: AuthRequest, res) => {
  res.status(403).json({ message: READ_ONLY_MESSAGE });
});

router.delete("/patients/:id/readings/:readingId", (_req: AuthRequest, res) => {
  res.status(403).json({ message: READ_ONLY_MESSAGE });
});

export default router;
