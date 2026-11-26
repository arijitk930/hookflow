import { app } from "./app.js";
import { config } from "./config.js";
import { logger } from "./logger.js";
import { prisma } from "@hookflow/db";
import { closeDeliveryProducer, getDeliveryProducer } from "./queue.js";
import { closeRedisClient } from "./redis.js";
import { closeStorageClient } from "./storage.js";

// Connect to the queue now so the first event doesn't find it still connecting
getDeliveryProducer();

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, env: config.NODE_ENV }, "HookFlow API listening");
});

async function shutdown(signal: string) {
  logger.info({ signal }, "shutting down");
  server.close(async () => {
    try {
      await prisma.$disconnect();
      await closeDeliveryProducer();
      await closeRedisClient();
      logger.info("shutdown complete");
      closeStorageClient();
      process.exit(0);
    } catch (err) {
      logger.error({ err }, "error during shutdown");
      process.exit(1);
    }
  });

  // Force close after 10s if graceful shutdown hangs
  setTimeout(() => {
    logger.error("forcing exit after shutdown timeout");
    process.exit(1);
  }, 10000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
