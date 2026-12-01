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
  // How often to look for missed and abandoned deliveries
  RECOVERY_INTERVAL_MS: z.coerce.number().int().min(1_000).max(600_000).default(30_000),
  // Must match the API, which encrypts the signing secrets
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "ENCRYPTION_KEY must be 64 hex characters (32 bytes)"),
  // Kept below the 15 s shutdown limit so a running delivery can finish
  WEBHOOK_TIMEOUT_MS: z.coerce.number().int().min(100).max(12_000).default(10_000),
  WEBHOOK_MAX_RESPONSE_BYTES: z.coerce.number().int().min(0).max(65_536).default(65_536),
  // Comma-separated host:port values exempt from address checks, for local receivers
  SSRF_ALLOWED_PRIVATE_HOSTS: z
    .string()
    .default("")
    .transform((v) => v.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean)),
});

const parsed = envSchema
  .refine((env) => env.NODE_ENV !== "production" || env.SSRF_ALLOWED_PRIVATE_HOSTS.length === 0, {
    message: "SSRF_ALLOWED_PRIVATE_HOSTS must be empty in production",
    path: ["SSRF_ALLOWED_PRIVATE_HOSTS"],
  })
  .safeParse(process.env);

if (!parsed.success) {
  // Field names and messages only
  createLogger({ service: "worker" }).fatal(
    { invalid: parsed.error.flatten().fieldErrors },
    "Invalid environment variables"
  );
  process.exit(1);
}

export const config = parsed.data;
