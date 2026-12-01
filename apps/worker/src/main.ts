import { prisma } from "@hookflow/db";
import { createConnectionReporter, createLogger } from "@hookflow/logger";
import { createDeliveryProducer, withTimeout, type DeliveryRef } from "@hookflow/queue";
import { config } from "./config.js";
import { createMaintenance } from "./maintenance.js";
import { createWebhookDeliver } from "./processors/webhook.js";
import { createRecovery } from "./services/recovery.js";
import { createDeliveryWorker } from "./worker.js";

/** Longer than the webhook timeout, so a normal delivery can finish. */
const SHUTDOWN_TIMEOUT_MS = 15_000;
const ENQUEUE_TIMEOUT_MS = 5_000;

const log = createLogger({ service: "worker", level: config.LOG_LEVEL });

// The worker also produces: it queues its own retries and recovered deliveries
const reporter = createConnectionReporter(log, "Queue");
const producer = createDeliveryProducer({
  redisUrl: config.REDIS_URL,
  prefix: config.QUEUE_PREFIX,
  onError: reporter.error,
  onReady: reporter.ready,
});

const enqueue = (refs: DeliveryRef[]) =>
  withTimeout(
    producer.ready().then(() => producer.enqueue(refs)),
    ENQUEUE_TIMEOUT_MS
  );

const deliver = createWebhookDeliver({
  send: {
    policy: {
      allowHttp: config.NODE_ENV !== "production",
      allowedPrivateHosts: config.SSRF_ALLOWED_PRIVATE_HOSTS,
    },
    timeoutMs: config.WEBHOOK_TIMEOUT_MS,
    maxResponseBytes: config.WEBHOOK_MAX_RESPONSE_BYTES,
  },
  encryptionKey: config.ENCRYPTION_KEY,
  enqueue,
});

const delivery = createDeliveryWorker({
  redisUrl: config.REDIS_URL,
  prefix: config.QUEUE_PREFIX,
  concurrency: config.WORKER_CONCURRENCY,
  deliver,
  log,
});

const maintenance = createMaintenance({
  redisUrl: config.REDIS_URL,
  prefix: config.QUEUE_PREFIX,
  everyMs: config.RECOVERY_INTERVAL_MS,
  run: createRecovery({ enqueue, log }),
  log,
});

void Promise.all([delivery.ready(), maintenance.ready()]).then(() =>
  log.info(
    {
      concurrency: config.WORKER_CONCURRENCY,
      prefix: config.QUEUE_PREFIX,
      recoveryEveryMs: config.RECOVERY_INTERVAL_MS,
    },
    "worker ready"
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
    await Promise.all([delivery.close(), maintenance.close()]);
    await producer.close();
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
