// Reading routes: add, view, edit and delete readings.
//
// All routes here are protected: only a logged-in user can reach them, and
// every query is filtered by that user's id, so a user only ever sees
// their own readings.
//
//   GET    /api/readings?date=YYYY-MM-DD   list my readings (optionally one day)
//   POST   /api/readings                   add a reading
//   PUT    /api/readings/:id               edit a reading
//   DELETE /api/readings/:id               delete a reading

import { Router } from "express";
import { invalidateUserReports } from "../cache/reportCache";
import { query } from "../db";
import { enqueueReportWarm } from "../jobs/reportJobs";
import { AuthRequest, requireAuth } from "../middleware/auth";
import { PaginatedReadings, Reading, TIME_SLOTS, TimeSlot } from "../types";
import { parsePagination, totalPages } from "../utils/pagination";
import {
  ExistingReading,
  isValidSlot,
  validateAgainstExisting,
  validateDate,
  validateValue,
} from "../utils/validation";

const router = Router();

// Every route in this file needs a logged-in user.
router.use(requireAuth);

// One row from the readings table, as pg returns it. reading_date comes
// back as a "YYYY-MM-DD" string (see the type parser in src/db.ts).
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

// Sort readings by date, then by slot order within a day
// (morning first, dinner last).
function sortReadings(readings: Reading[]): Reading[] {
  return readings.sort((a, b) =>
    a.date === b.date
      ? TIME_SLOTS.indexOf(a.slot) - TIME_SLOTS.indexOf(b.slot)
      : a.date.localeCompare(b.date)
  );
}

// Load one user's readings for a single day, in the small shape the
// validation checks need (id, date, slot).
async function readingsForDay(
  userId: number,
  date: string
): Promise<ExistingReading[]> {
  const result = await query(
    "SELECT id, reading_date, slot FROM readings WHERE user_id = $1 AND reading_date = $2",
    [userId, date]
  );
  return result.rows.map((row) => ({
    id: row.id as number,
    date: row.reading_date as string,
    slot: row.slot as TimeSlot,
  }));
}

// List my readings, one page at a time. With ?date=YYYY-MM-DD, only
// that day's readings. ?page= (default 1) and ?limit= (default 20, max
// 100) pick the page. The answer is always one object:
//   { readings, page, limit, total, totalPages }
// so the client knows how many pages there are in total.
router.get("/", async (req: AuthRequest, res) => {
  const { date } = req.query;
  const { page, limit, offset } = parsePagination(req.query);

  // Always filter by the logged-in user, so users can never see
  // each other's readings.
  const hasDate = typeof date === "string" && date;
  const where = hasDate
    ? "WHERE user_id = $1 AND reading_date = $2"
    : "WHERE user_id = $1";
  const whereParams: unknown[] = hasDate
    ? [req.userId, date]
    : [req.userId];

  // How many readings match, so the client can work out the pages.
  const counted = await query(
    `SELECT COUNT(*) AS total FROM readings ${where}`,
    whereParams
  );
  const total = Number(counted.rows[0].total);

  // One page of rows, oldest first. LIMIT/OFFSET are numbers we worked
  // out ourselves (never raw user input), so they are safe to inline.
  const result = await query(
    `SELECT id, reading_date, slot, value FROM readings ${where} ORDER BY reading_date LIMIT ${limit} OFFSET ${offset}`,
    whereParams
  );

  const readings = (result.rows as ReadingRow[]).map(toReadingJson);
  const body: PaginatedReadings = {
    readings: sortReadings(readings),
    page,
    limit,
    total,
    totalPages: totalPages(total, limit),
  };
  res.json(body);
});

