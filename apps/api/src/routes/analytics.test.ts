import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { Prisma, prisma, type DeliveryStatus } from "@hookflow/db";
import type { OverviewDto } from "@hookflow/shared";
import { createApp } from "../app.js";
import { getOverview } from "../services/analytics.js";
import { createTestUsers } from "../test/helpers.js";

const app = createApp({ authRateLimitMax: 1000, enqueueDeliveries: async () => undefined });
const users = createTestUsers(app);

type User = Awaited<ReturnType<typeof users.signUp>>;

const createEndpoint = async (
  userId: string,
  name: string,
  data: { isActive?: boolean; deletedAt?: Date } = {}
) =>
  (
    await prisma.endpoint.create({
      data: {
        userId,
        name,
        url: "https://hooks.example.com/",
        eventTypes: ["order.created"],
        signingSecretEncrypted: "x",
        ...data,
      },
    })
  ).id;

/** An attempt that got `statusCode` back, or nothing if it is null. */
type Attempt = [statusCode: number | null, durationMs: number];

async function createEvent(
  userId: string,
  received: string,
  targets: [endpointId: string, status: DeliveryStatus, attempts?: Attempt[]][]
) {
  const createdAt = new Date(received);
  await prisma.event.create({
    data: {
      userId,
      type: "order.created",
      payload: {},
      createdAt,
      deliveries: {
        create: targets.map(([endpointId, status, attempts = []]) => ({
          endpointId,
          status,
          attempts: {
            create: attempts.map(([statusCode, durationMs], i) => ({
              attemptNumber: i + 1,
              outcome: statusCode === null ? "TIMEOUT" : "HTTP_ERROR",
              statusCode,
              durationMs,
              startedAt: createdAt,
              completedAt: createdAt,
            })),
          },
        })),
      },
    },
  });
}

const NOW = new Date("2026-01-15T12:00:00Z");
const overview = (userId: string, timeZone = "Asia/Kolkata", days = 7, now = NOW) =>
  getOverview(userId, { days, timeZone, now });

let owner: User;
let other: User;
let empty: User;
let orders: string;
let paused: string;
let idle: string;

beforeAll(async () => {
  [owner, other, empty] = [await users.signUp(), await users.signUp(), await users.signUp()];
  orders = await createEndpoint(owner.id, "Orders");
  paused = await createEndpoint(owner.id, "Paused", { isActive: false });
  idle = await createEndpoint(owner.id, "Idle");
  const removed = await createEndpoint(owner.id, "Removed", { deletedAt: NOW });

  // 15 January in India, 14 January in UTC
  await createEvent(owner.id, "2026-01-14T20:00:00Z", [
    [orders, "SUCCEEDED", [[500, 100], [null, 10_000], [200, 301]]],
    [removed, "FAILED", [[503, 200]]],
  ]);
  await createEvent(owner.id, "2026-01-14T10:00:00Z", [
    [orders, "FAILED", [[null, 10_000]]],
    [paused, "SUCCEEDED"],
  ]);
  await createEvent(owner.id, "2026-01-14T11:00:00Z", [[orders, "RETRYING"]]);
  // The first moment of 9 January in India, and the moment before it
  await createEvent(owner.id, "2026-01-08T18:30:00.000Z", [[orders, "SUCCEEDED"]]);
  await createEvent(owner.id, "2026-01-08T18:29:59.999Z", [[orders, "FAILED", [[500, 9_999]]]]);
  // Already 16 January in India
  await createEvent(owner.id, "2026-01-15T18:30:00Z", [[orders, "FAILED"]]);

  // Another account's data, which must not show up in the owner's numbers
  const theirs = await createEndpoint(other.id, "Theirs");
  await createEvent(other.id, "2026-01-14T10:00:00Z", [[theirs, "FAILED", [[500, 7_000]]]]);
});

afterAll(async () => {
  await users.cleanup();
  await prisma.$disconnect();
});

