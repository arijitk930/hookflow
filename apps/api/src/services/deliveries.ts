import { prisma } from "@hookflow/db";
import type { Logger } from "@hookflow/logger";
import { ATTEMPTS_PER_ROUND, withTimeout } from "@hookflow/queue";
import type { DeliveryAttemptDto, RetryDeliveryResponse } from "@hookflow/shared";
import { AppError } from "../middleware/errorHandler.js";
import { ENQUEUE_TIMEOUT_MS, type EnqueueDeliveries } from "./events.js";
import { retryBlockedReason } from "./retryRules.js";

/** Bounds the response; a delivery never has more than 30 attempts. */
const MAX_ATTEMPTS_RETURNED = 100;

const notFound = () => new AppError(404, "NOT_FOUND", "Delivery not found");
const notFailed = () =>
  new AppError(409, "DELIVERY_NOT_FAILED", "Only a failed delivery can be retried");

/**
 * Gives a failed delivery another round of attempts. Attempt numbers carry on,
 * so earlier history is kept and every job ID stays unique.
 */
export async function retryDelivery(
  userId: string,
  deliveryId: string,
  enqueue: EnqueueDeliveries,
  log: Logger
): Promise<RetryDeliveryResponse> {
  const delivery = await prisma.delivery.findFirst({
    where: { id: deliveryId, event: { userId } },
    select: {
      status: true,
      attemptCount: true,
      endpoint: { select: { isActive: true, deletedAt: true } },
    },
  });
  if (!delivery) throw notFound();
  if (delivery.status !== "FAILED") throw notFailed();
  const reason = retryBlockedReason(delivery);
  if (reason) throw new AppError(409, "RETRY_NOT_ALLOWED", reason);

  const { attemptCount } = delivery;
  // The conditions are part of the write, so of simultaneous requests one wins
  const { count } = await prisma.delivery.updateMany({
    where: {
      id: deliveryId,
      status: "FAILED",
      attemptCount,
      endpoint: { isActive: true, deletedAt: null },
    },
    data: {
      status: attemptCount === 0 ? "PENDING" : "RETRYING",
      maxAttempts: attemptCount + ATTEMPTS_PER_ROUND,
      nextAttemptAt: new Date(),
      lastError: null,
    },
  });
  if (count !== 1) throw notFailed();

  const attemptNumber = attemptCount + 1;
  try {
    await withTimeout(enqueue([{ deliveryId, attemptNumber }]), ENQUEUE_TIMEOUT_MS);
  } catch (err) {
    // The row is saved as due, so the recovery sweep will queue it
    log.warn({ err, deliveryId }, "could not queue the manual retry");
  }
  return { deliveryId, attemptNumber };
}

export async function listAttempts(
  userId: string,
  deliveryId: string
): Promise<DeliveryAttemptDto[]> {
  const delivery = await prisma.delivery.findFirst({
    // A delivery belongs to whoever owns its event
    where: { id: deliveryId, event: { userId } },
    select: {
      attempts: { orderBy: { attemptNumber: "asc" }, take: MAX_ATTEMPTS_RETURNED },
    },
  });
  if (!delivery) throw notFound();

  return delivery.attempts.map((a) => ({
    id: a.id,
    deliveryId: a.deliveryId,
    attemptNumber: a.attemptNumber,
    outcome: a.outcome,
    statusCode: a.statusCode,
    durationMs: a.durationMs,
    responseBody: a.responseBody,
    errorMessage: a.errorMessage,
    startedAt: a.startedAt.toISOString(),
    completedAt: a.completedAt.toISOString(),
  }));
}
