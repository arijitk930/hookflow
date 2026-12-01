/**
 * Decides what an attempt's result means. Pure functions: no database, network,
 * clock or randomness of their own, so every case can be tested exactly.
 */
import type { DeliveryOutcome } from "@hookflow/db";
import { ATTEMPTS_PER_ROUND } from "@hookflow/queue";
import type { SendResult } from "./send.js";

/** Wait after attempt 1, 2, 3, and 4 or later. */
const BASE_DELAYS_MS = [5_000, 30_000, 120_000, 600_000];
/** Delays vary by this fraction either way, so failures don't all retry together. */
const JITTER = 0.2;
/** The longest a receiver's Retry-After can postpone an attempt. */
export const MAX_RETRY_AFTER_MS = 3_600_000;

const HTTP_DATE = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), /;

/** Retry-After is either whole seconds or an HTTP date. Anything else is ignored. */
export function parseRetryAfter(value: string | undefined, now: number): number | undefined {
  const text = value?.trim();
  if (!text) return undefined;

  let ms: number;
  if (/^\d+$/.test(text)) ms = Number(text) * 1000;
  else if (HTTP_DATE.test(text)) ms = Date.parse(text) - now;
  else return undefined;

  return Number.isNaN(ms) ? undefined : Math.min(Math.max(ms, 0), MAX_RETRY_AFTER_MS);
}

/** `random` is a number in [0, 1), normally from Math.random(). */
export function retryDelayMs(attemptNumber: number, random: number, retryAfterMs = 0): number {
  const base = BASE_DELAYS_MS[Math.min(attemptNumber, BASE_DELAYS_MS.length) - 1]!;
  const jittered = Math.round(base * (1 - JITTER + random * 2 * JITTER));
  return Math.max(jittered, retryAfterMs);
}

/**
 * Where an attempt falls within its round, so backoff starts again after a manual
 * retry: attempt 6 of 10 waits as long as attempt 1 of 5 did.
 */
function positionInRound(attemptNumber: number, maxAttempts: number): number {
  return Math.max(1, attemptNumber - (maxAttempts - ATTEMPTS_PER_ROUND));
}

export type Decision = {
  outcome: DeliveryOutcome;
  statusCode: number | null;
  /** Null on success. Safe to show the user. */
  error: string | null;
} & ({ status: "SUCCEEDED" | "FAILED" } | { status: "RETRYING"; delayMs: number });

export interface ClassifyContext {
  attemptNumber: number;
  maxAttempts: number;
  timeoutMs: number;
  random: number;
  now: number;
}

/** An attempt whose worker died: we never learned what happened. */
export function classifyInterrupted(
  context: Pick<ClassifyContext, "attemptNumber" | "maxAttempts" | "random">
): Decision {
  const attempt = {
    outcome: "NETWORK_ERROR" as const,
    statusCode: null,
    error: "Worker stopped before the result was saved",
  };
  if (context.attemptNumber >= context.maxAttempts) return { ...attempt, status: "FAILED" };
  return {
    ...attempt,
    status: "RETRYING",
    delayMs: retryDelayMs(
      positionInRound(context.attemptNumber, context.maxAttempts),
      context.random
    ),
  };
}

/**
 * 2xx succeeds. 408, 429, 5xx, timeouts and network failures are retried while
 * attempts remain. Redirects, other 4xx and forbidden addresses fail at once.
 */
export function classify(result: SendResult, context: ClassifyContext): Decision {
  let outcome: DeliveryOutcome;
  let statusCode: number | null = null;
  let error: string;
  let retryable = true;
  let retryAfterMs: number | undefined;

  switch (result.kind) {
    case "response": {
      statusCode = result.statusCode;
      if (statusCode >= 200 && statusCode < 300) {
        return { outcome: "SUCCESS", status: "SUCCEEDED", statusCode, error: null };
      }
      outcome = "HTTP_ERROR";
      error = `HTTP ${statusCode}`;
      retryable = statusCode === 408 || statusCode === 429 || statusCode >= 500;
      retryAfterMs = parseRetryAfter(result.retryAfter, context.now);
      break;
    }
    case "timeout":
      outcome = "TIMEOUT";
      error = `No response within ${context.timeoutMs} ms`;
      break;
    case "network-error":
      outcome = "NETWORK_ERROR";
      error = result.message;
      break;
    case "blocked":
      outcome = "NETWORK_ERROR";
      error = result.message;
      retryable = false;
      break;
  }

  if (!retryable || context.attemptNumber >= context.maxAttempts) {
    return { outcome, status: "FAILED", statusCode, error };
  }
  return {
    outcome,
    status: "RETRYING",
    statusCode,
    error,
    delayMs: retryDelayMs(
      positionInRound(context.attemptNumber, context.maxAttempts),
      context.random,
      retryAfterMs
    ),
  };
}
