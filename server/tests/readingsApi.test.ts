// API tests for the paginated readings list.
//
// Unlike the other tests, these need the real database: they start the
// Express app on a spare port, create a throwaway user with 25 readings,
// and check the { readings, page, limit, total, totalPages } shape.
// The throwaway user is deleted afterwards (ON DELETE CASCADE removes
// their readings too), so the database is left as it was.
//
// Run with: npm test
// Needs: DATABASE_URL in server/.env, PostgreSQL running.

import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { AddressInfo } from "net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "../src/app";
import { closeCache } from "../src/cache/reportCache";
import { endPool, ensureSchema, query } from "../src/db";
import { closeReportQueue } from "../src/jobs/reportJobs";

// Load server/.env so DATABASE_URL is available.
dotenv.config();

const TEST_EMAIL = "pagination-test@sweety.app";
const TEST_PASSWORD = "test1234";

// The running server's address, filled in by beforeAll.
let baseUrl = "";
let server: ReturnType<typeof app.listen>;

// Log in through the API and return the token.
async function loginToken(): Promise<string> {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
  });
  const data = (await response.json()) as { token: string };
  return data.token;
}

// GET /api/readings with a token, parsed as JSON.
async function getReadings(token: string, queryString: string): Promise<Record<string, unknown>> {
  const response = await fetch(`${baseUrl}/api/readings${queryString}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return (await response.json()) as Record<string, unknown>;
}

beforeAll(async () => {
  await ensureSchema();

  // A clean slate: remove the test user if a previous run left it behind.
  await query("DELETE FROM users WHERE email = $1", [TEST_EMAIL]);

  // Create the test user straight in the database (same hash as sign up).
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
  const created = await query(
    "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'patient') RETURNING id",
    ["Pagination Test", TEST_EMAIL, passwordHash]
  );
  const userId = created.rows[0].id as number;

  // 25 readings, one per day over the last 25 days, so paging has
  // something to split up. One reading per day keeps the one-slot rule happy.
  for (let daysAgo = 0; daysAgo < 25; daysAgo += 1) {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    const iso = date.toISOString().slice(0, 10);
    await query(
      "INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, 'Morning (fasting)', $3)",
      [userId, iso, 100 + daysAgo]
    );
  }

  // Start the app on a spare port (port 0 = any free port).
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const address = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
}, 30000);

afterAll(async () => {
  await query("DELETE FROM users WHERE email = $1", [TEST_EMAIL]);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  // Close the Redis connections the routes opened, so Vitest can exit.
  await closeCache();
  await closeReportQueue();
  await endPool();
});

describe("GET /api/readings pagination", () => {
  it("returns the first page with the total and page count", async () => {
    const token = await loginToken();
    const body = await getReadings(token, "?page=1&limit=10");
    expect(body.page).toBe(1);
    expect(body.limit).toBe(10);
    expect(body.total).toBe(25);
    expect(body.totalPages).toBe(3);
    expect((body.readings as unknown[]).length).toBe(10);
  });

  it("returns the last, partial page", async () => {
    const token = await loginToken();
    const body = await getReadings(token, "?page=3&limit=10");
    expect(body.page).toBe(3);
    expect((body.readings as unknown[]).length).toBe(5);
  });

  it("defaults to page 1 and limit 20", async () => {
    const token = await loginToken();
    const body = await getReadings(token, "");
    expect(body.page).toBe(1);
    expect(body.limit).toBe(20);
    expect(body.total).toBe(25);
    expect((body.readings as unknown[]).length).toBe(20);
  });

  it("clamps a limit above 100 down to 100", async () => {
    const token = await loginToken();
    const body = await getReadings(token, "?limit=500");
    expect(body.limit).toBe(100);
    expect((body.readings as unknown[]).length).toBe(25);
  });

  it("paginates a single day's readings too", async () => {
    const token = await loginToken();
    const today = new Date().toISOString().slice(0, 10);
    const body = await getReadings(token, `?date=${today}&page=1&limit=10`);
    expect(body.total).toBe(1);
    expect(body.totalPages).toBe(1);
    expect((body.readings as unknown[]).length).toBe(1);
  });
});
