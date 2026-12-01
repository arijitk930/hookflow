import { Prisma, prisma, type DeliveryStatus } from "@hookflow/db";
import type { DeliveryCounts, EndpointHealth, OverviewDto } from "@hookflow/shared";
import { dayIn, daysEnding } from "../lib/calendar.js";

/** Success rates, of finished deliveries, that mark an endpoint's health. */
const HEALTHY_FROM = 0.95;
const DEGRADED_FROM = 0.5;

export interface OverviewQuery {
  days: number;
  timeZone: string;
  now: Date;
}

interface DeliveryRow {
  date: string;
  endpointId: string;
  status: DeliveryStatus;
  count: number;
}

interface AttemptRow {
  endpointId: string;
  answered: number;
  unanswered: number;
  answeredMs: number;
}

const emptyCounts = (): DeliveryCounts => ({ succeeded: 0, failed: 0, inProgress: 0 });

function add(counts: DeliveryCounts, { status, count }: DeliveryRow) {
  if (status === "SUCCEEDED") counts.succeeded += count;
  else if (status === "FAILED") counts.failed += count;
  else counts.inProgress += count;
}

/** Rounded down, so that 100 only ever means that nothing failed. */
function successRate({ succeeded, failed }: DeliveryCounts): number | null {
  const finished = succeeded + failed;
  return finished ? Math.floor((succeeded * 1000) / finished) / 10 : null;
}

function health(counts: DeliveryCounts, isActive: boolean): EndpointHealth {
  if (!isActive) return "PAUSED";
  const finished = counts.succeeded + counts.failed;
  if (!finished) return "NO_DATA";
  const rate = counts.succeeded / finished;
  if (rate >= HEALTHY_FROM) return "HEALTHY";
  return rate >= DEGRADED_FROM ? "DEGRADED" : "FAILING";
}

const average = (totalMs: number, attempts: number) =>
  attempts ? Math.round(totalMs / attempts) : null;

/**
 * Everything is counted from the stored rows at the time of asking. The range is
 * chosen by when events were received, as on the deliveries list, so the numbers
 * here match what it shows.
 */
export async function getOverview(
  userId: string,
  { days, timeZone, now }: OverviewQuery
): Promise<OverviewDto> {
  const dates = daysEnding(dayIn(timeZone, now), days);
  const from = dates[0]!;
  const to = dates[dates.length - 1]!;

  // Timestamps are stored without a zone, as UTC. A day runs from local midnight
  // to the next one, which isn't always 24 hours later
  const midnight = (date: string, daysLater = 0) =>
    Prisma.sql`(((${date}::date + ${daysLater}::int)::timestamp AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC')`;
  // The owner condition comes first and is never optional
  const inRange = Prisma.sql`
    e."userId" = ${userId}
    AND e."createdAt" >= ${midnight(from)}
    AND e."createdAt" < ${midnight(to, 1)}`;

  const [deliveries, attempts, endpoints, anyDelivery] = await Promise.all([
    // One query for every delivery count, so that totals, days and endpoints agree
    prisma.$queryRaw<DeliveryRow[]>`
      SELECT
        to_char((e."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS "date",
        d."endpointId", d."status", count(*)::int AS "count"
      FROM "Event" e
      JOIN "Delivery" d ON d."eventId" = e."id"
      WHERE ${inRange}
      GROUP BY 1, 2, 3`,
    // An attempt without a status code got no response, so its duration isn't one
    prisma.$queryRaw<AttemptRow[]>`
      SELECT
        d."endpointId",
        count(a."statusCode")::int AS "answered",
        (count(*) - count(a."statusCode"))::int AS "unanswered",
        coalesce(sum(a."durationMs") FILTER (WHERE a."statusCode" IS NOT NULL), 0)::float8 AS "answeredMs"
      FROM "Event" e
      JOIN "Delivery" d ON d."eventId" = e."id"
      JOIN "DeliveryAttempt" a ON a."deliveryId" = d."id"
      WHERE ${inRange}
      GROUP BY 1`,
    prisma.endpoint.findMany({
      where: { userId, deletedAt: null },
      select: { id: true, name: true, isActive: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    prisma.delivery.findFirst({ where: { event: { userId } }, select: { id: true } }),
  ]);

  const totals = emptyCounts();
  const byDate = new Map(dates.map((date) => [date, emptyCounts()]));
  const byEndpoint = new Map<string, DeliveryCounts>();

  for (const row of deliveries) {
    add(totals, row);
    add(byDate.get(row.date)!, row);
    let counts = byEndpoint.get(row.endpointId);
    if (!counts) byEndpoint.set(row.endpointId, (counts = emptyCounts()));
    add(counts, row);
  }

  const attemptsBy = new Map(attempts.map((row) => [row.endpointId, row]));
  const sum = (field: "answered" | "unanswered" | "answeredMs") =>
    attempts.reduce((total, row) => total + row[field], 0);
  const answeredAttempts = sum("answered");

  return {
    range: { days, timeZone, from, to },
    hasDeliveries: anyDelivery !== null,
    totals: {
      ...totals,
      total: totals.succeeded + totals.failed + totals.inProgress,
      successRate: successRate(totals),
    },
    response: {
      averageMs: average(sum("answeredMs"), answeredAttempts),
      answeredAttempts,
      unansweredAttempts: sum("unanswered"),
    },
    volume: dates.map((date) => ({ date, ...byDate.get(date)! })),
    // Deleted endpoints count towards the totals but have no health to report
    endpoints: endpoints.map(({ id, name, isActive }) => {
      const counts = byEndpoint.get(id) ?? emptyCounts();
      const timing = attemptsBy.get(id);
      return {
        id,
        name,
        ...counts,
        health: health(counts, isActive),
        averageResponseMs: timing ? average(timing.answeredMs, timing.answered) : null,
      };
    }),
  };
}
