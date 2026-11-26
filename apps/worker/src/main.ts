import { prisma } from "@hookflow/db";
import { createLogger } from "@hookflow/logger";
import { config } from "./config.js";
import { placeholderDeliver } from "./processors/delivery.js";
import { createDeliveryWorker } from "./worker.js";

/** Longer than the webhook timeout, so a normal delivery can finish. */
const SHUTDOWN_TIMEOUT_MS = 15_000;

const log = createLogger({ service: "worker", level: config.LOG_LEVEL });

const delivery = createDeliveryWorker({
  redisUrl: config.REDIS_URL,
  prefix: config.QUEUE_PREFIX,
  concurrency: config.WORKER_CONCURRENCY,
  deliver: placeholderDeliver,
  log,
});

void delivery.ready().then(() =>
  log.info(
    { concurrency: config.WORKER_CONCURRENCY, prefix: config.QUEUE_PREFIX },
    "worker ready (placeholder delivery: nothing is sent)"
  )
);

let stopping = false;

async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  log.info({ signal }, "shutting down, waiting for running jobs");

  // Jobs cut off here are recovered the same way as after a crash
  setTimeout(() => {
    log.error("forcing exit after shutdown timeout");
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  try {
    await delivery.close();
    await prisma.$disconnect();
    log.info("shutdown complete");
    process.exit(0);
  } catch (err) {
    log.error({ err }, "error during shutdown");
    process.exit(1);
  }
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
