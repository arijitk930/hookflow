/**
 * The database claim: what actually stops two workers handling one delivery.
 * BullMQ's job lock can expire, and two different jobs can point at one row.
 */
import { prisma } from "@hookflow/db";

/** Allowance for the clocks of the API and worker machines differing slightly. */
export const CLOCK_TOLERANCE_MS = 1000;

/** How long a released delivery waits, so a fault in our code can't spin. */
export const RELEASE_DELAY_MS = 60_000;

export interface Claim {
  deliveryId: string;
  /** Identifies this claim; later writes must match it. */
  claimedAt: Date;
  /** Attempts finished before this one. */
  attemptCount: number;
}

/**
 * Moves a due PENDING or RETRYING delivery to PROCESSING. The condition and the
 * change are one UPDATE, so of any number of simultaneous callers only one wins.
 * Returns null if there is nothing for the caller to do.
 */
export async function claimDelivery(deliveryId: string, now = new Date()): Promise<Claim | null> {
  // Prisma ignores an `undefined` filter, which would claim every due delivery
  if (typeof deliveryId !== "string" || deliveryId === "") {
    throw new Error("A delivery ID is required");
  }

  const [row] = await prisma.delivery.updateManyAndReturn({
    where: {
      id: deliveryId,
      status: { in: ["PENDING", "RETRYING"] },
      nextAttemptAt: { lte: new Date(now.getTime() + CLOCK_TOLERANCE_MS) },
    },
    data: { status: "PROCESSING", claimedAt: now },
    select: { attemptCount: true },
  });

  return row ? { deliveryId, claimedAt: now, attemptCount: row.attemptCount } : null;
}

/**
 * Gives a claimed delivery back without recording an attempt, due again after
 * `retryInMs`. Does nothing, and returns false, if the claim is no longer ours
 * ("fencing").
 */
export async function releaseClaim(claim: Claim, retryInMs = RELEASE_DELAY_MS): Promise<boolean> {
  const { count } = await prisma.delivery.updateMany({
    where: { id: claim.deliveryId, status: "PROCESSING", claimedAt: claim.claimedAt },
    data: {
      status: claim.attemptCount === 0 ? "PENDING" : "RETRYING",
      claimedAt: null,
      nextAttemptAt: new Date(Date.now() + retryInMs),
    },
  });
  return count === 1;
}
