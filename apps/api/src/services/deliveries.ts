import { Prisma, prisma } from "@hookflow/db";
import type { Logger } from "@hookflow/logger";
import { ATTEMPTS_PER_ROUND, withTimeout } from "@hookflow/queue";
import type {
  DeliveryAttemptDto,
  DeliveryDetailDto,
  DeliveryStatus,
  DeliverySummaryDto,
  Page,
  RetryDeliveryResponse,
} from "@hookflow/shared";
import { AppError } from "../middleware/errorHandler.js";
import { deliveryInclude, toEventDelivery } from "./deliveryDto.js";
import { ENQUEUE_TIMEOUT_MS, type EnqueueDeliveries } from "./events.js";
import { retryBlockedReason } from "./retryRules.js";

/** Bounds the response; a delivery never has more than 30 attempts. */
const MAX_ATTEMPTS_RETURNED = 100;

const notFound = () => new AppError(404, "NOT_FOUND", "Delivery not found");
const notFailed = () =>
  new AppError(409, "DELIVERY_NOT_FAILED", "Only a failed delivery can be retried");

export interface DeliveryFilters {
  status?: DeliveryStatus;
  endpointId?: string;
  type?: string;
  from?: Date;
  to?: Date;
  limit: number;
  cursor?: string;
}

/** Timestamps are stored without a zone, as UTC, whatever the session's zone is. */
const utc = (date: Date) => Prisma.sql`(${date.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;

/**
 * The IDs on one page, newest event first. Hand-written because Prisma joins the
 * event table twice to filter and order by it, reading thousands of pages where
 * this reads dozens. Every value is a bound parameter.
 */
async function findPageIds(
  userId: string,
  { status, endpointId, type, from, to, limit, cursor }: DeliveryFilters
): Promise<string[]> {
  // The owner condition comes first and is never optional
  const conditions = [Prisma.sql`e."userId" = ${userId}`];
  if (status) conditions.push(Prisma.sql`d."status" = ${status}::"DeliveryStatus"`);
  if (endpointId) conditions.push(Prisma.sql`d."endpointId" = ${endpointId}`);
  if (type) conditions.push(Prisma.sql`e."type" = ${type}`);
  if (from) conditions.push(Prisma.sql`e."createdAt" >= ${utc(from)}`);
  if (to) conditions.push(Prisma.sql`e."createdAt" <= ${utc(to)}`);

  if (cursor) {
    const after = await prisma.delivery.findFirst({
      where: { id: cursor, event: { userId } },
      select: { event: { select: { createdAt: true } } },
    });
    if (!after) throw new AppError(400, "INVALID_CURSOR", "Unknown pagination cursor");
    // Keyset, not "skip the cursor row": that row may no longer match the filters.
    // The first condition is implied by the second, and lets the index seek
    const at = utc(after.event.createdAt);
    conditions.push(
      Prisma.sql`e."createdAt" <= ${at}`,
      Prisma.sql`(e."createdAt" < ${at} OR d."id" < ${cursor})`
    );
  }

  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT d."id"
    FROM "Delivery" d
    JOIN "Event" e ON e."id" = d."eventId"
    WHERE ${Prisma.join(conditions, " AND ")}
    ORDER BY e."createdAt" DESC, d."id" DESC
    LIMIT ${limit + 1}
  `;
  return rows.map((row) => row.id);
}

export async function listDeliveries(
  userId: string,
  filters: DeliveryFilters
): Promise<Page<DeliverySummaryDto>> {
  // One extra ID tells us whether another page exists
  const ids = await findPageIds(userId, filters);
  const pageIds = ids.slice(0, filters.limit);

  const rows = await prisma.delivery.findMany({
    where: { id: { in: pageIds }, event: { userId } },
    include: {
      ...deliveryInclude,
      event: { select: { type: true, createdAt: true } },
      attempts: {
        orderBy: { attemptNumber: "desc" },
        take: 1,
        select: { durationMs: true, statusCode: true },
      },
    },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));

  return {
    // `in` returns rows in no particular order
    items: pageIds.flatMap((id) => {
      const row = byId.get(id);
      if (!row) return [];
      const [lastAttempt] = row.attempts;
      return {
        id,
        eventId: row.eventId,
        eventType: row.event.type,
        endpointId: row.endpointId,
        endpointName: row.endpoint.name,
        endpointDeleted: row.endpoint.deletedAt !== null,
        status: row.status,
        attemptCount: row.attemptCount,
        maxAttempts: row.maxAttempts,
        lastStatusCode: row.lastStatusCode,
        lastResponseMs: lastAttempt && lastAttempt.statusCode !== null ? lastAttempt.durationMs : null,
        createdAt: row.event.createdAt.toISOString(),
      };
    }),
    nextCursor: ids.length > filters.limit ? pageIds[pageIds.length - 1]! : null,
  };
}

export async function getDelivery(userId: string, id: string): Promise<DeliveryDetailDto> {
  const row = await prisma.delivery.findFirst({
    where: { id, event: { userId } },
    include: { ...deliveryInclude, event: { select: { type: true, payload: true } } },
  });
  if (!row) throw notFound();

  return {
    ...toEventDelivery(row),
    eventId: row.eventId,
    eventType: row.event.type,
    payload: row.event.payload as Record<string, unknown>,
  };
}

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
