// The report-cache worker (BullMQ).
//
// The worker picks up "warm-reports" jobs from the report-cache queue
// (see jobs/reportJobs.ts) and rebuilds one user's three cached reports
// for the job's date — daily, month-to-date and monthly — so the next
// Reports page load is served from the cache.
//
// The worker only runs when REDIS_URL is set. Without Redis the server
// still starts and serves requests normally; warming is simply off.
// A failed job is logged and retried by BullMQ (3 attempts); it never
// affects the API, because the job runs after the request finished.

import { Job, Worker } from "bullmq";
import { reportCacheKey, setCachedReport } from "../cache/reportCache";
import { buildReport } from "../utils/buildReport";
import { monthRange } from "../utils/reportStats";
import {
  REPORT_QUEUE_NAME,
  WarmReportsJob,
  createWorkerConnection,
} from "./reportJobs";

// One shared worker, started once with the server.
let worker: Worker<WarmReportsJob> | null = null;

// Work out the three date ranges for a selected date, exactly as the
// report routes do (see routes/reports.ts): that day, the 1st of the
// month to that day, and the whole previous month.
function reportRanges(date: string): { kind: string; start: string; end: string }[] {
  const startOfMonth = date.slice(0, 8) + "01"; // Keep "YYYY-MM-" and use day 01.
  const [year, month] = date.split("-").map(Number);
  const previousMonth = new Date(year, month - 2, 1); // month - 2: JS months are 0-based.
  const prev = monthRange(
    `${previousMonth.getFullYear()}-${String(previousMonth.getMonth() + 1).padStart(2, "0")}-01`
  );
  return [
    { kind: "daily", start: date, end: date },
    { kind: "month-to-date", start: startOfMonth, end: date },
    { kind: "monthly", start: prev.start, end: prev.end },
  ];
}

// Rebuild and cache the three reports for one user and date.
// BullMQ hands the processor a Job; the payload lives in job.data.
async function warmReports(job: Job<WarmReportsJob>): Promise<void> {
  const { userId, date } = job.data;
  for (const range of reportRanges(date)) {
    const report = await buildReport(userId, range.start, range.end);
    await setCachedReport(
      reportCacheKey(userId, range.kind, range.start, range.end),
      report
    );
  }
}

/**
 * Start the worker. Returns the worker, or null when there is no Redis
 * (warming is off, and the server carries on without it). Safe to call
 * more than once: the second call returns the worker already running.
 */
export function startReportWorker(): Worker<WarmReportsJob> | null {
  if (worker) return worker;
  const connection = createWorkerConnection();
  if (!connection) {
    console.warn("[jobs] REDIS_URL is not set — report warming is off.");
    return null;
  }
  try {
    worker = new Worker<WarmReportsJob>(REPORT_QUEUE_NAME, warmReports, {
      connection,
      // A job that fails (for example the database hiccups) is retried
      // twice more, a few seconds apart, then dropped with a log line.
      concurrency: 5,
    });
    worker.on("failed", (job, error) => {
      console.warn(`[jobs] Report-warming job ${job?.id} failed: ${error.message}`);
    });
    // A down Redis makes BullMQ emit "error" again and again while it
    // retries. Log the first few, then stay quiet — the worker keeps
    // retrying on its own, and the API does not need it to work.
    let errorLogs = 0;
    worker.on("error", (error) => {
      errorLogs += 1;
      if (errorLogs <= 3) {
        console.warn(`[jobs] Report worker error: ${error.message || error}`);
      }
    });
    console.log("[jobs] Report-cache worker started.");
    return worker;
  } catch (error) {
    console.warn(`[jobs] Could not start the report worker (${(error as Error).message}) — report warming is off.`);
    return null;
  }
}

// Stop the worker. Used when the server shuts down.
export async function closeReportWorker(): Promise<void> {
  if (worker) {
    try {
      await worker.close();
    } catch {
      // Ignore: we are shutting down anyway.
    }
    worker = null;
  }
}
