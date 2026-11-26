/** Structured JSON logging shared by the API and the worker. */
import { pino, type DestinationStream, type Logger } from "pino";

export type { Logger } from "pino";

/** Field names whose values must never reach the logs. */
const SENSITIVE_KEYS = [
  "password",
  "passwordHash",
  "rawKey",
  "keyHash",
  "token",
  "tokenHash",
  "secret",
  "signingSecret",
  "signingSecretEncrypted",
  "authorization",
  "cookie",
  "payload",
  "responseBody",
];

/** pino matches exact paths, so cover each key at the top level and up to three levels down. */
const REDACT_PATHS = SENSITIVE_KEYS.flatMap((key) => [
  key,
  `*.${key}`,
  `*.*.${key}`,
  `*.*.*.${key}`,
]);

/** Hides the password in connection strings such as redis://user:pass@host. */
function scrub(text: string | undefined): string | undefined {
  return text?.replace(/(\w+:\/\/)[^\s/@]+@/g, "$1[redacted]@");
}

/**
 * Keeps only known-safe error fields. Libraries attach extra properties (request
 * bodies, query arguments), and Prisma validation messages quote the data given.
 */
export function serializeError(err: unknown) {
  if (!(err instanceof Error)) return { message: "A non-Error value was thrown" };
  const { code } = err as { code?: unknown };
  const quotesData = err.name === "PrismaClientValidationError";
  return {
    type: err.name,
    code: typeof code === "string" ? code : undefined,
    message: quotesData ? "Invalid database query (details withheld)" : scrub(err.message),
    stack: quotesData
      ? err.stack?.split("\n").filter((line) => /^\s+at /.test(line)).join("\n")
      : scrub(err.stack),
  };
}

export interface LoggerOptions {
  service: string;
  level?: string;
  /** Where lines are written; defaults to stdout. */
  destination?: DestinationStream;
}

export function createLogger({ service, level = "info", destination }: LoggerOptions): Logger {
  return pino(
    {
      level,
      base: { service },
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
      redact: { paths: REDACT_PATHS, censor: "[redacted]" },
      serializers: { err: serializeError },
    },
    destination
  );
}

/**
 * Reconnecting clients raise an error on every retry. This logs only the changes:
 * once when a connection is lost and once when it returns.
 */
export function createConnectionReporter(log: Logger, name: string) {
  let down = false;
  return {
    error(err: unknown) {
      if (down) return;
      down = true;
      log.warn({ err }, `${name} connection lost`);
    },
    ready() {
      if (!down) return;
      down = false;
      log.info(`${name} connection restored`);
    },
  };
}
