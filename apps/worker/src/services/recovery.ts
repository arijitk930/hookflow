/**
 * The recovery sweep: repairs deliveries that nothing else will move again.
 * It never sends a webhook. It fixes rows and adds jobs, and the delivery worker
 * does the rest. Safe to run repeatedly and from several workers at once.
 */
import { prisma, type Prisma } from "@hookflow/db";
import type { Logger } from "@hookflow/logger";
import type { DeliveryRef } from "@hookflow/queue";
import { classifyInterrupted } from "./classify.js";
import { recordAttempt } from "./record.js";

/** Far longer than a healthy attempt: sending (12 s at most) plus saving. */
export const STALE_CLAIM_MS = 60_000;
/** How late a delivery must be before we assume its job was lost. */
export const OVERDUE_MS = 30_000;
/** Most rows of each kind handled by one sweep. */
export const BATCH_SIZE = 100;

export interface RecoveryOptions {
  enqueue: (deliveries: DeliveryRef[]) => Promise<void>;
  log: Logger;
  /** Source of retry jitter; overridable for tests. */
  random?: () => number;
  /** Narrows the sweep. Tests use it to leave other rows alone. */
  scope?: Prisma.DeliveryWhereInput;
  batchSize?: number;
}

export interface RecoveryResult {
  /** Abandoned claims recorded as failed attempts. */
  interrupted: number;
  /** Overdue deliveries whose job was added again. */
  requeued: number;
}

export function createRecovery(options: RecoveryOptions) {
  const { enqueue, log, random = Math.random, scope = {}, batchSize = BATCH_SIZE } = options;

  /**
   * A claim this old means the worker died. The receiver may or may not have got
   * the request, so it counts as an attempt: a delivery that keeps crashing the
   * worker then stops after `maxAttempts` instead of looping forever.
   */
  async function endStaleClaims(now: Date): Promise<number> {
    const stale = await prisma.delivery.findMany({
      where: {
        AND: [scope, { status: "PROCESSING", claimedAt: { lt: new Date(now.getTime() - STALE_CLAIM_MS) } }],
      },
      orderBy: { claimedAt: "asc" },
      take: batchSize,
      select: { id: true, claimedAt: true, attemptCount: true, maxAttempts: true },
    });

    let ended = 0;
    for (const row of stale) {
      const claimedAt = row.claimedAt!;
      const attemptNumber = row.attemptCount + 1;
      const decision = classifyInterrupted({
        attemptNumber,
        maxAttempts: row.maxAttempts,
        random: random(),
      });
      try {
        // Fenced: saves nothing if the claim changed since we read it
        const saved = await recordAttempt(
          { deliveryId: row.id, claimedAt, attemptCount: row.attemptCount },
          {
            decision,
            startedAt: claimedAt,
            completedAt: now,
            // The real duration is unknown; this is the time until we noticed
            durationMs: now.getTime() - claimedAt.getTime(),
            responseBody: null,
          }
        );
        if (!saved) continue;
        ended++;
        log.warn(
          { deliveryId: row.id, attemptNumber, status: decision.status },
          "recovered an abandoned delivery"
        );
        if (decision.status === "RETRYING") {
          await enqueue([
            { deliveryId: row.id, attemptNumber: attemptNumber + 1, delayMs: decision.delayMs },
          ]);
        }
      } catch (err) {
        // One bad row must not stop the others; the next sweep sees it again
        log.error({ err, deliveryId: row.id }, "could not recover delivery");
      }
    }
    return ended;
  }

  /**
   * Adds the job again for anything well past due. A job that still exists has
   * the same ID, so BullMQ ignores the duplicate.
   */
  async function requeueOverdue(now: Date): Promise<number> {
    const overdue = await prisma.delivery.findMany({
      where: {
        AND: [
          scope,
          {
            status: { in: ["PENDING", "RETRYING"] },
            nextAttemptAt: { lt: new Date(now.getTime() - OVERDUE_MS) },
          },
        ],
      },
      orderBy: { nextAttemptAt: "asc" },
      take: batchSize,
      select: { id: true, attemptCount: true },
    });
    if (overdue.length === 0) return 0;

    await enqueue(overdue.map((d) => ({ deliveryId: d.id, attemptNumber: d.attemptCount + 1 })));
    // "Queued" includes jobs that were already waiting
    log.info({ deliveries: overdue.length }, "queued overdue deliveries");
    return overdue.length;
  }

  return async function recover(now = new Date()): Promise<RecoveryResult> {
    // Claims first: this only needs the database, so it works even if queueing fails
    const interrupted = await endStaleClaims(now);
    const requeued = await requeueOverdue(now);
    return { interrupted, requeued };
  };
}
