import { ATTEMPTS_PER_ROUND, MAX_TOTAL_ATTEMPTS } from "@hookflow/queue";

/**
 * Why a failed delivery can't be given another round, or null if it can. One
 * rule for both the retry request and the button that leads to it.
 */
export function retryBlockedReason(delivery: {
  attemptCount: number;
  endpoint: { isActive: boolean; deletedAt: Date | null };
}): string | null {
  if (delivery.endpoint.deletedAt) return "The endpoint was deleted";
  if (!delivery.endpoint.isActive) return "Resume the endpoint to retry";
  // A full round must fit under the cap
  if (delivery.attemptCount + ATTEMPTS_PER_ROUND > MAX_TOTAL_ATTEMPTS) {
    return `Retry limit reached (${MAX_TOTAL_ATTEMPTS} attempts at most)`;
  }
  return null;
}
