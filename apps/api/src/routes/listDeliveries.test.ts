import { describe, it, expect, afterAll, beforeAll } from "vitest";
import request from "supertest";
import { prisma, type DeliveryStatus } from "@hookflow/db";
import type { DeliverySummaryDto, Page } from "@hookflow/shared";
import { createApp } from "../app.js";
import { createTestUsers } from "../test/helpers.js";

const app = createApp({ authRateLimitMax: 1000, enqueueDeliveries: async () => undefined });
const users = createTestUsers(app);

type User = Awaited<ReturnType<typeof users.signUp>>;

const at = (minute: number) => new Date(Date.UTC(2026, 0, 15, 10, minute));

const createEndpoint = (userId: string, name: string, deletedAt?: Date) =>
  prisma.endpoint.create({
    data: {
      userId,
      name,
      url: "https://hooks.example.com/",
      eventTypes: ["order.created"],
      signingSecretEncrypted: "x",
      deletedAt,
    },
  });

/** One event at the given minute, with a delivery per [endpoint, status]. */
async function createEvent(
  userId: string,
  minute: number,
  type: string,
  targets: [string, DeliveryStatus][]
) {
  const event = await prisma.event.create({
    data: {
      userId,
      type,
      payload: { minute },
      createdAt: at(minute),
      deliveries: { create: targets.map(([endpointId, status]) => ({ endpointId, status })) },
    },
    include: { deliveries: true },
  });
  return {
    id: event.id,
    deliveryTo: (endpointId: string) =>
      event.deliveries.find((d) => d.endpointId === endpointId)!.id,
  };
}

let owner: User;
let other: User;
let orders: string;
let billing: string;
/** Newest first, as the list should return them. */
let expected: string[];
let otherDelivery: string;
let oldest: { eventId: string; deliveryId: string };

beforeAll(async () => {
  owner = await users.signUp();
  other = await users.signUp();
  orders = (await createEndpoint(owner.id, "Orders")).id;
  billing = (await createEndpoint(owner.id, "Billing", new Date())).id;
  const theirs = (await createEndpoint(other.id, "Theirs")).id;

  const first = await createEvent(owner.id, 1, "order.created", [[orders, "SUCCEEDED"]]);
  // Two deliveries sharing one timestamp, so the ID has to break the tie
  const second = await createEvent(owner.id, 2, "order.paid", [
    [orders, "FAILED"],
    [billing, "SUCCEEDED"],
  ]);
  const third = await createEvent(owner.id, 3, "order.created", [[orders, "FAILED"]]);
  const foreign = await createEvent(other.id, 4, "order.created", [[theirs, "FAILED"]]);

  oldest = { eventId: first.id, deliveryId: first.deliveryTo(orders) };
  otherDelivery = foreign.deliveryTo(theirs);
  expected = [
    third.deliveryTo(orders),
    ...[second.deliveryTo(orders), second.deliveryTo(billing)].sort().reverse(),
    first.deliveryTo(orders),
  ];
});

afterAll(async () => {
  await users.cleanup();
  await prisma.$disconnect();
});

const get = (cookie: string, path: string) =>
  request(app).get(`/api/v1/deliveries${path}`).set("Cookie", cookie);

async function list(query: Record<string, string> = {}, cookie = owner.cookie) {
  const res = await get(cookie, "").query(query);
  expect(res.status).toBe(200);
  return res.body.data as Page<DeliverySummaryDto>;
}
const ids = async (query?: Record<string, string>) => (await list(query)).items.map((d) => d.id);

