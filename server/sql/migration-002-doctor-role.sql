-- Migration 002: add the doctor role to users.
--
-- Run it by hand with:
--   psql "$DATABASE_URL" -f server/sql/migration-002-doctor-role.sql
-- You normally do not need to: the server runs the same statement
-- automatically when it starts (see src/db.ts, ensureSchema).
--
-- Before this migration, every user was effectively a patient. The new
-- column defaults to 'patient', so existing accounts keep working
-- exactly as before, and only accounts created (or changed) with the
-- role 'doctor' get doctor access. The CHECK keeps any other value out.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'patient'
    CHECK (role IN ('patient', 'doctor'));
