-- Sweety database schema (PostgreSQL).
--
-- Run it by hand with:
--   psql "$DATABASE_URL" -f server/sql/schema.sql
-- You normally do not need to: the server runs the same statements
-- automatically when it starts (see src/db.ts, ensureSchema).
--
-- Tables:
--   users    — one row per account. Passwords are bcrypt hashes, never plain text.
--   readings — one row per glucose reading, belonging to one user.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  -- "patient" or "doctor". Doctors can look up a patient's readings
  -- read-only; patients only ever see their own data.
  role TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'doctor')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS readings (
  id SERIAL PRIMARY KEY,
  -- The user this reading belongs to. ON DELETE CASCADE removes a user's
  -- readings automatically if their account is ever deleted.
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- The day of the reading, as a plain date (no time of day).
  reading_date DATE NOT NULL,
  -- One of: "Morning (fasting)", "After breakfast", "After lunch",
  -- "After dinner". The app checks this; the database does not restrict it.
  slot TEXT NOT NULL,
  -- Glucose value in mg/dl. The CHECK keeps bad values out even if the
  -- app's validation is ever bypassed.
  value INTEGER NOT NULL CHECK (value BETWEEN 40 AND 600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- One reading per slot per day, per user. The database refuses a second
  -- reading in the same slot on the same day, even if the app misses it.
  UNIQUE (user_id, reading_date, slot)
);
