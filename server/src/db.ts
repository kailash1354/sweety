// Database connection for Sweety.
//
// We use node-postgres ("pg") with plain SQL, not an ORM like Prisma.
// Reason: for a beginner reading this code, a small file with plain SQL
// is the easiest thing to follow — there is no generated client and no
// extra "migrate" step to learn. The tables are defined in sql/schema.sql,
// and the same statements run automatically when the server starts.
//
// The connection string comes from DATABASE_URL in server/.env, for
// example:
//   postgres://sweety:sweety@localhost:5432/sweety

import { Pool, QueryResult, QueryResultRow, types } from "pg";

// PostgreSQL DATE columns come back from pg as JavaScript Date objects,
// which can shift by a day when converted in a different timezone. We only
// ever need the plain "YYYY-MM-DD" string, so tell pg to hand DATE values
// (type id 1082) back as strings, exactly as the database stores them.
types.setTypeParser(1082, (value: string) => value);

// One shared pool of connections, created the first time it is needed
// (not when this file is first imported). That matters because the
// server loads server/.env after importing this file, so at import time
// DATABASE_URL is not set yet. Creating the pool lazily means it always
// sees the real value.
let pool: Pool | null = null;

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
  }
  return pool;
}

// Run one SQL query. $1, $2, ... in the text are placeholders: pg fills
// them in safely, so a tricky input can never break out of the query
// (this stops SQL injection).
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

// Close the pool. The seed script calls this when it is done, so the
// script can exit instead of waiting on open connections.
export async function endPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

// The SQL that creates our two tables. It is the same as sql/schema.sql,
// kept here so the server can create the tables itself on first start.
// "IF NOT EXISTS" means running it again is safe — it changes nothing
// when the tables are already there.
const CREATE_TABLES_SQL = `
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
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reading_date DATE NOT NULL,
    slot TEXT NOT NULL,
    value INTEGER NOT NULL CHECK (value BETWEEN 40 AND 600),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, reading_date, slot)
  );
`;

// The SQL that brings an older database up to date. A database created
// before the role column existed needs it added; ADD COLUMN IF NOT
// EXISTS makes this safe to run on every start.
const MIGRATE_SQL = `
  ALTER TABLE users
    ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'patient'
      CHECK (role IN ('patient', 'doctor'));
`;

/**
 * Make sure the tables exist. Call this once when the server starts.
 * The UNIQUE rule on (user_id, reading_date, slot) is a second layer of
 * protection for the "one reading per slot per day" rule — the app checks
 * it first and shows a friendly message, and the database refuses any
 * duplicate that slips through.
 */
export async function ensureSchema(): Promise<void> {
  await query(CREATE_TABLES_SQL);
  // Add the role column to databases created before it existed.
  await query(MIGRATE_SQL);
}