describe("getOverview", () => {
  it("counts the deliveries of events received in the range", async () => {
    const { totals, range, hasDeliveries } = await overview(owner.id);

    expect(range).toEqual({
      days: 7,
      timeZone: "Asia/Kolkata",
      from: "2026-01-09",
      to: "2026-01-15",
    });
    expect(hasDeliveries).toBe(true);
    // 3 succeeded of 5 finished; the one still retrying doesn't count against the rate
    expect(totals).toEqual({
      total: 6,
      succeeded: 3,
      failed: 2,
      inProgress: 1,
      successRate: 60,
    });
  });

  it("groups by the local day, including days with nothing", async () => {
    const { volume } = await overview(owner.id);

    expect(volume.map((day) => [day.date, day.succeeded, day.failed, day.inProgress])).toEqual([
      ["2026-01-09", 1, 0, 0],
      ["2026-01-10", 0, 0, 0],
      ["2026-01-11", 0, 0, 0],
      ["2026-01-12", 0, 0, 0],
      ["2026-01-13", 0, 0, 0],
      ["2026-01-14", 1, 1, 1],
      ["2026-01-15", 1, 1, 0],
    ]);
  });

  it("moves the day boundaries with the time zone", async () => {
    const { volume, totals } = await overview(owner.id, "UTC");

    // Both 8 January events are outside, and the late one falls on the 15th
    expect(totals.total).toBe(6);
    expect(volume.at(-2)).toEqual({ date: "2026-01-14", succeeded: 2, failed: 2, inProgress: 1 });
    expect(volume.at(-1)).toEqual({ date: "2026-01-15", succeeded: 0, failed: 1, inProgress: 0 });
  });

  it("reaches further back over 30 days", async () => {
    const { volume, totals } = await overview(owner.id, "Asia/Kolkata", 30);

    expect(volume).toHaveLength(30);
    expect(totals.total).toBe(7);
  });

  it("averages only the attempts that got a response", async () => {
    // 100, 301 and 200 ms; two attempts got nothing back
    expect((await overview(owner.id)).response).toEqual({
      averageMs: 200,
      answeredAttempts: 3,
      unansweredAttempts: 2,
    });
  });

  it("reports each endpoint that still exists", async () => {
    const none = { succeeded: 0, failed: 0, inProgress: 0 };

    expect((await overview(owner.id)).endpoints).toEqual([
      { id: idle, name: "Idle", ...none, health: "NO_DATA", averageResponseMs: null },
      {
        id: orders,
        name: "Orders",
        succeeded: 2,
        failed: 1,
        inProgress: 1,
        health: "DEGRADED",
        averageResponseMs: 201,
      },
      {
        id: paused,
        name: "Paused",
        ...none,
        succeeded: 1,
        health: "PAUSED",
        averageResponseMs: null,
      },
    ]);
  });

  it("shows nothing rather than a rate when there is nothing to measure", async () => {
    const result = await overview(empty.id);

    expect(result.hasDeliveries).toBe(false);
    expect(result.totals.successRate).toBeNull();
    expect(result.response.averageMs).toBeNull();
    expect(result.volume).toHaveLength(7);
    expect(result.endpoints).toEqual([]);
  });

  it("remembers deliveries older than the range", async () => {
    const result = await overview(owner.id, "UTC", 7, new Date("2026-06-01T00:00:00Z"));

    expect(result.totals.total).toBe(0);
    expect(result.hasDeliveries).toBe(true);
  });

  it.each<[succeeded: number, failed: number, health: string, rate: number]>([
    [19, 1, "HEALTHY", 95],
    [18, 1, "DEGRADED", 94.7],
    [2, 1, "DEGRADED", 66.6],
    [1, 1, "DEGRADED", 50],
    [9, 11, "FAILING", 45],
  ])("rates %i successes and %i failures as %s", async (succeeded, failed, health, rate) => {
    const user = await users.signUp();
    const endpointId = await createEndpoint(user.id, "Rated");
    const statuses = [
      ...Array<DeliveryStatus>(succeeded).fill("SUCCEEDED"),
      ...Array<DeliveryStatus>(failed).fill("FAILED"),
    ];
    const events = statuses.map((status, i) => ({ id: `${user.id}-${i}`, status }));
    await prisma.event.createMany({
      data: events.map(({ id }) => ({
        id,
        userId: user.id,
        type: "order.created",
        payload: {},
        createdAt: NOW,
      })),
    });
    await prisma.delivery.createMany({
      data: events.map(({ id, status }) => ({ eventId: id, endpointId, status })),
    });

    const result = await overview(user.id);

    expect(result.endpoints[0]!.health).toBe(health);
    expect(result.totals.successRate).toBe(rate);
  });

  it("follows a clock change", async () => {
    const user = await users.signUp();
    const endpointId = await createEndpoint(user.id, "Clocks");
    // New York moved its clocks forward on 8 March 2026, so that day ends at 04:00 UTC
    await createEvent(user.id, "2026-03-09T03:59:59Z", [[endpointId, "SUCCEEDED"]]);
    await createEvent(user.id, "2026-03-09T04:00:00Z", [[endpointId, "FAILED"]]);

    const { volume } = await overview(
      user.id,
      "America/New_York",
      7,
      new Date("2026-03-09T12:00:00Z")
    );

    expect(volume.slice(-2)).toEqual([
      { date: "2026-03-08", succeeded: 1, failed: 0, inProgress: 0 },
      { date: "2026-03-09", succeeded: 0, failed: 1, inProgress: 0 },
    ]);
  });

  it("can use every time zone the API accepts a browser sending", async () => {
    const names = Intl.supportedValuesOf("timeZone");
    const unknown = await prisma.$queryRaw<{ name: string }[]>`
      SELECT n AS "name" FROM unnest(ARRAY[${Prisma.join(names)}]::text[]) AS n
      WHERE lower(n) NOT IN (SELECT lower(name) FROM pg_timezone_names)`;

    expect(unknown).toEqual([]);
  });
});

