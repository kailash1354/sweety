// The report-cache queue (BullMQ).
//
// After a reading changes, the cached reports for that user are deleted
// (see cache/reportCache.ts, invalidateUserReports). This queue then
// warms the cache again in the background, so the next time the user
// opens the Reports page the numbers are already there.
//
// Enqueueing never breaks an API request: when Redis is down (or
// REDIS_URL is unset) there is simply no queue, the enqueue call logs
// one short warning and returns, and the reports are built from the
// database on demand as usual.
//
// The queue and the worker share one Redis: the same REDIS_URL the
// report cache uses. BullMQ needs its own connection, with
// maxRetriesPerRequest set to null (its own rule — it handles retries
// itself), so we build a separate ioredis client here.

import { Queue } from "bullmq";
import Redis from "ioredis";

// The queue name, shown in Redis and in logs.
export const REPORT_QUEUE_NAME = "report-cache";

// One job payload: whose reports to warm, and for which selected date.
export interface WarmReportsJob {
  userId: number;
  date: string; // "YYYY-MM-DD", the date the user was looking at.
}

// One shared queue, created the first time it is needed.
let queue: Queue<WarmReportsJob> | null = null;
let warned = false;

// Build the BullMQ queue, or null when there is no Redis to connect to.
function getQueue(): Queue<WarmReportsJob> | null {
  if (queue) return queue;
  const url = process.env.REDIS_URL;
  if (!url) return null;
  try {
    // BullMQ needs maxRetriesPerRequest: null — it retries jobs itself.
    // enableOfflineQueue: false means adding a job fails straight away
    // when Redis is down, instead of queueing forever and stalling the
    // API request that enqueued it.
    const connection = new Redis(url, {
      maxRetriesPerRequest: null,
      enableOfflineQueue: false,
    });
    connection.on("error", (error: Error) => {
      if (!warned) {
        warned = true;
        console.warn(`[jobs] Redis is unavailable (${error.message}) — report warming is off.`);
      }
    });
    queue = new Queue<WarmReportsJob>(REPORT_QUEUE_NAME, { connection });
    return queue;
  } catch (error) {
    console.warn(`[jobs] Could not start the report queue (${(error as Error).message}) — report warming is off.`);
    return null;
  }
}

// Make a fresh Redis connection for the worker. BullMQ wants the worker
// to have its own connection, not the queue's.
export function createWorkerConnection(): Redis | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  return new Redis(url, { maxRetriesPerRequest: null });
}

/**
 * Ask the worker to warm one user's cached reports for a date.
 * Never throws: when the queue is unavailable the request that called
 * this has already succeeded, and the reports will simply be built
 * from the database when they are next asked for.
 */
export async function enqueueReportWarm(userId: number, date: string): Promise<void> {
  const q = getQueue();
  if (!q) return;
  try {
    await q.add("warm-reports", { userId, date });
  } catch (error) {
    console.warn(`[jobs] Could not enqueue a report-warming job (${(error as Error).message}).`);
  }
}

// Close the queue connection. Used when the server shuts down.
export async function closeReportQueue(): Promise<void> {
  if (queue) {
    try {
      await queue.close();
    } catch {
      // Ignore: we are shutting down anyway.
    }
    queue = null;
  }
}
