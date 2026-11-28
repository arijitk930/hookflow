import { describe, expect, it } from "vitest";
import type { DeliveryStatus } from "@hookflow/shared";
import { isOverdue, pollDelay } from "./delivery";

const now = Date.parse("2026-01-01T12:00:00.000Z");
const at = (offsetMs: number) => new Date(now + offsetMs).toISOString();
const delivery = (status: DeliveryStatus, dueInMs: number | null = 0) => ({
  status,
  createdAt: at(-60_000),
  nextAttemptAt: dueInMs === null ? null : at(dueInMs),
});

describe("isOverdue", () => {
  it("flags waiting deliveries that are well past due", () => {
    expect(isOverdue(delivery("PENDING", -20_000), now)).toBe(true);
    expect(isOverdue(delivery("RETRYING", -20_000), now)).toBe(true);
  });

  it("allows a short delay, future retries and finished deliveries", () => {
    expect(isOverdue(delivery("PENDING", -5_000), now)).toBe(false);
    expect(isOverdue(delivery("RETRYING", 60_000), now)).toBe(false);
    expect(isOverdue(delivery("PROCESSING", -60_000), now)).toBe(false);
    expect(isOverdue(delivery("FAILED", null), now)).toBe(false);
  });
});

describe("pollDelay", () => {
  it("stops once every delivery has finished", () => {
    expect(pollDelay([delivery("SUCCEEDED", null), delivery("FAILED", null)], now)).toBeNull();
    expect(pollDelay([], now)).toBeNull();
  });

  it("checks quickly while something is happening", () => {
    expect(pollDelay([delivery("PROCESSING")], now)).toBe(2_000);
    expect(pollDelay([delivery("PENDING")], now)).toBe(2_000);
  });

  it("waits for a retry, but not longer than ten seconds", () => {
    expect(pollDelay([delivery("RETRYING", 5_000)], now)).toBe(5_000);
    expect(pollDelay([delivery("RETRYING", 600_000)], now)).toBe(10_000);
  });

  it("slows down for an overdue delivery and follows the soonest one", () => {
    expect(pollDelay([delivery("PENDING", -60_000)], now)).toBe(10_000);
    expect(pollDelay([delivery("RETRYING", 600_000), delivery("PROCESSING")], now)).toBe(2_000);
  });
});
