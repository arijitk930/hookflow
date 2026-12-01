/**
 * Runs the recovery sweep on a timer, using a BullMQ job scheduler: however many
 * workers are running, they share one schedule. It has its own queue, so a
 * backlog of deliveries cannot delay recovery.
 */
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { createConnectionReporter, type Logger } from "@hookflow/logger";

export const MAINTENANCE_QUEUE = "maintenance";
export const RECOVERY_SCHEDULER = "recovery";

export interface MaintenanceOptions {
  redisUrl: string;
  prefix: string;
  everyMs: number;
  run: () => Promise<unknown>;
  log: Logger;
}

export function createMaintenance(options: MaintenanceOptions) {
  const { redisUrl, prefix, everyMs, run, log } = options;
  const reporter = createConnectionReporter(log, "Maintenance queue");

  // Two connections: scheduling gives up quickly, the worker waits as long as it takes
  const queueConnection = new Redis(redisUrl, { maxRetriesPerRequest: 1 });
  const workerConnection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  queueConnection.on("error", reporter.error);
  workerConnection.on("error", reporter.error);
  queueConnection.on("ready", reporter.ready);

  const queue = new Queue(MAINTENANCE_QUEUE, { connection: queueConnection, prefix });
  queue.on("error", reporter.error);

  const schedule = async () => {
    await queue.upsertJobScheduler(
      RECOVERY_SCHEDULER,
      { every: everyMs },
      { opts: { removeOnComplete: true, removeOnFail: true } }
    );
  };
  // On every connect: a restarted or emptied Redis has lost the schedule
  queueConnection.on("ready", () => {
    schedule().catch((err: unknown) => log.error({ err }, "could not schedule recovery"));
  });

  const worker = new Worker(
    MAINTENANCE_QUEUE,
    async () => {
      await run();
    },
    { connection: workerConnection, prefix, concurrency: 1 }
  );
  // The next run is already scheduled, so a failed sweep is simply tried again
  worker.on("failed", (_job, err) => log.error({ err }, "recovery sweep failed"));
  worker.on("error", (err) => {
    if (workerConnection.status !== "ready") reporter.error(err);
    else log.error({ err }, "maintenance worker error");
  });

  return {
    queue,
    /** The scheduling connection, exposed so tests can drop it. */
    connection: queueConnection,
    async ready() {
      await worker.waitUntilReady();
      await queue.waitUntilReady();
    },
    async close() {
      await worker.close();
      if (queueConnection.status === "ready") await queue.close();
      for (const connection of [queueConnection, workerConnection]) {
        if (connection.status === "ready") await connection.quit();
        else connection.disconnect();
      }
    },
  };
}
