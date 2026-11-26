import { Worker } from "bullmq";
import { Redis } from "ioredis";
import { createConnectionReporter, type Logger } from "@hookflow/logger";
import { DELIVERY_QUEUE, type DeliveryJob } from "@hookflow/queue";
import { createDeliveryProcessor, type Deliver, type ProcessResult } from "./processors/delivery.js";

export interface DeliveryWorkerOptions {
  redisUrl: string;
  prefix: string;
  concurrency: number;
  deliver: Deliver;
  log: Logger;
}

export function createDeliveryWorker(options: DeliveryWorkerOptions) {
  const { redisUrl, prefix, concurrency, deliver, log } = options;

  // Unlike the API's producer, a worker waits for Redis as long as it takes
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const reporter = createConnectionReporter(log, "Redis");
  connection.on("error", reporter.error);
  connection.on("ready", reporter.ready);

  const worker = new Worker<DeliveryJob, ProcessResult>(
    DELIVERY_QUEUE,
    createDeliveryProcessor(deliver, log),
    { connection, prefix, concurrency }
  );

  worker.on("failed", (job, err) => log.error({ err, jobId: job?.id }, "job failed"));
  worker.on("stalled", (jobId) => log.warn({ jobId }, "job stalled, returning it to the queue"));
  worker.on("error", (err) => {
    if (connection.status !== "ready") reporter.error(err);
    else log.error({ err }, "worker error");
  });

  return {
    worker,
    async ready() {
      await worker.waitUntilReady();
    },
    /** Stops taking jobs and waits for the running ones to finish. */
    async close() {
      await worker.close();
      if (connection.status === "ready") await connection.quit();
      else connection.disconnect();
    },
  };
}