describe("GET /api/v1/deliveries", () => {
  it("lists the user's own deliveries, newest event first", async () => {
    const page = await list();

    expect(page.items.map((d) => d.id)).toEqual(expected);
    expect(page.nextCursor).toBeNull();
    expect(page.items[3]).toEqual({
      id: oldest.deliveryId,
      eventId: oldest.eventId,
      eventType: "order.created",
      endpointId: orders,
      endpointName: "Orders",
      endpointDeleted: false,
      status: "SUCCEEDED",
      attemptCount: 0,
      maxAttempts: 5,
      lastStatusCode: null,
      lastResponseMs: null,
      createdAt: at(1).toISOString(),
    });
    expect(page.items.find((d) => d.endpointId === billing)?.endpointDeleted).toBe(true);
  });

  it("reports the latest response time and leaves it empty when the last attempt timed out", async () => {
    const [answered, unanswered] = expected;
    const startedAt = at(4);
    const completedAt = at(5);
    const timing = { startedAt, completedAt };
    await prisma.deliveryAttempt.createMany({
      data: [
        { ...timing, deliveryId: answered!, attemptNumber: 1, outcome: "HTTP_ERROR", statusCode: 503, durationMs: 410 },
        { ...timing, deliveryId: answered!, attemptNumber: 2, outcome: "HTTP_ERROR", statusCode: 503, durationMs: 275 },
        { ...timing, deliveryId: unanswered!, attemptNumber: 1, outcome: "HTTP_ERROR", statusCode: 503, durationMs: 320 },
        { ...timing, deliveryId: unanswered!, attemptNumber: 2, outcome: "TIMEOUT", durationMs: 10000 },
      ],
    });

    const { items } = await list();
    expect(items.find(({ id }) => id === answered)?.lastResponseMs).toBe(275);
    expect(items.find(({ id }) => id === unanswered)?.lastResponseMs).toBeNull();
  });

  it("filters by status, endpoint and event type, alone or together", async () => {
    expect(await ids({ status: "FAILED" })).toHaveLength(2);
    expect(await ids({ endpointId: billing })).toHaveLength(1);
    expect(await ids({ type: "order.created" })).toEqual([expected[0], expected[3]]);
    expect(await ids({ type: "order.created", status: "FAILED" })).toEqual([expected[0]]);
    expect(await ids({ status: "PENDING" })).toEqual([]);
  });

  it("filters by when the event was received, including both ends", async () => {
    const range = { from: at(2).toISOString(), to: at(2).toISOString() };
    expect(await ids(range)).toEqual(expected.slice(1, 3));
    expect(await ids({ from: at(3).toISOString() })).toEqual(expected.slice(0, 1));
    expect(await ids({ to: at(1).toISOString() })).toEqual(expected.slice(3));
    // The same instant written with an offset
    expect(await ids({ from: "2026-01-15T15:33:00+05:30" })).toEqual(expected.slice(0, 1));
  });

  it("pages through every delivery once, even between equal timestamps", async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Page<DeliverySummaryDto> = await list({
        limit: "1",
        ...(cursor ? { cursor } : {}),
      });
      seen.push(...page.items.map((d) => d.id));
      cursor = page.nextCursor;
    } while (cursor && seen.length <= expected.length);

    expect(seen).toEqual(expected);
  });

  it("skips nothing when the last row of a page stops matching the filter", async () => {
    const first = await list({ status: "FAILED", limit: "1" });
    expect(first.items[0]!.id).toBe(expected[0]);
    await prisma.delivery.update({ where: { id: expected[0] }, data: { status: "RETRYING" } });

    try {
      const next = await list({ status: "FAILED", limit: "1", cursor: first.nextCursor! });
      expect(next.items.map((d) => d.status)).toEqual(["FAILED"]);
      expect(expected.slice(1, 3)).toContain(next.items[0]!.id);
    } finally {
      await prisma.delivery.update({ where: { id: expected[0] }, data: { status: "FAILED" } });
    }
  });

  it("never reveals another user's deliveries through a filter or cursor", async () => {
    expect(await ids({ endpointId: orders })).not.toContain(otherDelivery);
    expect((await list({ endpointId: orders }, other.cookie)).items).toEqual([]);
    expect((await list({}, other.cookie)).items.map((d) => d.id)).toEqual([otherDelivery]);

    const res = await get(owner.cookie, "").query({ cursor: otherDelivery });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_CURSOR");
  });

  it.each<[string, Record<string, string>]>([
    ["an unknown status", { status: "BROKEN" }],
    ["a malformed event type", { type: "Order Created" }],
    ["a date without a time", { from: "2026-01-15" }],
    ["a reversed range", { from: at(3).toISOString(), to: at(1).toISOString() }],
    ["too large a page", { limit: "101" }],
    ["an unknown parameter", { userId: "someone" }],
  ])("rejects %s", async (_name, query) => {
    const res = await get(owner.cookie, "").query(query);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("treats SQL in a filter value as an ordinary value", async () => {
    expect(await ids({ endpointId: "' OR '1'='1" })).toEqual([]);
  });

  it("needs a session", async () => {
    expect((await request(app).get("/api/v1/deliveries")).status).toBe(401);
    expect((await request(app).get(`/api/v1/deliveries/${expected[0]}`)).status).toBe(401);
  });
});

describe("GET /api/v1/deliveries/:id", () => {
  it("returns the delivery with its event's payload", async () => {
    const res = await get(owner.cookie, `/${oldest.deliveryId}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id: oldest.deliveryId,
      eventId: oldest.eventId,
      eventType: "order.created",
      payload: { minute: 1 },
      endpointName: "Orders",
      status: "SUCCEEDED",
      retryBlockedReason: null,
    });
    expect(JSON.stringify(res.body)).not.toContain("signingSecret");
  });

  it("is not found for another user or an unknown ID", async () => {
    expect((await get(other.cookie, `/${oldest.deliveryId}`)).status).toBe(404);
    expect((await get(owner.cookie, "/missing")).status).toBe(404);
  });
});
