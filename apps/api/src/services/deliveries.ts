import { prisma } from "@hookflow/db";
import type { DeliveryAttemptDto } from "@hookflow/shared";
import { AppError } from "../middleware/errorHandler.js";

/** Bounds the response; one retry cycle has at most `maxAttempts` (5). */
const MAX_ATTEMPTS_RETURNED = 100;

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
  if (!delivery) throw new AppError(404, "NOT_FOUND", "Delivery not found");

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
