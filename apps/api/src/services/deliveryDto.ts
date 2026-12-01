import type { Prisma } from "@hookflow/db";
import type { EventDeliveryDto } from "@hookflow/shared";
import { retryBlockedReason } from "./retryRules.js";

/** History includes soft-deleted endpoints, flagged as such. */
export const deliveryInclude = {
  endpoint: { select: { name: true, isActive: true, deletedAt: true } },
} as const;

export function toEventDelivery(
  d: Prisma.DeliveryGetPayload<{ include: typeof deliveryInclude }>
): EventDeliveryDto {
  return {
    id: d.id,
    endpointId: d.endpointId,
    endpointName: d.endpoint.name,
    endpointDeleted: d.endpoint.deletedAt !== null,
    status: d.status,
    attemptCount: d.attemptCount,
    maxAttempts: d.maxAttempts,
    nextAttemptAt: d.nextAttemptAt?.toISOString() ?? null,
    lastStatusCode: d.lastStatusCode,
    lastError: d.lastError,
    retryBlockedReason: d.status === "FAILED" ? retryBlockedReason(d) : null,
    createdAt: d.createdAt.toISOString(),
  };
}
