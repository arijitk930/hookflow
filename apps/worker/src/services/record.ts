/**
 * Writes the results of a claimed delivery. Every write requires the claim to
 * still be ours, so a slow worker cannot overwrite a newer result ("fencing").
 */
import { prisma } from "@hookflow/db";
import type { Claim } from "./claim.js";
import type { Decision } from "./classify.js";

export interface AttemptDetails {
  decision: Decision;
  startedAt: Date;
  completedAt: Date;
  durationMs: number;
  /** Already cleaned of secrets. */
  responseBody: string | null;
}

const ownedBy = (claim: Claim) => ({
  id: claim.deliveryId,
  status: "PROCESSING" as const,
  claimedAt: claim.claimedAt,
});

/**
 * Saves the attempt and the delivery's new state together, or neither.
 * Returns false if the claim was lost and nothing was saved.
 */
export async function recordAttempt(claim: Claim, details: AttemptDetails): Promise<boolean> {
  const { decision, startedAt, completedAt, durationMs, responseBody } = details;
  const attemptNumber = claim.attemptCount + 1;

  return prisma.$transaction(
    async (tx) => {
      const { count } = await tx.delivery.updateMany({
        where: ownedBy(claim),
        data: {
          status: decision.status,
          attemptCount: attemptNumber,
          nextAttemptAt:
            decision.status === "RETRYING"
              ? new Date(completedAt.getTime() + decision.delayMs)
              : null,
          lastStatusCode: decision.statusCode,
          lastError: decision.error,
          succeededAt: decision.status === "SUCCEEDED" ? completedAt : null,
          claimedAt: null,
        },
      });
      if (count !== 1) return false;

      await tx.deliveryAttempt.create({
        data: {
          deliveryId: claim.deliveryId,
          attemptNumber,
          outcome: decision.outcome,
          statusCode: decision.statusCode,
          errorMessage: decision.error,
          durationMs,
          responseBody,
          startedAt,
          completedAt,
        },
      });
      return true;
    },
    // The database is remote
    { maxWait: 10_000, timeout: 15_000 }
  );
}

/** Ends a delivery without sending anything, so no attempt is counted. */
export async function failWithoutAttempt(claim: Claim, reason: string): Promise<boolean> {
  const { count } = await prisma.delivery.updateMany({
    where: ownedBy(claim),
    data: { status: "FAILED", lastError: reason, nextAttemptAt: null, claimedAt: null },
  });
  return count === 1;
}