describe("GET /api/v1/analytics/overview", () => {
  const get = (cookie: string, query: Record<string, string> = {}) =>
    request(app).get("/api/v1/analytics/overview").query(query).set("Cookie", cookie);

  it("needs a session", async () => {
    expect((await request(app).get("/api/v1/analytics/overview")).status).toBe(401);
  });

  it("defaults to 7 days in UTC", async () => {
    const res = await get(empty.cookie);

    expect(res.status).toBe(200);
    expect((res.body.data as OverviewDto).range).toMatchObject({ days: 7, timeZone: "UTC" });
  });

  it("only ever counts the signed-in user's data", async () => {
    // Two accounts with a delivery received just now, as the route sees "now"
    const [first, second] = [await users.signUp(), await users.signUp()];
    const received = new Date().toISOString();
    for (const [user, name, ms] of [
      [first, "First", 100],
      [second, "Second", 900],
    ] as const) {
      const endpointId = await createEndpoint(user.id, name);
      await createEvent(user.id, received, [[endpointId, "FAILED", [[500, ms]]]]);
    }

    const res = await get(first.cookie, { days: "30", timeZone: "Asia/Kolkata" });
    const data = res.body.data as OverviewDto;

    expect(res.status).toBe(200);
    expect(data.totals).toMatchObject({ total: 1, failed: 1 });
    expect(data.response).toMatchObject({ averageMs: 100, answeredAttempts: 1 });
    expect(data.endpoints.map((e) => e.name)).toEqual(["First"]);
    expect(data.volume.reduce((sum, day) => sum + day.failed, 0)).toBe(1);
  });

  it.each<[string, Record<string, string>]>([
    ["another range", { days: "365" }],
    ["an offset", { timeZone: "+05:30" }],
    ["an unknown zone", { timeZone: "Mars/Olympus" }],
    ["SQL in the zone", { timeZone: "UTC'; DROP TABLE \"Event\"; --" }],
    ["an unknown parameter", { userId: "someone" }],
  ])("refuses %s", async (_name, query) => {
    const res = await get(owner.cookie, query);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
