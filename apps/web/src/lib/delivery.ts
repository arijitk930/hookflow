import type { DeliveryOutcome, DeliveryStatus, EventDeliveryDto } from "@hookflow/shared";

export const statusMeta = {
  PENDING: { label: "Pending", tone: "info" },
  PROCESSING: { label: "Sending", tone: "info" },
  RETRYING: { label: "Retrying", tone: "warning" },
  SUCCEEDED: { label: "Succeeded", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
} as const satisfies Record<DeliveryStatus, { label: string; tone: string }>;

export const outcomeLabel: Record<DeliveryOutcome, string> = {
  SUCCESS: "Success",
  HTTP_ERROR: "HTTP error",
  NETWORK_ERROR: "Network error",
  TIMEOUT: "Timed out",
};

/** How long past its due time a delivery waits before we say something is wrong. */
const LATE_AFTER_MS = 15_000;
const FAST_POLL_MS = 2_000;
const SLOW_POLL_MS = 10_000;

type Timing = Pick<EventDeliveryDto, "status" | "nextAttemptAt" | "createdAt">;

const isFinished = (d: Timing) => d.status === "SUCCEEDED" || d.status === "FAILED";
const dueAt = (d: Timing) => Date.parse(d.nextAttemptAt ?? d.createdAt);

/** True when an attempt should have started by now but hasn't. */
export function isOverdue(delivery: Timing, now: number): boolean {
  const waiting = delivery.status === "PENDING" || delivery.status === "RETRYING";
  return waiting && now - dueAt(delivery) > LATE_AFTER_MS;
}

/** When to check again: soon if something is about to happen, null if nothing will. */
export function pollDelay(deliveries: Timing[], now: number): number | null {
  const delays = deliveries
    .filter((d) => !isFinished(d))
    .map((d) => {
      if (d.status === "PROCESSING") return FAST_POLL_MS;
      if (isOverdue(d, now)) return SLOW_POLL_MS;
      return Math.min(Math.max(dueAt(d) - now, FAST_POLL_MS), SLOW_POLL_MS);
    });
  return delays.length ? Math.min(...delays) : null;
}