// Add a reading.
router.post("/", async (req: AuthRequest, res) => {
  const { date, slot, value } = req.body as {
    date?: string;
    slot?: unknown;
    value?: unknown;
  };

  // Run the checks in a sensible order: value, date, slot, then the
  // rules that need the readings already saved for that day.
  const valueError = validateValue(value);
  if (valueError) {
    res.status(400).json({ message: valueError });
    return;
  }
  const dateError = validateDate(date || "");
  if (dateError) {
    res.status(400).json({ message: dateError });
    return;
  }
  if (!isValidSlot(slot)) {
    res.status(400).json({ message: "Please choose a time slot." });
    return;
  }

  // Load the user's readings for that day, for the duplicate/max checks.
  const existing = await readingsForDay(req.userId as number, date as string);
  const ruleError = validateAgainstExisting(date as string, slot, existing);
  if (ruleError) {
    res.status(400).json({ message: ruleError });
    return;
  }

  try {
    const result = await query(
      "INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4) RETURNING id, reading_date, slot, value",
      [req.userId, date, slot, Number(value)]
    );
    // The readings changed, so the cached reports are out of date:
    // drop them, then warm them again in the background. Neither step
    // can fail the request — both fail open (see cache/reportCache.ts
    // and jobs/reportJobs.ts).
    await invalidateUserReports(req.userId as number);
    void enqueueReportWarm(req.userId as number, date as string);
    res.status(201).json(toReadingJson(result.rows[0] as ReadingRow));
  } catch (error) {
    // Code 23505 is PostgreSQL's "unique violation": the database caught
    // a duplicate slot for the day, even though the app already checked.
    // Show the same friendly message as the app check.
    if ((error as { code?: string }).code === "23505") {
      res.status(400).json({
        message: `You already have a ${slot} reading for this date.`,
      });
      return;
    }
    throw error;
  }
});

// Edit a reading. The user can change its date, slot and value.
router.put("/:id", async (req: AuthRequest, res) => {
  const { date, slot, value } = req.body as {
    date?: string;
    slot?: unknown;
    value?: unknown;
  };

  // Only the owner can edit it: the id and the user must both match.
  const found = await query(
    "SELECT id, reading_date, slot, value FROM readings WHERE id = $1 AND user_id = $2",
    [req.params.id, req.userId]
  );
  if (!found.rows[0]) {
    res.status(404).json({ message: "Reading not found." });
    return;
  }

  const valueError = validateValue(value);
  if (valueError) {
    res.status(400).json({ message: valueError });
    return;
  }
  const dateError = validateDate(date || "");
  if (dateError) {
    res.status(400).json({ message: dateError });
    return;
  }
  if (!isValidSlot(slot)) {
    res.status(400).json({ message: "Please choose a time slot." });
    return;
  }

  // Same day rules as adding, but the reading being edited is excluded
  // from the duplicate check (see validateAgainstExisting).
  const existing = await readingsForDay(req.userId as number, date as string);
  const readingId = Number(req.params.id);
  const ruleError = validateAgainstExisting(
    date as string,
    slot,
    existing,
    readingId
  );
  if (ruleError) {
    res.status(400).json({ message: ruleError });
    return;
  }

  try {
    const result = await query(
      "UPDATE readings SET reading_date = $1, slot = $2, value = $3 WHERE id = $4 AND user_id = $5 RETURNING id, reading_date, slot, value",
      [date, slot, Number(value), readingId, req.userId]
    );
    // Same cache refresh as when adding (see above).
    await invalidateUserReports(req.userId as number);
    void enqueueReportWarm(req.userId as number, date as string);
    res.json(toReadingJson(result.rows[0] as ReadingRow));
  } catch (error) {
    // Same duplicate-slot safety net as when adding (see above).
    if ((error as { code?: string }).code === "23505") {
      res.status(400).json({
        message: `You already have a ${slot} reading for this date.`,
      });
      return;
    }
    throw error;
  }
});

// Delete a reading.
router.delete("/:id", async (req: AuthRequest, res) => {
  // Only the owner can delete it. Load the row first, so we know its
  // date (for warming the reports) and can answer 404 when it is not
  // theirs.
  const found = await query(
    "SELECT id, reading_date FROM readings WHERE id = $1 AND user_id = $2",
    [req.params.id, req.userId]
  );
  if (!found.rows[0]) {
    res.status(404).json({ message: "Reading not found." });
    return;
  }
  const date = found.rows[0].reading_date as string;

  // rowCount tells us whether a row was actually deleted.
  const result = await query(
    "DELETE FROM readings WHERE id = $1 AND user_id = $2",
    [req.params.id, req.userId]
  );
  if (!result.rowCount) {
    res.status(404).json({ message: "Reading not found." });
    return;
  }
  // Same cache refresh as when adding (see above).
  await invalidateUserReports(req.userId as number);
  void enqueueReportWarm(req.userId as number, date);
  res.json({ message: "Reading deleted." });
});

export default router;
