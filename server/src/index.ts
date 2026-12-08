// Server entry point: load settings, check the database, then listen.
//
// Run with `npm run dev` (development) or `npm run build && npm start`.

import dotenv from "dotenv";
import app from "./app";
import { ensureSchema, query } from "./db";
import { closeReportQueue } from "./jobs/reportJobs";
import { closeReportWorker, startReportWorker } from "./jobs/worker";
import { closeCache } from "./cache/reportCache";

// Load variables from server/.env into process.env (PORT, DATABASE_URL, ...).
dotenv.config();

const PORT = Number(process.env.PORT || 5000);
const DATABASE_URL = process.env.DATABASE_URL || "";

// Connect to PostgreSQL, make sure the tables exist, then start listening.
// The server stops with a clear message if the database is unreachable.
async function start(): Promise<void> {
  if (!DATABASE_URL) {
    console.error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
    process.exit(1);
  }

  try {
    // A tiny query that checks the connection works.
    await query("SELECT 1");
    // Create the users and readings tables if they do not exist yet.
    await ensureSchema();
    console.log("Connected to PostgreSQL.");
  } catch (error) {
    console.error("Could not connect to PostgreSQL. Check DATABASE_URL in .env.");
    console.error(error);
    process.exit(1);
  }

  // Start the report-cache worker. It only runs when REDIS_URL is set;
  // without Redis it logs a warning and the server carries on without it.
  startReportWorker();

  const server = app.listen(PORT, () => {
    console.log(`Sweety server is running at http://localhost:${PORT}`);
  });

  // On shutdown, close the background connections cleanly.
  process.on("SIGTERM", () => {
    server.close(() => {
      void Promise.all([closeReportWorker(), closeReportQueue(), closeCache()]).then(() => process.exit(0));
    });
  });
}

start();
