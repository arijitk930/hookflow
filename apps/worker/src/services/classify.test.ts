import { describe, it, expect } from "vitest";
import { classify, classifyInterrupted, parseRetryAfter, retryDelayMs, type ClassifyContext } from "./classify.js";
import type { SendResult } from "./send.js";

const now = Date.parse("Fri, 27 Nov 2026 10:00:00 GMT");
// random 0.5 means no jitter
const context: ClassifyContext = {
  attemptNumber: 1,
  maxAttempts: 5,
  timeoutMs: 10_000,
  random: 0.5,
  now,
};

const response = (statusCode: number, retryAfter?: string): SendResult => ({
  kind: "response",
  statusCode,
  body: "",
  truncated: false,
  durationMs: 1,
  retryAfter,
});

describe("classify", () => {
  it.each([200, 201, 202, 204])("treats %i as success", (status) => {
    expect(classify(response(status), context)).toEqual({
      outcome: "SUCCESS",
      status: "SUCCEEDED",
      statusCode: status,
      error: null,
    });
  });

  it.each([408, 429, 500, 502, 503, 504, 599])("retries %i", (status) => {
    expect(classify(response(status), context)).toMatchObject({
      outcome: "HTTP_ERROR",
      status: "RETRYING",
      statusCode: status,
      error: `HTTP ${status}`,
      delayMs: 5000,
    });
  });

  it.each([301, 302, 307, 400, 401, 403, 404, 410, 422])("fails %i at once", (status) => {
    expect(classify(response(status), context)).toMatchObject({
      outcome: "HTTP_ERROR",
      status: "FAILED",
    });
  });

  it("retries timeouts and network errors", () => {
    expect(classify({ kind: "timeout", durationMs: 1 }, context)).toMatchObject({
      outcome: "TIMEOUT",
      status: "RETRYING",
      statusCode: null,
      error: "No response within 10000 ms",
    });
    expect(
      classify({ kind: "network-error", message: "Connection failed (X)", durationMs: 1 }, context)
    ).toMatchObject({ outcome: "NETWORK_ERROR", status: "RETRYING" });
  });

  it("fails a forbidden address at once", () => {
    expect(
      classify({ kind: "blocked", message: "URL must point to a public host", durationMs: 1 }, context)
    ).toMatchObject({ outcome: "NETWORK_ERROR", status: "FAILED" });
  });

  it("fails when the last attempt fails, but still records success on it", () => {
    const last = { ...context, attemptNumber: 5 };
    expect(classify(response(503), last).status).toBe("FAILED");
    expect(classify(response(200), last).status).toBe("SUCCEEDED");
    expect(classify(response(503), { ...context, attemptNumber: 4 }).status).toBe("RETRYING");
  });

  it("waits at least as long as Retry-After asks", () => {
    expect(classify(response(429, "120"), context)).toMatchObject({ delayMs: 120_000 });
    // Shorter than our own delay: ours applies
    expect(classify(response(503, "1"), context)).toMatchObject({ delayMs: 5000 });
  });
});

describe("retryDelayMs", () => {
  it.each([
    [1, 4_000, 5_000, 6_000],
    [2, 24_000, 30_000, 36_000],
    [3, 96_000, 120_000, 144_000],
    [4, 480_000, 600_000, 720_000],
    [9, 480_000, 600_000, 720_000],
  ])("after attempt %i stays within ±20%%", (attempt, min, middle, max) => {
    expect(retryDelayMs(attempt, 0)).toBe(min);
    expect(retryDelayMs(attempt, 0.5)).toBe(middle);
    expect(retryDelayMs(attempt, 0.999999)).toBeLessThanOrEqual(max);
    expect(retryDelayMs(attempt, 0.999999)).toBeGreaterThan(middle);
  });
});

describe("parseRetryAfter", () => {
  it("reads seconds and HTTP dates", () => {
    expect(parseRetryAfter("90", now)).toBe(90_000);
    expect(parseRetryAfter("Fri, 27 Nov 2026 10:02:00 GMT", now)).toBe(120_000);
  });

  it("limits the wait to an hour and ignores the past", () => {
    expect(parseRetryAfter("999999999999", now)).toBe(3_600_000);
    expect(parseRetryAfter("Sat, 28 Nov 2026 10:00:00 GMT", now)).toBe(3_600_000);
    expect(parseRetryAfter("Fri, 27 Nov 2026 09:00:00 GMT", now)).toBe(0);
  });

  it.each([undefined, "", "soon", "-5", "1.5", "2027", "Fri, nonsense"])(
    "handles %j without trusting it",
    (value) => {
      // "2027" is digits, so it means seconds rather than a year
      expect(parseRetryAfter(value, now)).toBe(value === "2027" ? 2_027_000 : undefined);
    }
  );
});

describe("classifyInterrupted", () => {
  it("retries with the normal backoff while attempts remain", () => {
    expect(classifyInterrupted({ attemptNumber: 2, maxAttempts: 5, random: 0.5 })).toMatchObject({
      outcome: "NETWORK_ERROR",
      status: "RETRYING",
      statusCode: null,
      delayMs: 30_000,
    });
  });

  it("fails after the last attempt", () => {
    expect(classifyInterrupted({ attemptNumber: 5, maxAttempts: 5, random: 0.5 }).status).toBe(
      "FAILED"
    );
  });
});

describe("backoff after a manual retry", () => {
  const failed: SendResult = { kind: "timeout", durationMs: 1 };
  const delayFor = (attemptNumber: number, maxAttempts: number) => {
    const decision = classify(failed, { attemptNumber, maxAttempts, timeoutMs: 1, random: 0.5, now });
    return decision.status === "RETRYING" ? decision.delayMs : decision.status;
  };

  it("starts the schedule again in each new round", () => {
    expect([6, 7, 8, 9, 10].map((n) => delayFor(n, 10))).toEqual([
      5_000, 30_000, 120_000, 600_000, "FAILED",
    ]);
  });

  it("counts from where a round that ended early left off", () => {
    expect(delayFor(3, 7)).toBe(5_000);
  });

  it("applies to interrupted attempts too", () => {
    expect(classifyInterrupted({ attemptNumber: 6, maxAttempts: 10, random: 0.5 })).toMatchObject({
      delayMs: 5_000,
    });
  });
});
