import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";
import { createLogger } from "@hookflow/logger";

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, "../../../.env"), quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "silent"]).default("info"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REDIS_URL: z.string().default("redis://localhost:6380"),
  // Must match the API
  QUEUE_PREFIX: z.string().regex(/^[A-Za-z0-9_-]+$/).default("hookflow"),
  // Deliveries handled at once; at most the database pool size (10)
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(5),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Field names and messages only
  createLogger({ service: "worker" }).fatal(
    { invalid: parsed.error.flatten().fieldErrors },
    "Invalid environment variables"
  );
  process.exit(1);
}

export const config = parsed.data;
